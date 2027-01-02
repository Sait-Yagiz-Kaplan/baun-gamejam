import { test, expect, request } from "@playwright/test";
import pg from "pg";
import nodemailer from "nodemailer";
import { SMTPServer } from "smtp-server";
import { randomUUID } from "node:crypto";
import { password as hashPassword } from "../packages/domain/index.mjs";
import { processNextMail } from "../scripts/mailer.mjs";
import { schedule } from "../scripts/tasks.mjs";

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
const baseURL = process.env.APP_ORIGIN!;
const headers = { origin: baseURL, "x-jam": "1" };

async function makeUser(email: string, name: string, pass: string) {
  const { rows } = await db.query(
    "insert into users(email,name,pass,active) values($1,$2,$3,true) returning id",
    [email, name, await hashPassword(pass)],
  );
  return rows[0].id as string;
}

async function loginAs(email: string, pass: string) {
  const ctx = await request.newContext({ baseURL });
  const r = await ctx.post("/api/login", {
    headers,
    data: { email, password: pass },
  });
  expect(r.status(), "login " + email).toBe(200);
  return ctx;
}

async function createEvent(orgUid: string, suffix: string, extra: Record<string, unknown> = {}) {
  const now = Date.now(), day = 86400000;
  const { rows } = await db.query(
    "insert into events(title,status,seats,opens,closes,starts,ends,results,config) values($1,'Yayında',20,$2,$3,$4,$5,$6,$7) returning id",
    [
      `G4-${suffix}-${randomUUID().slice(0, 6)}`,
      new Date(now - 5 * day),
      new Date(now + 1 * day),
      new Date(now + 2 * day),
      new Date(now + 4 * day),
      new Date(now + 6 * day),
      {
        place: "BAÜN",
        theme: "G4 Tema",
        color: "#68e3ff",
        description: "G4 etkinlik",
        questions: "Soru",
        criteria: "Puan:100",
        rubric: "Oynanış:100",
        creative: "Kavram 1|concept,Kavram 2|concept,Renk 1|color,Renk 2|color,Cümle|sentence",
        threshold: 70,
        certificate: "Katılım Belgesi",
        ...extra,
      },
    ],
  );
  const eid = rows[0].id as string;
  await db.query("insert into roles(e,uid,role) values($1,$2,'Organizatör')", [eid, orgUid]);
  return eid;
}

test.beforeAll(async () => {
  await db.connect();
});

test.afterAll(async () => {
  await db.end();
});

