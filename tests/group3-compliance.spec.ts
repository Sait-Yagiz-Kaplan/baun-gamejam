import { test, expect, request } from "@playwright/test";
import pg from "pg";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { password as hashPassword } from "../packages/domain/index.mjs";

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

async function createIsolatedEvent(orgUid: string, titleSuffix: string, seats: number, extraConfig: Record<string, unknown> = {}) {
  const now = Date.now(), day = 86400000;
  const { rows } = await db.query(
    "insert into events(title,status,seats,opens,closes,starts,ends,results,config) values($1,'Yayında',$2,$3,$4,$5,$6,$7,$8) returning id",
    [
      `G3-${titleSuffix}-${randomUUID().slice(0, 6)}`,
      seats,
      new Date(now - 5 * day),
      new Date(now + 2 * day),
      new Date(now + 3 * day),
      new Date(now + 5 * day),
      new Date(now + 7 * day),
      {
        place: "BAÜN",
        theme: "G3 Test Tema",
        color: "#68e3ff",
        description: "G3 izole etkinlik",
        questions: "Motivasyon",
        criteria: "Puan:100",
        rubric: "Oynanış:100",
        creative: "Kavram 1|concept,Kavram 2|concept,Renk 1|color,Renk 2|color,Cümle|sentence",
        threshold: 70,
        certificate: "Katılım Belgesi",
        ...extraConfig,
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

test("G3-01 ACC-02 Son kontenjan için iki eşzamanlı katılım onayı (accept) yarışı ve kategori kontenjanı", async () => {
  const orgUid = (await db.query("select id from users where email='org@example.test'")).rows[0].id;
  const pass = randomUUID() + "Aa1!";
  const eA = `g3-acc-a-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  const eB = `g3-acc-b-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  const uA = await makeUser(eA, "Aday A", pass);
  const uB = await makeUser(eB, "Aday B", pass);

  // Event with 1 seat and overbook invites enabled so TWO candidates are concurrently in 'Davet'
  const eid = await createIsolatedEvent(orgUid, "AcceptRace", 1, {
    allowOverbookInvites: true,
    programmerSeats: 1,
    designerSeats: 1,
  });
  for (const u of [uA, uB]) {
    await db.query(
      "insert into applications(e,uid,info,verified,verification_status,verification_method,state,deadline) values($1,$2,$3,true,'Doğrulandı','synthetic_seed','Davet',now()+interval '24 hours')",
      [eid, u, { category: "Programcı", grade: "2", gpa: 3.5 }],
    );
  }

  const ctxA = await loginAs(eA, pass);
  const ctxB = await loginAs(eB, pass);
  const statuses = (
    await Promise.all([
      ctxA.post("/api/accept", { headers, data: { e: eid } }).then((r) => r.status()),
      ctxB.post("/api/accept", { headers, data: { e: eid } }).then((r) => r.status()),
    ])
  ).sort();
  expect(statuses).toEqual([200, 409]);

  const { rows: confirmed } = await db.query(
    "select count(*)::int n from applications where e=$1 and state='Katılıyor'",
    [eid],
  );
  expect(confirmed[0].n).toBe(1);

  // Category quota test: 2 seats total, programmerSeats=1, designerSeats=1 -> 2nd programmer invite rejected
  const eidCat = await createIsolatedEvent(orgUid, "CatQuota", 2, {
    programmerSeats: 1,
    designerSeats: 1,
  });
  const eP1 = `g3-p1-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  const eP2 = `g3-p2-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  const eD1 = `g3-d1-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  const uP1 = await makeUser(eP1, "Prog 1", pass);
  const uP2 = await makeUser(eP2, "Prog 2", pass);
  const uD1 = await makeUser(eD1, "Des 1", pass);
  for (const [u, cat] of [[uP1, "Programcı"], [uP2, "Programcı"], [uD1, "Tasarımcı"]] as const) {
    await db.query(
      "insert into applications(e,uid,info,verified,verification_status,verification_method,state) values($1,$2,$3,true,'Doğrulandı','synthetic_seed','İncelemede')",
      [eidCat, u, { category: cat, grade: "2", gpa: 3.5 }],
    );
  }
  const orgCtx = await loginAs("org@example.test", process.env.DEMO_PASSWORD!);
  expect((await orgCtx.post("/api/decide", { headers, data: { e: eidCat, uid: uP1, state: "Davet", reason: "Programcı 1" } })).status()).toBe(200);
  expect((await orgCtx.post("/api/decide", { headers, data: { e: eidCat, uid: uP2, state: "Davet", reason: "Programcı 2" } })).status()).toBe(409);
  expect((await orgCtx.post("/api/decide", { headers, data: { e: eidCat, uid: uD1, state: "Davet", reason: "Tasarımcı 1" } })).status()).toBe(200);

  await ctxA.dispose();
  await ctxB.dispose();
  await orgCtx.dispose();
});

test("G3-02 ACC-10 Tasarımcı yetersizliğinde ret, dengeli 2P+1D takım oluşturma, yeniden dağıtım ve geçmiş", async () => {
  const orgUid = (await db.query("select id from users where email='org@example.test'")).rows[0].id;
  const orgCtx = await loginAs("org@example.test", process.env.DEMO_PASSWORD!);
  const pass = randomUUID() + "Bb2!";

  // Shortage event: 3 programmers + 1 designer for size 2 -> BOTH preview and allocate MUST reject (409)
  const eidShort = await createIsolatedEvent(orgUid, "Shortage", 20);
  const shortUsers: Array<{ id: string; cat: string }> = [];
  for (const [idx, cat] of ["Programcı", "Programcı", "Programcı", "Tasarımcı"].entries()) {
    const id = await makeUser(`g3-sh-${idx}-${randomUUID().slice(0, 6)}@ogr.balikesir.edu.test`, `Short ${idx}`, pass);
    shortUsers.push({ id, cat });
    await db.query(
      "insert into applications(e,uid,info,verified,verification_status,verification_method,state) values($1,$2,$3,true,'Doğrulandı','synthetic_seed','Katılıyor')",
      [eidShort, id, { category: cat, skill: cat === "Programcı" ? "Programlama" : "Tasarım" }],
    );
  }
  expect((await orgCtx.post("/api/preview", { headers, data: { e: eidShort, size: "2" } })).status()).toBe(409);
  expect(
    (
      await orgCtx.post("/api/allocate", {
        headers,
        data: {
          e: eidShort,
          size: "2",
          prefix: "Test",
          [shortUsers[0].id]: "1",
          [shortUsers[3].id]: "1",
          [shortUsers[1].id]: "2",
          [shortUsers[2].id]: "2",
        },
      })
    ).status(),
  ).toBe(409);
  const { rows: shortTeams } = await db.query("select count(*)::int n from teams where e=$1", [eidShort]);
  expect(shortTeams[0].n).toBe(0);

  // Balanced event: 4 programmers + 2 designers -> 2 teams of 2P + 1D
  const eidBal = await createIsolatedEvent(orgUid, "Balanced", 20, {
    teamSize: 3,
    programmersPerTeam: 2,
    designersPerTeam: 1,
  });
  for (const [idx, cat] of ["Programcı", "Programcı", "Programcı", "Programcı", "Tasarımcı", "Tasarımcı"].entries()) {
    const id = await makeUser(`g3-bal-${idx}-${randomUUID().slice(0, 6)}@ogr.balikesir.edu.test`, `Bal ${idx}`, pass);
    await db.query(
      "insert into applications(e,uid,info,verified,verification_status,verification_method,state) values($1,$2,$3,true,'Doğrulandı','synthetic_seed','Katılıyor')",
      [eidBal, id, { category: cat, skill: cat }],
    );
  }
  const prevRes = await orgCtx.post("/api/preview", { headers, data: { e: eidBal, size: "3" } });
  expect(prevRes.status()).toBe(200);
  const { preview } = await prevRes.json();
  const allocBody: Record<string, string> = { e: eidBal, size: "3", prefix: "Denge" };
  for (const p of preview) allocBody[p.uid] = String(p.team);
  expect((await orgCtx.post("/api/allocate", { headers, data: allocBody })).status()).toBe(200);

  // Verify each team has 2 Programcı and 1 Tasarımcı
  const { rows: teamStats } = await db.query(
    "select t.id, count(*) filter(where a.info->>'category'='Programcı')::int progs, count(*) filter(where a.info->>'category'='Tasarımcı')::int des from teams t join applications a on a.team=t.id where t.e=$1 group by t.id",
    [eidBal],
  );
  expect(teamStats).toHaveLength(2);
  for (const row of teamStats) {
    expect(row.progs).toBe(2);
    expect(row.des).toBe(1);
  }

  // Reallocate with reason + history recorded
  expect(
    (await orgCtx.post("/api/reallocate", { headers, data: { e: eidBal, size: "3", reason: "Yeni kura" } })).status(),
  ).toBe(200);
  const { rows: hist } = await db.query(
    "select body from entries where e=$1 and kind='team_history' order by created desc",
    [eidBal],
  );
  expect(hist.length).toBeGreaterThanOrEqual(2);
  expect(hist[0].body.action).toBe("reallocate");

  await orgCtx.dispose();
});

test("G3-03 ACC-12 Takımdan ayrılma (withdraw), yetkilerin anında kalkması ve takım logosu", async () => {
  const orgUid = (await db.query("select id from users where email='org@example.test'")).rows[0].id;
  const pass = randomUUID() + "Cc3!";
  const eMember = `g3-mem-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  const eMate = `g3-mate-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  const uMember = await makeUser(eMember, "Ayrılacak Üye", pass);
  const uMate = await makeUser(eMate, "Kalan Üye", pass);

  const eid = await createIsolatedEvent(orgUid, "Withdraw", 10);
  const tid = (await db.query("insert into teams(e,name) values($1,'Ayrılma Takımı') returning id", [eid])).rows[0].id;
  for (const u of [uMember, uMate]) {
    await db.query(
      "insert into applications(e,uid,info,verified,verification_status,verification_method,state,team) values($1,$2,$3,true,'Doğrulandı','synthetic_seed','Katılıyor',$4)",
      [eid, u, { category: "Programcı" }, tid],
    );
  }

  const memCtx = await loginAs(eMember, pass);
  // Upload team logo and update team while active member
  const logoUp = await memCtx.post("/api/upload?e=" + eid, {
    headers: { ...headers, "content-type": "image/png" },
    data: fs.readFileSync("public/scene0.png"),
  });
  expect(logoUp.status()).toBe(200);
  const { id: logoId } = await logoUp.json();
  expect(
    (
      await memCtx.post("/api/team", {
        headers,
        data: { e: eid, name: "Logo Takımı", text: "Profil", file: logoId },
      })
    ).status(),
  ).toBe(200);

  // Create a task before leaving
  expect((await memCtx.post("/api/task", { headers, data: { e: eid, text: "Görev 1" } })).status()).toBe(200);
  const taskId = (await db.query("select id from entries where e=$1 and kind='task' limit 1", [eid])).rows[0].id;

  // Now withdraw!
  expect(
    (await memCtx.post("/api/withdraw", { headers, data: { e: eid, reason: "Sağlık mazereti" } })).status(),
  ).toBe(200);

  const { rows: afterApp } = await db.query(
    "select state, team, reason from applications where e=$1 and uid=$2",
    [eid, uMember],
  );
  expect(afterApp[0].state).toBe("Ayrıldı");
  expect(afterApp[0].team).toBeNull();
  expect(afterApp[0].reason).toBe("Sağlık mazereti");

  // Departed member MUST be denied all team actions (403)
  expect((await memCtx.post("/api/task", { headers, data: { e: eid, text: "Yetkisiz görev" } })).status()).toBe(403);
  expect((await memCtx.post("/api/progress", { headers, data: { e: eid, id: taskId, state: "Bitti" } })).status()).toBe(403);
  expect((await memCtx.post("/api/team", { headers, data: { e: eid, name: "Hack", text: "Hack" } })).status()).toBe(403);

  await memCtx.dispose();
});

test("G3-04 Yaratıcı girdiler: 2 kavram + 2 renk + 1 cümle, güncelleme, takım öncesi gizlilik ve takım sonrası yalnız kendi takımı", async () => {
  const orgUid = (await db.query("select id from users where email='org@example.test'")).rows[0].id;
  const pass = randomUUID() + "Dd4!";
  const e1 = `g3-c1-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  const e2 = `g3-c2-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  const e3 = `g3-c3-${randomUUID().slice(0, 8)}@ogr.balikesir.edu.test`;
  const u1 = await makeUser(e1, "Yaratıcı 1", pass);
  const u2 = await makeUser(e2, "Yaratıcı 2", pass);
  const u3 = await makeUser(e3, "Yaratıcı 3", pass);

  const eid = await createIsolatedEvent(orgUid, "Creative", 10, {
    creativeDeadline: new Date(Date.now() + 3600000).toISOString(),
  });
  for (const u of [u1, u2, u3]) {
    await db.query(
      "insert into applications(e,uid,info,verified,verification_status,verification_method,state,team) values($1,$2,$3,true,'Doğrulandı','synthetic_seed','Katılıyor',null)",
      [eid, u, { category: "Programcı" }],
    );
  }

  const c1 = await loginAs(e1, pass);
  const c2 = await loginAs(e2, pass);
  const c3 = await loginAs(e3, pass);
  const orgCtx = await loginAs("org@example.test", process.env.DEMO_PASSWORD!);

  // Invalid color rejected (400)
  expect(
    (
      await c1.post("/api/creative", {
        headers,
        data: { e: eid, q0: "Yıldız", q1: "Ayna", q2: "mavi", q3: "#bdff52", q4: "Cümle" },
      })
    ).status(),
  ).toBe(400);

  // Valid creative submission
  expect(
    (
      await c1.post("/api/creative", {
        headers,
        data: { e: eid, q0: "Yıldız", q1: "Ayna", q2: "#112233", q3: "#aabbcc", q4: "Gizli fikir ilk" },
      })
    ).status(),
  ).toBe(200);

  // Update creative submission before deadline (upsert -> still 1 row!)
  expect(
    (
      await c1.post("/api/creative", {
        headers,
        data: { e: eid, q0: "Yıldız", q1: "Kule", q2: "#112233", q3: "#445566", q4: "Gizli fikir guncel" },
      })
    ).status(),
  ).toBe(200);
  const { rows: cRows } = await db.query(
    "select count(*)::int n from entries where e=$1 and uid=$2 and kind='creative'",
    [eid, u1],
  );
  expect(cRows[0].n).toBe(1);

  // Organizer missingCreative shows u2 and u3, NOT u1
  const orgSt = await (await orgCtx.get("/api/state?e=" + eid)).json();
  const missingIds = orgSt.missingCreative.map((x: { uid: string }) => x.uid);
  expect(missingIds).toContain(u2);
  expect(missingIds).toContain(u3);
  expect(missingIds).not.toContain(u1);

  // BEFORE team assignment: u2 CANNOT see u1's creative input
  expect(JSON.stringify((await (await c2.get("/api/state?e=" + eid)).json()).entries)).not.toContain("Gizli fikir guncel");

  // Assign u1 & u2 to Team A, u3 to Team B
  const tA = (await db.query("insert into teams(e,name) values($1,'Takım A') returning id", [eid])).rows[0].id;
  const tB = (await db.query("insert into teams(e,name) values($1,'Takım B') returning id", [eid])).rows[0].id;
  await db.query("update applications set team=$1 where e=$2 and uid in ($3,$4)", [tA, eid, u1, u2]);
  await db.query("update applications set team=$1 where e=$2 and uid=$3", [tB, eid, u3]);

  // AFTER team assignment: teammate u2 SEES u1's creative input, foreign team u3 DOES NOT!
  expect(JSON.stringify((await (await c2.get("/api/state?e=" + eid)).json()).entries)).toContain("Gizli fikir guncel");
  expect(JSON.stringify((await (await c3.get("/api/state?e=" + eid)).json()).entries)).not.toContain("Gizli fikir guncel");

  // After deadline passes -> creative submission rejected with 409
  await db.query(
    "update events set config=jsonb_set(config,'{creativeDeadline}',to_jsonb($2::text)) where id=$1",
    [eid, new Date(Date.now() - 60000).toISOString()],
  );
  expect(
    (
      await c2.post("/api/creative", {
        headers,
        data: { e: eid, q0: "Geç", q1: "Kayıt", q2: "#112233", q3: "#445566", q4: "Süre doldu" },
      })
    ).status(),
  ).toBe(409);

  await c1.dispose();
  await c2.dispose();
  await c3.dispose();
  await orgCtx.dispose();
});
