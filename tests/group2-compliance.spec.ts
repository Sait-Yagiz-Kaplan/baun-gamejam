import { test, expect, request } from "@playwright/test";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { password as hashPassword } from "../packages/domain/index.mjs";

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
const baseURL = process.env.APP_ORIGIN!;
const headers = { origin: baseURL, "x-jam": "1" };

function buildValidPdf(sizeBytes?: number) {
  const head = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n");
  const tail = Buffer.from("\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n");
  if (!sizeBytes || sizeBytes <= head.length + tail.length) {
    return Buffer.concat([head, tail]);
  }
  const padLen = sizeBytes - head.length - tail.length;
  const pad = Buffer.alloc(padLen, 0x20);
  pad[0] = 0x25; // PDF comment '%'
  return Buffer.concat([head, pad, tail]);
}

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

test.beforeAll(async () => {
  await db.connect();
});

test.afterAll(async () => {
  await db.end();
});

test("G2-01 Transkript PDF 10 MB sınırı (10 MiB+1 geçerli PDF 413, geçerli PDF 200) ve zorunlu başvuru alanları", async () => {
  const pass = randomUUID() + "Aa1!";
  const email = `g2a-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  await makeUser(email, "G2 Öğrenci", pass);
  const ctx = await loginAs(email, pass);
  const st = await (await ctx.get("/api/state")).json();
  const openEv = st.events.find((x: { title: string }) => x.title === "Kış Jam").id;

  // 10 MiB + 1 byte VALID PDF MUST return 413 (not 415!)
  const oversizedPdf = buildValidPdf(10 * 1024 * 1024 + 1);
  const overRes = await ctx.post("/api/upload?e=" + openEv, {
    headers: { ...headers, "content-type": "application/pdf" },
    data: oversizedPdf,
  });
  expect(overRes.status()).toBe(413);

  // Valid small PDF succeeds
  const validPdf = buildValidPdf();
  const okUp = await ctx.post("/api/upload?e=" + openEv, {
    headers: { ...headers, "content-type": "application/pdf" },
    data: validPdf,
  });
  expect(okUp.status()).toBe(200);
  const { id: fileId } = await okUp.json();

  const validPayload = {
    e: openEv,
    fullName: "G2 Öğrenci",
    faculty: "Mühendislik Fakültesi",
    department: "Bilgisayar Mühendisliği",
    student: "202413709101",
    phone: "05551234567",
    grade: "2",
    gpa: "3.55",
    category: "Programcı",
    experience: "2D platformer prototipi",
    technologies: "Godot, GDScript, Git",
    motivation: "Ekip çalışması deneyimi kazanmak",
    file: fileId,
    q0: "Oyun geliştirmeyi seviyorum",
  };

  // Negative validations: invalid phone, invalid GPA (>4), invalid grade, invalid category, missing file
  expect((await ctx.post("/api/apply", { headers, data: { ...validPayload, phone: "12345" } })).status()).toBe(400);
  expect((await ctx.post("/api/apply", { headers, data: { ...validPayload, gpa: "4.50" } })).status()).toBe(400);
  expect((await ctx.post("/api/apply", { headers, data: { ...validPayload, grade: "9" } })).status()).toBe(400);
  expect((await ctx.post("/api/apply", { headers, data: { ...validPayload, category: "Ses" } })).status()).toBe(400);
  expect((await ctx.post("/api/apply", { headers, data: { ...validPayload, file: "" } })).status()).toBe(400);

  // Valid submission succeeds
  expect((await ctx.post("/api/apply", { headers, data: validPayload })).status()).toBe(200);

  // Update application within open window works and preserves transcript if not changed
  expect(
    (
      await ctx.post("/api/updateApplication", {
        headers,
        data: { ...validPayload, file: "", gpa: "3.75", motivation: "Güncellenmiş motivasyon" },
      })
    ).status(),
  ).toBe(200);

  const afterUpd = await (await ctx.get("/api/state?e=" + openEv)).json();
  expect(afterUpd.me.info.gpa).toBe(3.75);
  expect(afterUpd.me.info.motivation).toBe("Güncellenmiş motivasyon");
  expect(afterUpd.me.transcript).toBe(fileId);

  await ctx.dispose();
});

test("G2-02 2./3. sınıf önceliği, önceki yıl ret önceliği (ACC-03), özel organizatör notu ve sunucu tarafı filtreleme", async () => {
  const pass = randomUUID() + "Bb2!";
  const e1 = `g2-g1-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  const e2 = `g2-g2-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  const e3 = `g2-rej-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  const uid1 = await makeUser(e1, "Birinci Sınıf", pass);
  const uid2 = await makeUser(e2, "İkinci Sınıf", pass);
  const uid3 = await makeUser(e3, "Önceki Retli Üçüncü Sınıf", pass);

  const orgCtx = await loginAs("org@example.test", process.env.DEMO_PASSWORD!);
  const st = await (await orgCtx.get("/api/state")).json();
  const openEv = st.events.find((x: { title: string }) => x.title === "Kış Jam").id;
  const archiveEv = st.events.find((x: { title: string }) => x.title === "Bahar Jam").id;

  // Insert prior-year rejection for uid3 on archiveEv
  await db.query(
    "insert into applications(e,uid,info,verified,verification_status,verification_method,state,reason) values($1,$2,$3,true,'Doğrulandı','synthetic_seed','Ret','Kontenjan doluydu')",
    [archiveEv, uid3, { category: "Tasarımcı", grade: "2", gpa: 3.0 }],
  );

  // All 3 apply to openEv and get identical review score (80)
  for (const [email, grade, cat] of [
    [e1, "1", "Programcı"],
    [e2, "2", "Programcı"],
    [e3, "3", "Tasarımcı"],
  ] as const) {
    const c = await loginAs(email, pass);
    const up = await c.post("/api/upload?e=" + openEv, {
      headers: { ...headers, "content-type": "application/pdf" },
      data: buildValidPdf(),
    });
    expect(up.status()).toBe(200);
    const { id: fId } = await up.json();
    expect(
      (
        await c.post("/api/apply", {
          headers,
          data: {
            e: openEv,
            faculty: "Mühendislik Fakültesi",
            department: "Bilgisayar Mühendisliği",
            student: "2024137092" + grade + "0",
            phone: "0555123450" + grade,
            grade,
            gpa: "3.30",
            category: cat,
            file: fId,
            q0: "Yanıt",
          },
        })
      ).status(),
    ).toBe(200);
    await c.dispose();
  }

  for (const [targetUid, note] of [
    [uid1, "Özel organizatör notu G1"],
    [uid2, "Özel organizatör notu G2"],
    [uid3, "Özel organizatör notu G3"],
  ] as const) {
    expect(
      (
        await orgCtx.post("/api/review", {
          headers,
          data: { e: openEv, uid: targetUid, marks: "80,80", note },
        })
      ).status(),
    ).toBe(200);
  }

  const orgState = await (await orgCtx.get("/api/state?e=" + openEv)).json();
  const apps = orgState.apps as Array<{
    uid: string;
    score: string;
    priority_score: number;
    grade_priority: boolean;
    rejected: number;
    reviews: Array<{ note: string }>;
  }>;
  const a1 = apps.find((x) => x.uid === uid1)!;
  const a2 = apps.find((x) => x.uid === uid2)!;
  const a3 = apps.find((x) => x.uid === uid3)!;

  // Priority ordering: uid3 (score 80 + grade 5 + prior rejection 5 = 90) > uid2 (80 + grade 5 = 85) > uid1 (80)
  expect(a3.rejected).toBe(1);
  expect(a3.grade_priority).toBe(true);
  expect(a2.grade_priority).toBe(true);
  expect(a1.grade_priority).toBe(false);
  expect(a3.priority_score).toBe(90);
  expect(a2.priority_score).toBe(85);
  expect(a1.priority_score).toBe(80);
  expect(apps.indexOf(a3)).toBeLessThan(apps.indexOf(a2));
  expect(apps.indexOf(a2)).toBeLessThan(apps.indexOf(a1));

  // Private organizer notes visible to organizer, NOT to applicants
  expect(a3.reviews[0].note).toBe("Özel organizatör notu G3");
  const applicantCtx = await loginAs(e3, pass);
  const appState = await (await applicantCtx.get("/api/state?e=" + openEv)).json();
  expect(JSON.stringify(appState)).not.toContain("Özel organizatör notu G3");

  // Server-side filtering by category and grade works
  const filtered = await (
    await orgCtx.get("/api/state?e=" + openEv + "&appCategory=Tasar%C4%B1mc%C4%B1&appGrade=3")
  ).json();
  expect(filtered.apps.some((x: { uid: string }) => x.uid === uid3)).toBe(true);
  expect(filtered.apps.every((x: { info: { category: string; grade: string } }) => x.info.category === "Tasarımcı" && x.info.grade === "3")).toBe(true);

  await orgCtx.dispose();
  await applicantCtx.dispose();
});
