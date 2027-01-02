import { test, expect, request, APIRequestContext } from "@playwright/test";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { password as hashPassword } from "../packages/domain/index.mjs";

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
const baseURL = process.env.APP_ORIGIN!;
const headers = { origin: baseURL, "x-jam": "1" };
const samplePdf = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n",
);

async function makeUser(email: string, name: string, pass: string, admin = false) {
  const { rows } = await db.query(
    "insert into users(email,name,pass,active,admin) values($1,$2,$3,true,$4) returning id",
    [email, name, await hashPassword(pass), admin],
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
  return { ctx, status: r.status() };
}

test.beforeAll(async () => {
  await db.connect();
});

test.afterAll(async () => {
  await db.end();
});

test("G1-01 BAÜN dışı .edu.tr ve @example.test başvuruları reddedilir, transkritsiz doğrulama engellenir", async () => {
  const pass = randomUUID() + "Aa1!";
  const otherEduEmail = `nonbaun-${randomUUID().slice(0, 8)}@other-university.edu.tr`;
  const baunEmail = `baun-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  const otherUid = await makeUser(otherEduEmail, "Dış Öğrenci", pass);
  const baunUid = await makeUser(baunEmail, "BAÜN Öğrenci", pass);

  const { ctx: orgCtx } = await loginAs("org@example.test", process.env.DEMO_PASSWORD!);
  const { ctx: otherCtx, status: s1 } = await loginAs(otherEduEmail, pass);
  const { ctx: baunCtx, status: s2 } = await loginAs(baunEmail, pass);
  expect(s1).toBe(200);
  expect(s2).toBe(200);

  const state = await (await orgCtx.get("/api/state")).json();
  const openEventId = state.events.find((x: { title: string }) => x.title === "Kış Jam").id;

  // Non-BAUN .edu.tr must be rejected (403)
  const badRes = await otherCtx.post("/api/apply", {
    headers,
    data: {
      e: openEventId,
      school: "Diğer Üniversite",
      department: "Bilgisayar Mühendisliği",
      student: "202413709099",
      skill: "Programlama",
      q0: "Deneme",
    },
  });
  expect(badRes.status()).toBe(403);
  const { rows: badRows } = await db.query(
    "select 1 from applications where e=$1 and uid=$2",
    [openEventId, otherUid],
  );
  expect(badRows).toHaveLength(0);

  // Valid BAUN email with invalid student number rejected (400)
  const badStudent = await baunCtx.post("/api/apply", {
    headers,
    data: {
      e: openEventId,
      faculty: "Mühendislik Fakültesi",
      department: "Bilgisayar Mühendisliği",
      student: "123",
      phone: "05551112233",
      grade: "2",
      gpa: "3.20",
      category: "Programcı",
      q0: "Deneme",
    },
  });
  expect(badStudent.status()).toBe(400);

  // Valid BAUN email without transcript -> apply rejected (400)
  const missingFile = await baunCtx.post("/api/apply", {
    headers,
    data: {
      e: openEventId,
      faculty: "Mühendislik Fakültesi",
      department: "Bilgisayar Mühendisliği",
      student: "202413709055",
      phone: "05551112233",
      grade: "2",
      gpa: "3.20",
      category: "Programcı",
      q0: "Deneme",
    },
  });
  expect(missingFile.status()).toBe(400);

  // Defense-in-depth: even if DB row exists without transcript, verify MUST fail (409)
  await db.query(
    "insert into applications(e,uid,info,transcript) values($1,$2,$3,null)",
    [
      openEventId,
      baunUid,
      {
        faculty: "Mühendislik Fakültesi",
        department: "Bilgisayar Mühendisliği",
        student: "202413709055",
        phone: "05551112233",
        grade: "2",
        gpa: 3.2,
        category: "Programcı",
        baunEmail: true,
      },
    ],
  );

  const verifyWithoutPdf = await orgCtx.post("/api/verify", {
    headers,
    data: { e: openEventId, uid: baunUid, decision: "Onay" },
  });
  expect(verifyWithoutPdf.status()).toBe(409);

  // Reject verification records explicit manual rejection
  const verifyReject = await orgCtx.post("/api/verify", {
    headers,
    data: {
      e: openEventId,
      uid: baunUid,
      decision: "Red",
      note: "Transkript eksik",
    },
  });
  expect(verifyReject.status()).toBe(200);
  const { rows: afterReject } = await db.query(
    "select verified, verification_status, verification_method, verification_note from applications where e=$1 and uid=$2",
    [openEventId, baunUid],
  );
  expect(afterReject[0].verified).toBe(false);
  expect(afterReject[0].verification_status).toBe("Reddedildi");
  expect(afterReject[0].verification_method).toBe("manual_evidence");
  expect(afterReject[0].verification_note).toBe("Transkript eksik");

  // Upload PDF and attach to application, then verify succeeds with manual evidence metadata
  const up = await baunCtx.post("/api/upload?e=" + openEventId, {
    headers: { ...headers, "content-type": "application/pdf" },
    data: samplePdf,
  });
  expect(up.status()).toBe(200);
  const { id: pdfId } = await up.json();
  await db.query(
    "update applications set transcript=$1 where e=$2 and uid=$3",
    [pdfId, openEventId, baunUid],
  );
  const verifyOk = await orgCtx.post("/api/verify", {
    headers,
    data: {
      e: openEventId,
      uid: baunUid,
      decision: "Onay",
      note: "Transkript kontrol edildi",
    },
  });
  expect(verifyOk.status()).toBe(200);
  const { rows: afterOk } = await db.query(
    "select verified, verification_status, verification_method, verified_by, verified_at from applications where e=$1 and uid=$2",
    [openEventId, baunUid],
  );
  expect(afterOk[0].verified).toBe(true);
  expect(afterOk[0].verification_status).toBe("Doğrulandı");
  expect(afterOk[0].verification_method).toBe("manual_evidence");
  expect(afterOk[0].verified_by).toBeTruthy();
  expect(afterOk[0].verified_at).toBeTruthy();

  await orgCtx.dispose();
  await otherCtx.dispose();
  await baunCtx.dispose();
});

test("G1-02 Sertifika doğrulama gizliliği, anonim rol UID gizleme ve etkili roller", async () => {
  const anon = await request.newContext({ baseURL });
  const { ctx: orgCtx } = await loginAs("org@example.test", process.env.DEMO_PASSWORD!);
  const { ctx: efeCtx } = await loginAs("efe@example.test", process.env.DEMO_PASSWORD!);

  const anonState = await (await anon.get("/api/state")).json();
  expect(anonState.effectiveRoles).toEqual(["Ziyaretçi"]);
  for (const r of anonState.roles) {
    expect(r.uid).toBeUndefined();
  }
  for (const l of anonState.lessons) {
    expect(l.teacher).toBeNull();
    expect(l.teacher_name).toBeTruthy();
  }

  const jamEvent = anonState.events.find((x: { title: string }) => x.title === "Kampüs Jam");
  const efeState = await (await efeCtx.get("/api/state?e=" + jamEvent.id)).json();
  expect(efeState.effectiveRoles).toContain("Katılımcı");

  // Issue a certificate to Ada (not revoked) and inspect anonymous vs owner verify response
  const { rows: adaRows } = await db.query(
    "select id from users where email='ada@example.test'",
  );
  const adaId = adaRows[0].id;
  await orgCtx.post("/api/issue", {
    headers,
    data: { e: jamEvent.id, uid: adaId },
  });
  const { rows: certRows } = await db.query(
    "select id from certificates where e=$1 and uid=$2 and not revoked",
    [jamEvent.id, adaId],
  );
  const certId = certRows[0].id;

  const anonVerify = await (await anon.get("/api/verify?id=" + certId)).json();
  expect(anonVerify.valid).toBe(true);
  expect(anonVerify.holder).toBe("A*** T***");
  expect(JSON.stringify(anonVerify)).not.toContain("Ada Tan");

  const orgVerify = await (await orgCtx.get("/api/verify?id=" + certId)).json();
  expect(orgVerify.holder).toBe("Ada Tan");

  await anon.dispose();
  await orgCtx.dispose();
  await efeCtx.dispose();
});

test("G1-03 Parola değiştirme, tüm oturum iptali ve başarısız giriş hız sınırı", async () => {
  const pass1 = randomUUID() + "Aa1!";
  const pass2 = randomUUID() + "Bb2!";
  const email = `sec-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  await makeUser(email, "Güvenlik Testi", pass1);

  const sA = await loginAs(email, pass1);
  const sB = await loginAs(email, pass1);
  expect(sA.status).toBe(200);
  expect(sB.status).toBe(200);

  // Wrong current password rejected
  expect(
    (
      await sA.ctx.post("/api/password", {
        headers,
        data: { currentPassword: "wrong-password-123", password: pass2 },
      })
    ).status(),
  ).toBe(401);

  // Same password rejected
  expect(
    (
      await sA.ctx.post("/api/password", {
        headers,
        data: { currentPassword: pass1, password: pass1 },
      })
    ).status(),
  ).toBe(400);

  // Valid password change succeeds, rotates sA cookie, invalidates sB session
  expect(
    (
      await sA.ctx.post("/api/password", {
        headers,
        data: { currentPassword: pass1, password: pass2 },
      })
    ).status(),
  ).toBe(200);

  expect((await (await sB.ctx.get("/api/state")).json()).u.id).toBeUndefined();
  expect((await (await sA.ctx.get("/api/state")).json()).u.id).toBeTruthy();

  // logoutAll revokes remaining sessions
  expect((await sA.ctx.post("/api/logoutAll", { headers, data: {} })).status()).toBe(200);
  expect((await (await sA.ctx.get("/api/state")).json()).u.id).toBeUndefined();

  // Failed login rate limiting: 5 bad attempts -> 6th returns 429
  const badCtx: APIRequestContext = await request.newContext({ baseURL });
  for (let i = 0; i < 5; i++) {
    const res = await badCtx.post("/api/login", {
      headers,
      data: { email, password: "wrong-password-" + i },
    });
    expect(res.status()).toBe(401);
  }
  const locked = await badCtx.post("/api/login", {
    headers,
    data: { email, password: pass2 },
  });
  expect(locked.status()).toBe(429);

  // Verify audit recorded login_failed without passwords
  const { rows: failAudits } = await db.query(
    "select details from audit where action='login_failed' order by at desc limit 1",
  );
  expect(failAudits).toHaveLength(1);
  expect(JSON.stringify(failAudits[0].details)).not.toContain("wrong-password");

  await sA.ctx.dispose();
  await sB.ctx.dispose();
  await badCtx.dispose();
});

test("G1-04 Çoklu rol, etkinlik bazlı organizatör izolasyonu, retention ve anonimleştirme", async () => {
  const pass = randomUUID() + "Cc3!";
  const org2Email = `org2-${randomUUID().slice(0, 8)}@example.test`;
  const org2Uid = await makeUser(org2Email, "İkinci Organizatör", pass);
  const { ctx: adminCtx } = await loginAs("admin@example.test", process.env.DEMO_PASSWORD!);
  const { ctx: org2Ctx } = await loginAs(org2Email, pass);

  const st = await (await adminCtx.get("/api/state")).json();
  const evA = st.events.find((x: { title: string }) => x.title === "Kış Jam").id;
  const evB = st.events.find((x: { title: string }) => x.title === "Kampüs Jam").id;

  // Assign BOTH Organizatör and Eğitmen roles to org2 on evA ONLY
  expect(
    (await adminCtx.post("/api/role", { headers, data: { e: evA, email: org2Email, role: "Organizatör" } })).status(),
  ).toBe(200);
  expect(
    (await adminCtx.post("/api/role", { headers, data: { e: evA, email: org2Email, role: "Eğitmen" } })).status(),
  ).toBe(200);

  const evAState = await (await org2Ctx.get("/api/state?e=" + evA)).json();
  expect(evAState.effectiveRoles).toEqual(expect.arrayContaining(["Organizatör", "Eğitmen"]));

  // org2 CANNOT mutate evB (cross-event organizer isolation)
  const crossEventRes = await org2Ctx.post("/api/announce", {
    headers,
    data: { e: evB, text: "Yetkisiz duyuru", role: "Tümü" },
  });
  expect(crossEventRes.status()).toBe(403);

  // Retention cleanup endpoint (admin only)
  expect((await org2Ctx.post("/api/retention", { headers, data: {} })).status()).toBe(403);
  const retRes = await adminCtx.post("/api/retention", { headers, data: {} });
  expect(retRes.status()).toBe(200);
  const retJson = await retRes.json();
  expect(retJson.ok).toBe(true);

  // Anonymize requires disabled user first
  expect(
    (await adminCtx.post("/api/anonymize", { headers, data: { uid: org2Uid } })).status(),
  ).toBe(409);
  expect(
    (await adminCtx.post("/api/access", { headers, data: { uid: org2Uid } })).status(),
  ).toBe(200);
  expect(
    (await adminCtx.post("/api/anonymize", { headers, data: { uid: org2Uid } })).status(),
  ).toBe(200);

  const { rows: anonUser } = await db.query(
    "select name,email,anonymized,disabled from users where id=$1",
    [org2Uid],
  );
  expect(anonUser[0].anonymized).toBe(true);
  expect(anonUser[0].name).toBe("Anonimleştirilmiş Kullanıcı");
  expect(anonUser[0].email).toContain("@anonymized.invalid");

  await adminCtx.dispose();
  await org2Ctx.dispose();
});
