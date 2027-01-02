import { schedule } from "./tasks.mjs";
import { processNextMail } from "./mailer.mjs";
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
    await processNextMail(
      c,
      transport,
      env.MAIL_FROM || "BAUN GameJam <jam@example.test>",
    );
  } catch {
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
