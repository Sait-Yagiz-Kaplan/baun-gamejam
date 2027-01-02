import {
  test,
  expect,
  request,
  type APIRequestContext,
} from "@playwright/test";
import { randomUUID } from "node:crypto";
import pg from "pg";
import nodemailer from "nodemailer";
import { SMTPServer } from "smtp-server";
import { processNextMail } from "../scripts/mailer.mjs";

const baseURL = process.env.APP_ORIGIN!;
const headers = { origin: baseURL, "x-jam": "1" };
const post = async (
  ctx: APIRequestContext,
  action: string,
  data: object,
  status = 200,
) => {
  const res = await ctx.post("/api/" + action, { headers, data });
  expect(res.status(), action).toBe(status);
};

function decodeBody(raw: string) {
  const split = raw.indexOf("\r\n\r\n");
  const body = raw.slice(split + 4);
  if (/Content-Transfer-Encoding: base64/i.test(raw.slice(0, split)))
    return Buffer.from(body, "base64").toString();
  return Buffer.from(
    body
      .replace(/=\r\n/g, "")
      .replace(/=([\da-f]{2})/gi, (_, hex) =>
        String.fromCharCode(parseInt(hex, 16)),
      ),
    "latin1",
  ).toString();
}

async function loopback(
  run: (
    db: pg.Client,
    deliver: (email: string, count: number, fail?: boolean) => Promise<string>,
  ) => Promise<void>,
) {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  const locks = new pg.Client({ connectionString: process.env.DATABASE_URL });
  const received: string[] = [];
  let reject = false;
  let recipient = "";
  const sink = new SMTPServer({
    disabledCommands: ["AUTH", "STARTTLS"],
    onRcptTo(address, _session, cb) {
      cb(
        address.address === recipient
          ? undefined
          : new Error("Unexpected test recipient"),
      );
    },
    onData(stream, _session, cb) {
      const chunks: Buffer[] = [];
      stream.on("data", (chunk) => chunks.push(chunk));
      stream.on("end", () => {
        if (reject)
          return cb(
            Object.assign(new Error("Temporary test refusal"), {
              responseCode: 450,
            }),
          );
        received.push(decodeBody(Buffer.concat(chunks).toString()));
        cb();
      });
    },
  });
  await new Promise<void>((resolve) => sink.listen(0, "127.0.0.1", resolve));
  const addr = sink.server.address();
  if (!addr || typeof addr === "string")
    throw Error("Loopback sink unavailable");
  const transport = nodemailer.createTransport({
    host: "127.0.0.1",
    port: addr.port,
    secure: false,
  });
  try {
    await db.connect();
    await locks.connect();
    // Leave all pre-existing messages untouched. The worker uses SKIP LOCKED.
    await locks.query("begin");
    await locks.query("select id from messages where not sent for update");
    await run(db, async (email, count, fail = false) => {
      recipient = email;
      reject = fail;
      received.length = 0;
      for (let n = 0; n < count; n++) {
        const result = await processNextMail(db, transport);
        expect(result.sent).toBe(!fail);
        const row = (
          await db.query(
            "select sent,tries,retry>now() delayed,private,body='' cleared from messages where id=$1",
            [result.id],
          )
        ).rows[0];
        expect(row.sent).toBe(!fail);
        if (fail) expect(row.tries === 1 && row.delayed).toBe(true);
        if (row.private && !fail) expect(row.cleared).toBe(true);
      }
      expect(received.length).toBe(fail ? 0 : count);
      return received.join("\n");
    });
  } finally {
    await locks.end();
    await db.end();
    transport.close();
    await new Promise<void>((resolve) => sink.close(() => resolve()));
  }
}

function link(body: string, action: string) {
  const value = body
    .split(baseURL + "/#" + action + "=")[1]
    ?.trim()
    .split(/\s/)[0];
  if (!value || !/^[a-f0-9]{64}$/.test(value))
    throw Error("Invalid email link");
  return value;
}

