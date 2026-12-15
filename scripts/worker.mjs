import { schedule } from "./tasks.mjs";
import pg from "pg";
import nodemailer from "nodemailer";
import fs from "node:fs";
const env = process.env;
if (env.MAIL_LOCAL === "1") {
  const { SMTPServer } = await import("smtp-server");
  fs.mkdirSync(".local/mail", { recursive: true });
  new SMTPServer({
    disabledCommands: ["AUTH", "STARTTLS"],
    onData(stream, session, cb) {
      const f = fs.createWriteStream(
        ".local/mail/" + crypto.randomUUID() + ".eml",
      );
      stream.pipe(f);
      f.on("finish", () => cb());
      f.on("error", cb);
    },
  }).listen(10267, "127.0.0.1");
}
const transport = nodemailer.createTransport(
  env.SMTP_URL || "smtp://127.0.0.1:10267",
);
const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
async function tick() {
  const c = await pool.connect();
  try {
    await c.query("delete from tickets where expires<now()");
    await c.query("delete from limits where until_at<now()");
    await schedule(c);
    await c.query(
      "delete from messages where private and due<now()-interval '1 hour'",
    );
    await c.query("begin");
    const { rows } = await c.query(
      "select m.*,email from messages m join users u on uid=u.id where not sent and not disabled and due<=now() and retry<=now() and tries<6 order by due limit 1 for update of m skip locked",
    );
    const m = rows[0];
    if (m) {
      try {
        await transport.sendMail({
          from: env.MAIL_FROM || "BAUN GameJam <jam@example.test>",
          to: m.email,
          subject:
            "BAUN GameJam • " + (m.private ? "Hesap işlemi" : "Bildirim"),
          text: "Merhaba,\n\n" + m.body + "\n\nBAUN GameJam",
        });
        await c.query(
          "update messages set sent=true,body=case when private then '' else body end where id=$1",
          [m.id],
        );
      } catch {
        await c.query(
          "update messages set tries=tries+1,retry=now()+power(2,tries)*interval '1 minute' where id=$1",
          [m.id],
        );
      }
    }
    await c.query("commit");
  } catch {
    await c.query("rollback");
    console.error("Kuyruk işlenemedi");
  } finally {
    c.release();
  }
}
for (;;) {
  try {
    await tick();
  } catch {
    console.error("Veritabanı bağlantı hatası");
  }
  await new Promise((r) => setTimeout(r, 2500));
}
