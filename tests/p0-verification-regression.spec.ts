import { test, expect, request } from "@playwright/test";
import pg from "pg";
import fs from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import { password as hashPassword } from "../packages/domain/index.mjs";

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
const baseURL = process.env.APP_ORIGIN!;
const headers = { origin: baseURL, "x-jam": "1" };
const samplePdf = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n",
);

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

async function createOpenEvent(orgUid: string, suffix: string) {
  const now = Date.now(), day = 86400000;
  const { rows } = await db.query(
    "insert into events(title,year,status,seats,opens,closes,starts,ends,results,config) values($1,2027,'Yayında',20,$2,$3,$4,$5,$6,$7) returning id",
    [
      `P0-${suffix}-${randomUUID().slice(0, 6)}`,
      new Date(now - 5 * day),
      new Date(now + 2 * day),
      new Date(now + 3 * day),
      new Date(now + 5 * day),
      new Date(now + 7 * day),
      {
        place: "BAÜN",
        theme: "P0 Tema",
        color: "#68e3ff",
        description: "P0 izole etkinlik",
        questions: "Motivasyon",
        criteria: "Puan:100",
        rubric: "Oynanış:100",
        creative: "Kavram 1|concept,Kavram 2|concept,Renk 1|color,Renk 2|color,Cümle|sentence",
        threshold: 70,
        certificate: "Katılım Belgesi",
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

test("P0-01 Eski verified=true kayıtları 008.sql ile synthetic_seed yerine legacy_review_required/Beklemede olur ve gerçek kayıt kaybı yaşanmaz", async () => {
  const baseUrlObj = new URL(process.env.DATABASE_URL!);
  baseUrlObj.searchParams.delete("options");
  const adminClient = new pg.Client({ connectionString: baseUrlObj.href });
  const legacySchema = "legacy_p0_" + randomBytes(6).toString("hex");
  await adminClient.connect();
  try {
    await adminClient.query("create schema " + legacySchema);
    const schemaUrl = new URL(baseUrlObj.href);
    schemaUrl.searchParams.set("options", "-c search_path=" + legacySchema);
    const c = new pg.Client({ connectionString: schemaUrl.href });
    await c.connect();
    try {
      // Simulate pre-Stage-3 production database (001.sql + 002.sql, installation.demo = false)
      await c.query(fs.readFileSync("db/001.sql", "utf8"));
      await c.query(fs.readFileSync("db/002.sql", "utf8"));
      await c.query(
        "create table installation(singleton boolean primary key check(singleton), demo boolean not null)",
      );
      await c.query("insert into installation values(true, false)");

      const orgId = (
        await c.query(
          "insert into users(email,name,pass,active,admin) values('org@balikesir.edu.tr','Org','hash',true,true) returning id",
        )
      ).rows[0].id;
      const uPending = (
        await c.query(
          "insert into users(email,name,pass,active) values('legacy1@ogr.balikesir.edu.tr','Legacy 1','hash',true) returning id",
        )
      ).rows[0].id;
      const uInvited = (
        await c.query(
          "insert into users(email,name,pass,active) values('legacy2@ogr.balikesir.edu.tr','Legacy 2','hash',true) returning id",
        )
      ).rows[0].id;
      const uMember = (
        await c.query(
          "insert into users(email,name,pass,active) values('legacy3@ogr.balikesir.edu.tr','Legacy 3','hash',true) returning id",
        )
      ).rows[0].id;
      const uGenuine = (
        await c.query(
          "insert into users(email,name,pass,active) values('genuine@ogr.balikesir.edu.tr','Genuine','hash',true) returning id",
        )
      ).rows[0].id;

      const evId = (
        await c.query(
          "insert into events(title,status,seats,opens,closes,starts,ends,results,config) values('Prod Jam','Yayında',50,now()-interval '5 day',now()+interval '1 day',now()+interval '2 day',now()+interval '4 day',now()+interval '6 day','{}') returning id",
        )
      ).rows[0].id;
      const teamId = (
        await c.query(
          "insert into teams(e,name) values($1,'Legacy Team') returning id",
          [evId],
        )
      ).rows[0].id;

      // Legacy evidenceless verified=true rows (as created before Stage 3)
      await c.query(
        "insert into applications(e,uid,info,verified,state) values($1,$2,'{\"student\":\"012\"}',true,'İncelemede')",
        [evId, uPending],
      );
      await c.query(
        "insert into applications(e,uid,info,verified,state,deadline) values($1,$2,'{\"student\":\"013\"}',true,'Davet',now()+interval '24 hours')",
        [evId, uInvited],
      );
      await c.query(
        "insert into applications(e,uid,info,verified,state,team) values($1,$2,'{\"student\":\"014\"}',true,'Katılıyor',$3)",
        [evId, uMember, teamId],
      );

      // Run 003..007 first (simulating upgrade through historical migrations)
      for (const f of ["003.sql", "004.sql", "005.sql", "006.sql", "007.sql"]) {
        await c.query(fs.readFileSync("db/" + f, "utf8"));
      }
      // Add a genuinely manually verified row with real PDF transcript + student no + reviewer + timestamp
      const genuinePdf = (
        await c.query(
          "insert into files(e,uid,mime,data,size_bytes) values($1,$2,'application/pdf',$3,48) returning id",
          [evId, uGenuine, samplePdf],
        )
      ).rows[0].id;
      await c.query(
        "insert into applications(e,uid,info,transcript,verified,verification_status,verification_method,verification_note,verified_by,verified_at,state) values($1,$2,'{\"student\":\"202413709777\"}',$3,true,'Doğrulandı','manual_evidence','Manuel incelendi',$4,now(),'İncelemede')",
        [evId, uGenuine, genuinePdf, orgId],
      );

      // Now run db/008.sql remediation migration!
      await c.query(fs.readFileSync("db/008.sql", "utf8"));

      // Verify zero records lost
      const { rows: allRows } = await c.query(
        "select uid, state, team, verified, verification_status, verification_method, verified_by, verified_at from applications where e=$1",
        [evId],
      );
      expect(allRows).toHaveLength(4);
      const byUid = new Map(allRows.map((r) => [r.uid, r]));

      // Legacy pending -> legacy_review_required / Beklemede / verified=false (NOT synthetic_seed!)
      expect(byUid.get(uPending)).toMatchObject({
        state: "İncelemede",
        verified: false,
        verification_status: "Beklemede",
        verification_method: "legacy_review_required",
      });

      // Legacy Davet without evidence -> safely downgraded to İncelemede + legacy_review_required
      expect(byUid.get(uInvited)).toMatchObject({
        state: "İncelemede",
        verified: false,
        verification_status: "Beklemede",
        verification_method: "legacy_review_required",
      });

      // Legacy confirmed participant -> state & team PRESERVED (no data loss), flagged legacy_review_required (NOT synthetic_seed!)
      expect(byUid.get(uMember)).toMatchObject({
        state: "Katılıyor",
        team: teamId,
        verified: false,
        verification_status: "Beklemede",
        verification_method: "legacy_review_required",
      });

      // Genuine manual evidence row -> 100% preserved!
      expect(byUid.get(uGenuine)).toMatchObject({
        verified: true,
        verification_status: "Doğrulandı",
        verification_method: "manual_evidence",
        verified_by: orgId,
      });
      expect(byUid.get(uGenuine).verified_at).toBeTruthy();

      // DB-level constraint rejects forging manual_evidence without transcript/reviewer
      const uFake = (
        await c.query(
          "insert into users(email,name,pass,active) values('fake@ogr.balikesir.edu.tr','Fake','hash',true) returning id",
        )
      ).rows[0].id;
      await expect(
        c.query(
          "insert into applications(e,uid,info,verified,verification_status,verification_method,state) values($1,$2,'{}',true,'Doğrulandı','manual_evidence','İncelemede')",
          [evId, uFake],
        ),
      ).rejects.toMatchObject({ code: "23514" });
    } finally {
      await c.end();
    }
  } finally {
    if (/^legacy_p0_[a-f0-9]{12}$/.test(legacySchema)) {
      await adminClient.query("drop schema if exists " + legacySchema + " cascade");
    }
    await adminClient.end();
  }
});

test("P0-02 admitAccount transkript/manuel kanıt olmadan sahte doğrulama veya katılımcı kabulü vermez; gerçek kanıtı korur", async () => {
  const orgUid = (await db.query("select id from users where email='org@example.test'")).rows[0].id;
  const orgCtx = await loginAs("org@example.test", process.env.DEMO_PASSWORD!);
  const openEv = await createOpenEvent(orgUid, "AdmitGuard");

  // 1. Brand-new BAUN email via admitAccount WITHOUT application/transcript -> NO verified=true, NO manual_evidence, NO Davet!
  const unverifiedEmail = `p0-new-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  const res1 = await orgCtx.post("/api/admitAccount", {
    headers,
    data: { e: openEv, email: unverifiedEmail, name: "Kanıtsız Aday", reason: "Davet denemesi" },
  });
  expect(res1.status()).toBe(200);
  const body1 = await res1.json();
  expect(body1.accountCreated).toBe(true);
  expect(body1.invitedForAdmission).toBe(false);
  expect(body1.verificationRequired).toBe(true);

  const { rows: userRow } = await db.query(
    "select id, active, must_change_password from users where email=$1",
    [unverifiedEmail],
  );
  expect(userRow[0].active).toBe(false);
  expect(userRow[0].must_change_password).toBe(true);

  const { rows: appRows } = await db.query(
    "select * from applications where e=$1 and uid=$2",
    [openEv, userRow[0].id],
  );
  expect(appRows).toHaveLength(0);

  // Redeem one-time token (200 once, 400 on reuse), login, verify NO participant privileges and accept fails (409)!
  const { rows: privMsgs } = await db.query(
    "select body from messages where uid=$1 and private order by due desc limit 1",
    [userRow[0].id],
  );
  const tok = privMsgs[0].body.split("#admit=").pop()!.trim();
  const anon = await request.newContext({ baseURL });
  const newPass = randomUUID() + "P0Pass1!";
  expect((await anon.post("/api/redeemAdmission", { headers, data: { token: tok, password: newPass } })).status()).toBe(200);
  expect((await anon.post("/api/redeemAdmission", { headers, data: { token: tok, password: newPass } })).status()).toBe(400);

  const stuCtx = await loginAs(unverifiedEmail, newPass);
  expect((await stuCtx.post("/api/accept", { headers, data: { e: openEv } })).status()).toBe(409);
  const stuState = await (await stuCtx.get("/api/state?e=" + openEv)).json();
  expect(stuState.member).toBe(false);
  expect(stuState.effectiveRoles).not.toContain("Katılımcı");

  // 2. Existing UNVERIFIED application -> admitAccount STILL refuses to verify or invite!
  const up = await stuCtx.post("/api/upload?e=" + openEv, {
    headers: { ...headers, "content-type": "application/pdf" },
    data: samplePdf,
  });
  expect(up.status()).toBe(200);
  const { id: pdfId } = await up.json();
  expect(
    (
      await stuCtx.post("/api/apply", {
        headers,
        data: {
          e: openEv,
          fullName: "Kanıtsız Aday",
          faculty: "Mühendislik Fakültesi",
          department: "Bilgisayar Mühendisliği",
          student: "202413709601",
          phone: "05551110001",
          grade: "2",
          gpa: "3.25",
          category: "Programcı",
          file: pdfId,
          q0: "Başvuru yanıtı",
        },
      })
    ).status(),
  ).toBe(200);

  const res2 = await orgCtx.post("/api/admitAccount", {
    headers,
    data: { e: openEv, email: unverifiedEmail, name: "Kanıtsız Aday", reason: "Doğrulamasız deneme" },
  });
  expect(res2.status()).toBe(200);
  expect((await res2.json()).invitedForAdmission).toBe(false);
  const { rows: stillUnverified } = await db.query(
    "select verified, verification_status, state from applications where e=$1 and uid=$2",
    [openEv, userRow[0].id],
  );
  expect(stillUnverified[0]).toMatchObject({
    verified: false,
    verification_status: "Beklemede",
    state: "İncelemede",
  });

  // 3. After genuine manual organizer verification -> admitAccount invites AND preserves verified_by/verified_at/note/transcript!
  expect(
    (
      await orgCtx.post("/api/verify", {
        headers,
        data: { e: openEv, uid: userRow[0].id, decision: "Onay", note: "Kanıt #REF-2027 incelendi" },
      })
    ).status(),
  ).toBe(200);
  const beforeAdmit = (
    await db.query(
      "select verified_by, verified_at, verification_note, transcript from applications where e=$1 and uid=$2",
      [openEv, userRow[0].id],
    )
  ).rows[0];

  const res3 = await orgCtx.post("/api/admitAccount", {
    headers,
    data: { e: openEv, email: unverifiedEmail, name: "Kanıtsız Aday", reason: "Doğrulanmış davet" },
  });
  expect(res3.status()).toBe(200);
  expect((await res3.json()).invitedForAdmission).toBe(true);
  const afterAdmit = (
    await db.query(
      "select state, verified, verification_status, verification_method, verified_by, verified_at, verification_note, transcript from applications where e=$1 and uid=$2",
      [openEv, userRow[0].id],
    )
  ).rows[0];
  expect(afterAdmit.state).toBe("Davet");
  expect(afterAdmit.verified).toBe(true);
  expect(afterAdmit.verification_status).toBe("Doğrulandı");
  expect(afterAdmit.verification_method).toBe("manual_evidence");
  expect(afterAdmit.verified_by).toBe(beforeAdmit.verified_by);
  expect(+new Date(afterAdmit.verified_at)).toBe(+new Date(beforeAdmit.verified_at));
  expect(afterAdmit.verification_note).toBe("Kanıt #REF-2027 incelendi");
  expect(afterAdmit.transcript).toBe(pdfId);

  await anon.dispose();
  await stuCtx.dispose();
  await orgCtx.dispose();
});

test("P0-03 updateApplication aynı transkriptle öğrenci no/kimlik değişiminde doğrulamayı geçersiz kılar ve davet/kabul durumunda engellenir", async () => {
  const orgUid = (await db.query("select id from users where email='org@example.test'")).rows[0].id;
  const orgCtx = await loginAs("org@example.test", process.env.DEMO_PASSWORD!);
  const openEv = await createOpenEvent(orgUid, "UpdateReReview");

  const pass = randomUUID() + "Upd1!";
  const email = `p0-upd-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  const uid = await makeUser(email, "Güncelleme Adayı", pass);
  const ctx = await loginAs(email, pass);

  const up = await ctx.post("/api/upload?e=" + openEv, {
    headers: { ...headers, "content-type": "application/pdf" },
    data: samplePdf,
  });
  expect(up.status()).toBe(200);
  const { id: pdfId } = await up.json();

  const baseApp = {
    e: openEv,
    fullName: "Güncelleme Adayı",
    faculty: "Mühendislik Fakültesi",
    department: "Bilgisayar Mühendisliği",
    student: "202413709701",
    phone: "05553334455",
    grade: "2",
    gpa: "3.50",
    category: "Programcı",
    motivation: "İlk motivasyon",
    file: pdfId,
    q0: "Yanıt",
  };
  expect((await ctx.post("/api/apply", { headers, data: baseApp })).status()).toBe(200);
  expect(
    (
      await orgCtx.post("/api/verify", {
        headers,
        data: { e: openEv, uid, decision: "Onay", note: "İlk doğrulama" },
      })
    ).status(),
  ).toBe(200);

  // 1. Change ONLY student number while keeping SAME transcript (file: "") -> verification MUST be invalidated!
  expect(
    (
      await ctx.post("/api/updateApplication", {
        headers,
        data: { ...baseApp, file: "", student: "202413709799" },
      })
    ).status(),
  ).toBe(200);

  const { rows: afterStudentEdit } = await db.query(
    "select verified, verification_status, verification_method, verified_by, verified_at from applications where e=$1 and uid=$2",
    [openEv, uid],
  );
  expect(afterStudentEdit[0]).toMatchObject({
    verified: false,
    verification_status: "Beklemede",
    verification_method: "re_review_required",
    verified_by: null,
    verified_at: null,
  });

  // Organizer CANNOT invite until re-verified (409)!
  expect(
    (
      await orgCtx.post("/api/decide", {
        headers,
        data: { e: openEv, uid, state: "Davet", reason: "Yeniden doğrulamasız davet" },
      })
    ).status(),
  ).toBe(409);

  // 2. Re-verify, then edit ONLY non-identity field (motivation) -> verification preserved
  expect(
    (
      await orgCtx.post("/api/verify", {
        headers,
        data: { e: openEv, uid, decision: "Onay", note: "İkinci doğrulama" },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await ctx.post("/api/updateApplication", {
        headers,
        data: { ...baseApp, file: "", student: "202413709799", motivation: "Yeni motivasyon metni" },
      })
    ).status(),
  ).toBe(200);
  const { rows: afterMotiv } = await db.query(
    "select verified, verification_status from applications where e=$1 and uid=$2",
    [openEv, uid],
  );
  expect(afterMotiv[0]).toMatchObject({ verified: true, verification_status: "Doğrulandı" });

  // 3. Edit fullName with SAME transcript -> invalidated again!
  expect(
    (
      await ctx.post("/api/updateApplication", {
        headers,
        data: { ...baseApp, file: "", student: "202413709799", fullName: "Farklı İsim" },
      })
    ).status(),
  ).toBe(200);
  const { rows: afterName } = await db.query(
    "select verified, verification_status, verification_method from applications where e=$1 and uid=$2",
    [openEv, uid],
  );
  expect(afterName[0]).toMatchObject({
    verified: false,
    verification_status: "Beklemede",
    verification_method: "re_review_required",
  });

  // 4. Re-verify -> Invite (Davet) -> updateApplication MUST be blocked (409)! Accept (Katılıyor) -> MUST be blocked (409)!
  expect(
    (await orgCtx.post("/api/verify", { headers, data: { e: openEv, uid, decision: "Onay" } })).status(),
  ).toBe(200);
  expect(
    (await orgCtx.post("/api/decide", { headers, data: { e: openEv, uid, state: "Davet", reason: "Onaylandı" } })).status(),
  ).toBe(200);
  expect(
    (
      await ctx.post("/api/updateApplication", {
        headers,
        data: { ...baseApp, file: "", student: "202413709799", fullName: "Davet Sonrası Değişim" },
      })
    ).status(),
  ).toBe(409);

  expect((await ctx.post("/api/accept", { headers, data: { e: openEv } })).status()).toBe(200);
  expect(
    (
      await ctx.post("/api/updateApplication", {
        headers,
        data: { ...baseApp, file: "", student: "202413709799", fullName: "Kabul Sonrası Değişim" },
      })
    ).status(),
  ).toBe(409);

  await ctx.dispose();
  await orgCtx.dispose();
});