test("SMTP • activation and reset from delivered single-use links", async ({
  request: user,
}) => {
  await loopback(async (_db, deliver) => {
    const email = randomUUID() + "@example.test",
      password = randomUUID();
    await post(user, "register", { email, password, name: "SMTP test" });
    await post(user, "login", { email, password }, 401);
    const token = link(await deliver(email, 1), "activate");
    await post(user, "activate", { token });
    await post(user, "activate", { token }, 400);
    await post(user, "login", { email, password });
    await post(user, "forgot", { email });
    const reset = {
      token: link(await deliver(email, 1), "reset"),
      password: randomUUID(),
    };
    await post(user, "reset", reset);
    await post(user, "reset", reset, 400);
    await post(user, "login", { email, password }, 401);
    await post(user, "login", { email, password: reset.password });
  });
});

test("SMTP • application, manual admission, notification and 450 retry", async ({
  request: user,
}) => {
  await loopback(async (db, deliver) => {
    const org = await request.newContext({ baseURL });
    try {
      const email = randomUUID() + "@ogr.balikesir.edu.test",
        password = randomUUID();
      await post(user, "register", { email, password, name: "SMTP test" });
      await post(user, "activate", {
        token: link(await deliver(email, 1), "activate"),
      });
      await post(user, "login", { email, password });
      await post(org, "login", {
        email: "org@example.test",
        password: process.env.DEMO_PASSWORD,
      });
      const uid = (await (await user.get("/api/state")).json()).u.id;
      const e = (
        await db.query(
          "insert into events(title,status,seats,opens,closes,starts,ends,results,config) select $1,'Yayında',10,now()-interval '1 day',now()+interval '1 day',now()+interval '2 days',now()+interval '4 days',now()+interval '6 days',config from events where title='Kış Jam' returning id",
          [randomUUID()],
        )
      ).rows[0].id;
      await db.query(
        "insert into roles select $1,id,'Organizatör' from users where email='org@example.test'",
        [e],
      );
      const upload = await user.post("/api/upload?e=" + e, {
        headers: { ...headers, "content-type": "application/pdf" },
        data: Buffer.from(
          "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n",
        ),
      });
      expect(upload.status()).toBe(200);
      await post(user, "apply", {
        e,
        faculty: "Test",
        department: "Test",
        student: "202413709012",
        phone: "05551234567",
        grade: "2",
        gpa: "3.45",
        category: "Programcı",
        q0: "Test",
        file: (await upload.json()).id,
      });
      expect((await deliver(email, 1)).includes("Başvurunuz alındı.")).toBe(
        true,
      );
      const invite = { e, uid, state: "Davet", reason: "Test" };
      await post(org, "decide", invite, 409);
      await post(org, "verify", { e, uid, note: "Sentetik test" });
      await post(org, "decide", invite);
      const body = await deliver(email, 2);
      expect(body.includes("Davet")).toBe(true);
      const data = { token: link(body, "admit"), password: randomUUID() };
      await post(user, "redeemAdmission", data);
      await post(user, "redeemAdmission", data, 400);
      await post(user, "login", { email, password: data.password });
      await post(user, "accept", { e });
      const text = randomUUID();
      await post(org, "announce", { e, role: "Katılıyor", text });
      await deliver(email, 1, true);
      const pending = await db.query(
        "select id from messages where e=$1 and uid=$2 and not sent",
        [e, uid],
      );
      expect(pending.rowCount).toBe(1);
      await post(org, "retryMail", { e, id: pending.rows[0].id });
      expect((await deliver(email, 1)).includes(text)).toBe(true);
      const held = await db.query(
        "insert into messages(e,uid,body,retry) values($1,$2,'held','infinity') returning id",
        [e, uid],
      );
      await post(org, "retryMail", { e, id: held.rows[0].id }, 409);
    } finally {
      await org.dispose();
    }
  });
});

test("SMTP • invalidated private links stay unsent on retry", async ({ request: user }) => {
  await loopback(async (db) => {
    const email = randomUUID() + "@example.test";
    await post(user, "register", { email, password: randomUUID(), name: "SMTP test" });
    await db.query(
      "update tickets set expires=now()-interval '1 minute' where kind='activate' and uid=(select id from users where email=$1)",
      [email],
    );
    let calls = 0;
    const result = await processNextMail(db, { sendMail() { calls++; } });
    expect(calls).toBe(0);
    expect(result.held).toBe(true);
    const held = await db.query(
      "select 1 from messages where id=$1 and not sent and retry='infinity'",
      [result.id],
    );
    expect(held.rowCount).toBe(1);
  });
});