test("G4-01 ACC-04 Yerel loopback SMTP hatasında kabul korunur ve tekrar deneme ile gönderilir", async () => {
  const orgUid = (await db.query("select id from users where email='org@example.test'")).rows[0].id;
  const orgCtx = await loginAs("org@example.test", process.env.DEMO_PASSWORD!);
  const pass = randomUUID() + "Aa1!";
  const email = `g4-smtp-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  const targetUid = await makeUser(email, "SMTP Adayı", pass);
  const eid = await createEvent(orgUid, "SMTP");
  await db.query(
    "insert into applications(e,uid,info,verified,verification_status,verification_method,state) values($1,$2,$3,true,'Doğrulandı','synthetic_seed','İncelemede')",
    [eid, targetUid, { category: "Programcı", grade: "2" }],
  );

  // Clear older unsent messages so processNextMail targets our event message deterministically
  await db.query("update messages set sent=true where not sent");

  expect(
    (
      await orgCtx.post("/api/decide", {
        headers,
        data: { e: eid, uid: targetUid, state: "Davet", reason: "Kabul edildi" },
      })
    ).status(),
  ).toBe(200);

  // Start ephemeral loopback SMTP sink that fails first, then succeeds
  let shouldFail = true;
  const received: string[] = [];
  const server = new SMTPServer({
    disabledCommands: ["AUTH", "STARTTLS"],
    onData(stream, _session, cb) {
      const chunks: Buffer[] = [];
      stream.on("data", (c) => chunks.push(c));
      stream.on("end", () => {
        if (shouldFail) {
          const err = new Error("Temporary local SMTP sink failure") as Error & { responseCode?: number };
          err.responseCode = 450;
          cb(err);
        } else {
          received.push(Buffer.concat(chunks).toString("utf8"));
          cb();
        }
      });
    },
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const addr = server.server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  const transport = nodemailer.createTransport({
    host: "127.0.0.1",
    port,
    secure: false,
    tls: { rejectUnauthorized: false },
  });

  try {
    // 1st attempt fails on SMTP
    const first = await processNextMail(db, transport);
    expect(first.processed).toBe(true);
    expect(first.sent).toBe(false);

    // Admission MUST still be committed as 'Davet' in DB!
    const { rows: appState } = await db.query(
      "select state from applications where e=$1 and uid=$2",
      [eid, targetUid],
    );
    expect(appState[0].state).toBe("Davet");

    const { rows: failedMsg } = await db.query(
      "select id, sent, tries, last_error from messages where id=$1",
      [first.id],
    );
    expect(failedMsg[0].sent).toBe(false);
    expect(failedMsg[0].tries).toBe(1);
    expect(failedMsg[0].last_error).toContain("Temporary local SMTP sink failure");

    // Organizer triggers manual retry via API, SMTP recovers, 2nd attempt delivers!
    expect(
      (await orgCtx.post("/api/retryMail", { headers, data: { e: eid, id: first.id } })).status(),
    ).toBe(200);
    shouldFail = false;
    const second = await processNextMail(db, transport);
    expect(second.processed).toBe(true);
    expect(second.sent).toBe(true);
    expect(received.length).toBeGreaterThanOrEqual(1);
    expect(received[0]).toContain(email);
  } finally {
    transport.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await orgCtx.dispose();
  }
});

test("G4-02 ACC-05 Kabul tek kullanımlık kimlik bağlantısı (gerçek doğrulanmış sentetik aday) ve daveti reddedince yedek daveti", async () => {
  const orgUid = (await db.query("select id from users where email='org@example.test'")).rows[0].id;
  const orgCtx = await loginAs("org@example.test", process.env.DEMO_PASSWORD!);
  const eid = await createEvent(orgUid, "Admit");
  const newEmail = `g4-admit-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  const initPass = randomUUID() + "Init1!";
  const candUid = await makeUser(newEmail, "Doğrulanmış Aday", initPass);

  // Genuine synthetic BAUN application + PDF transcript + organizer manual verification
  const candCtx = await loginAs(newEmail, initPass);
  const up = await candCtx.post("/api/upload?e=" + eid, {
    headers: { ...headers, "content-type": "application/pdf" },
    data: Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"),
  });
  expect(up.status()).toBe(200);
  const { id: pdfId } = await up.json();
  expect(
    (
      await candCtx.post("/api/apply", {
        headers,
        data: {
          e: eid,
          fullName: "Doğrulanmış Aday",
          faculty: "Mühendislik Fakültesi",
          department: "Bilgisayar Mühendisliği",
          student: "202413709555",
          phone: "05559998877",
          grade: "2",
          gpa: "3.40",
          category: "Programcı",
          file: pdfId,
          q0: "Oyun yapmak istiyorum",
        },
      })
    ).status(),
  ).toBe(200);
  await candCtx.dispose();

  expect(
    (
      await orgCtx.post("/api/verify", {
        headers,
        data: { e: eid, uid: candUid, decision: "Onay", note: "Sentetik transkript incelendi" },
      })
    ).status(),
  ).toBe(200);

  // Organizer invites the genuinely verified applicant via admitAccount -> preserves manual evidence & issues one-time token!
  const admitRes = await orgCtx.post("/api/admitAccount", {
    headers,
    data: { e: eid, email: newEmail, name: "Doğrulanmış Aday", reason: "Asil liste" },
  });
  expect(admitRes.status()).toBe(200);
  const admitJson = await admitRes.json();
  expect(admitJson.invitedForAdmission).toBe(true);
  expect(admitJson.verificationRequired).toBe(false);

  const { rows: privMsgs } = await db.query(
    "select m.body from messages m join users u on u.id=m.uid where u.email=$1 and m.private order by m.due desc limit 1",
    [newEmail],
  );
  const admitToken = privMsgs[0].body.split("#admit=").pop()!.trim();
  const anon = await request.newContext({ baseURL });
  const chosenPass = randomUUID() + "Admit1!";

  // First redemption succeeds (200), second reuse MUST fail (400)!
  expect(
    (
      await anon.post("/api/redeemAdmission", {
        headers,
        data: { token: admitToken, password: chosenPass },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await anon.post("/api/redeemAdmission", {
        headers,
        data: { token: admitToken, password: randomUUID() + "Admit2!" },
      })
    ).status(),
  ).toBe(400);

  // Add a waitlisted genuinely verified candidate, then newEmail declines invitation -> waitlist candidate automatically promoted!
  const resPass = randomUUID() + "Res1!";
  const resEmail = `g4-res-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  const resUid = await makeUser(resEmail, "Yedek Aday", resPass);
  const resPdf = (
    await db.query(
      "insert into files(e,uid,mime,data,size_bytes) values($1,$2,'application/pdf',$3,48) returning id",
      [eid, resUid, Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n")],
    )
  ).rows[0].id;
  await db.query(
    "insert into applications(e,uid,info,transcript,verified,verification_status,verification_method,verified_by,verified_at,state) values($1,$2,$3,$4,true,'Doğrulandı','manual_evidence',$5,now(),'Yedek')",
    [eid, resUid, { category: "Programcı", student: "202413709556" }, resPdf, orgUid],
  );

  const admittedCtx = await loginAs(newEmail, chosenPass);
  expect(
    (await admittedCtx.post("/api/decline", { headers, data: { e: eid, reason: "Katılamıyorum" } })).status(),
  ).toBe(200);

  const { rows: promotedRow } = await db.query(
    "select state from applications where e=$1 and uid=$2",
    [eid, resUid],
  );
  expect(promotedRow[0].state).toBe("Davet");

  await anon.dispose();
  await admittedCtx.dispose();
  await orgCtx.dispose();
});

test("G4-03 Çoklu eğitmen/yardımcı atama, ders materyalleri, tekil değerlendirme ve hakediş (ACC-16, ACC-17, ACC-18)", async () => {
  const orgUid = (await db.query("select id from users where email='org@example.test'")).rows[0].id;
  const orgCtx = await loginAs("org@example.test", process.env.DEMO_PASSWORD!);
  const pass = randomUUID() + "Staff1!";
  const t1Email = `g4-t1-${randomUUID().slice(0, 6)}@example.test`;
  const t2Email = `g4-t2-${randomUUID().slice(0, 6)}@example.test`;
  const h1Email = `g4-h1-${randomUUID().slice(0, 6)}@example.test`;
  const t1 = await makeUser(t1Email, "Eğitmen 1", pass);
  const t2 = await makeUser(t2Email, "Eğitmen 2", pass);
  const h1 = await makeUser(h1Email, "Yardımcı 1", pass);
  const eid = await createEvent(orgUid, "TrainFee");
  await db.query("insert into roles values($1,$2,'Eğitmen'),($1,$3,'Eğitmen'),($1,$4,'Yardımcı')", [eid, t1, t2, h1]);

  // Create lesson with MULTIPLE teachers (t1, t2) + helper (h1) + location + description
  expect(
    (
      await orgCtx.post("/api/lesson", {
        headers,
        data: {
          e: eid,
          title: "Çoklu Eğitmen Dersi",
          at: new Date(Date.now() - 3600000).toISOString(),
          minutes: "90",
          teacher: t1,
          teachers: `${t1},${t2}`,
          helper: h1,
          location: "Mühendislik B102",
          description: "Shader ve optimizasyon",
        },
      })
    ).status(),
  ).toBe(200);

  const lRow = (await db.query("select id from lessons where e=$1 limit 1", [eid])).rows[0];
  const lessonId = lRow.id as string;
  const t2Ctx = await loginAs(t2Email, pass);
  const h1Ctx = await loginAs(h1Email, pass);

  // Secondary teacher (t2) can share lesson material AND declare actual duration!
  expect(
    (
      await t2Ctx.post("/api/material", {
        headers,
        data: {
          e: eid,
          lesson: lessonId,
          title: "Sunum slaytları",
          materialType: "Sunum",
          url: "https://example.test/slides",
        },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await t2Ctx.post("/api/declareDuration", {
        headers,
        data: { e: eid, lesson: lessonId, minutes: "75", note: "15 dk erken bitti" },
      })
    ).status(),
  ).toBe(200);

  // Independent tariffs for t2 and h1
  expect((await orgCtx.post("/api/tariff", { headers, data: { e: eid, lesson: lessonId, uid: t2, rate: "400" } })).status()).toBe(200);
  expect((await orgCtx.post("/api/tariff", { headers, data: { e: eid, lesson: lessonId, uid: h1, rate: "200" } })).status()).toBe(200);

  // Approve original duration (60 min) + record correction (-15 min with reason) -> ACC-17!
  expect((await orgCtx.post("/api/pay", { headers, data: { e: eid, lesson: lessonId, uid: t2, minutes: "60" } })).status()).toBe(200);
  expect(
    (
      await orgCtx.post("/api/pay", {
        headers,
        data: { e: eid, lesson: lessonId, uid: t2, minutes: "-15", note: "Gerçekleşen süre düzeltmesi" },
      })
    ).status(),
  ).toBe(200);

  // ACC-17 proof: audit details MUST contain minutes, reason/note, isCorrection, rate, lesson
  const { rows: corrAudit } = await db.query(
    "select details from audit where e=$1 and action='pay' and (details->>'isCorrection')::boolean=true order by at desc limit 1",
    [eid],
  );
  expect(corrAudit).toHaveLength(1);
  expect(corrAudit[0].details.minutes).toBe(-15);
  expect(corrAudit[0].details.reason).toBe("Gerçekleşen süre düzeltmesi");
  expect(corrAudit[0].details.note).toBe("Gerçekleşen süre düzeltmesi");
  expect(corrAudit[0].details.rate).toBe(400);

  // ACC-16 proof: DB trigger blocks rate/minutes mutation with 23514, while paid endpoint transitions status to Ödendi with payment_note
  const payId = (await db.query("select id from payments where e=$1 and uid=$2 and note='' limit 1", [eid, t2])).rows[0].id;
  await expect(db.query("update payments set minutes=999 where id=$1", [payId])).rejects.toMatchObject({ code: "23514" });
  expect(
    (await orgCtx.post("/api/paid", { headers, data: { e: eid, id: payId, paymentNote: "Banka dekontu #101" } })).status(),
  ).toBe(200);
  const { rows: paidRow } = await db.query("select status, paid, paid_at, payment_note from payments where id=$1", [payId]);
  expect(paidRow[0].status).toBe("Ödendi");
  expect(paidRow[0].paid).toBe(true);
  expect(paidRow[0].paid_at).toBeTruthy();
  expect(paidRow[0].payment_note).toBe("Banka dekontu #101");

  // ACC-18 proof: helper h1 CANNOT see t2's rates, payments, or feeSummary!
  const h1State = await (await h1Ctx.get("/api/state?e=" + eid)).json();
  expect(h1State.payments.every((p: { uid: string }) => p.uid === h1)).toBe(true);
  expect(h1State.rates.every((r: { uid: string }) => r.uid === h1)).toBe(true);
  expect(h1State.feeSummary.every((f: { uid: string }) => f.uid === h1)).toBe(true);

  await t2Ctx.dispose();
  await h1Ctx.dispose();
  await orgCtx.dispose();
});

test("G4-04 Çoklu rol sertifikaları, otomatik belge üretimi (issueEligible), QR PDF, iptal (ACC-22) ve hatırlatmalar", async () => {
  const orgUid = (await db.query("select id from users where email='org@example.test'")).rows[0].id;
  const orgCtx = await loginAs("org@example.test", process.env.DEMO_PASSWORD!);
  const pass = randomUUID() + "Cert1!";
  const pEmail = `g4-p-${randomUUID().slice(0, 6)}@ogr.balikesir.edu.test`;
  const tEmail = `g4-ct-${randomUUID().slice(0, 6)}@example.test`;
  const jEmail = `g4-cj-${randomUUID().slice(0, 6)}@example.test`;
  const pUid = await makeUser(pEmail, "Katılımcı Belge", pass);
  const tUid = await makeUser(tEmail, "Eğitmen Belge", pass);
  const jUid = await makeUser(jEmail, "Jüri Belge", pass);

  // Create event ending in 3 hours and results in 12 hours so reminders trigger!
  const now = Date.now(), hr = 3600000;
  const eid = (
    await db.query(
      "insert into events(title,status,seats,opens,closes,starts,ends,results,config) values($1,'Yayında',20,$2,$3,$4,$5,$6,$7) returning id",
      [
        `G4-Cert-${randomUUID().slice(0, 6)}`,
        new Date(now - 48 * hr),
        new Date(now - 24 * hr),
        new Date(now - 12 * hr),
        new Date(now + 3 * hr),
        new Date(now + 12 * hr),
        {
          place: "BAÜN",
          theme: "Cert Tema",
          color: "#bdff52",
          description: "Cert",
          questions: "Soru",
          criteria: "Puan:100",
          rubric: "Oynanış:100",
          creative: "Kavram 1|concept,Kavram 2|concept,Renk 1|color,Renk 2|color,Cümle|sentence",
          threshold: 70,
          certificate: "Katılım Belgesi",
        },
      ],
    )
  ).rows[0].id as string;
  await db.query("insert into roles values($1,$2,'Organizatör'),($1,$3,'Eğitmen'),($1,$4,'Jüri')", [eid, orgUid, tUid, jUid]);
  const tid = (await db.query("insert into teams(e,name) values($1,'Cert Team') returning id", [eid])).rows[0].id;
  await db.query("insert into applications(e,uid,info,verified,verification_status,verification_method,state,team) values($1,$2,$3,true,'Doğrulandı','synthetic_seed','Katılıyor',$4)", [eid, pUid, { category: "Programcı" }, tid]);
  await db.query("insert into games(e,team,uid,version,info,final,public) values($1,$2,$3,1,$4,true,true)", [eid, tid, pUid, { title: "G4 Game" }]);
  const lId = (await db.query("insert into lessons(e,title,at,minutes,teacher) values($1,'Ders 1',$2,60,$3) returning id", [eid, new Date(now - 2 * hr), tUid])).rows[0].id;
  await db.query("insert into attendance values($1,$2,$3,'Katıldı')", [eid, lId, pUid]);

  // Schedule triggers submission + jury reminders idempotently
  await schedule(db);
  await schedule(db);
  const { rows: remRows } = await db.query(
    "select reminder_key from messages where e=$1 and reminder_key is not null",
    [eid],
  );
  expect(remRows.map((r) => r.reminder_key)).toEqual(
    expect.arrayContaining([`submit:${eid}:${pUid}`, `jury:${eid}:${jUid}`]),
  );

  // Automatic batch issuance creates Katılımcı, Eğitmen, and Jüri certs!
  const batchRes = await orgCtx.post("/api/issueEligible", { headers, data: { e: eid } });
  expect(batchRes.status()).toBe(200);
  const batchJson = await batchRes.json();
  expect(batchJson.issuedCount).toBe(3);

  // Also issue an Ödül certificate to the same participant (distinct role index allows it!)
  expect(
    (
      await orgCtx.post("/api/issue", {
        headers,
        data: { e: eid, uid: pUid, role: "Ödül", awardTitle: "En İyi Oynanış Birinciliği" },
      })
    ).status(),
  ).toBe(200);

  const { rows: certs } = await db.query("select id, details from certificates where e=$1", [eid]);
  expect(certs.map((c) => c.details.role)).toEqual(
    expect.arrayContaining(["Katılımcı", "Eğitmen", "Jüri", "Ödül"]),
  );

  // PDF with QR code renders cleanly and revocation invalidates (ACC-22)
  const awardCert = certs.find((c) => c.details.role === "Ödül")!;
  const anon = await request.newContext({ baseURL });
  const pdfRes = await anon.get("/api/pdf?id=" + awardCert.id);
  expect(pdfRes.status()).toBe(200);
  expect((await pdfRes.body()).subarray(0, 4).toString()).toBe("%PDF");

  expect((await orgCtx.post("/api/revoke", { headers, data: { e: eid, id: awardCert.id } })).status()).toBe(200);
  const ver = await (await anon.get("/api/verify?id=" + awardCert.id)).json();
  expect(ver.valid).toBe(false);
  expect(ver.revoked).toBe(true);
  expect((await anon.get("/api/pdf?id=" + awardCert.id)).status()).toBe(403);

  await anon.dispose();
  await orgCtx.dispose();
});
