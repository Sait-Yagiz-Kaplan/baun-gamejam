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

test.beforeAll(async () => {
  await db.connect();
});

test.afterAll(async () => {
  await db.end();
});

test("G5-01 ACC-20 Dinamik etkinlik teması (logo/kapak/font/düzen/SSS/kurallar), aynı yılda birden çok etkinlik ve tarihsel snapshot koruması", async () => {
  const orgCtx = await loginAs("org@example.test", process.env.DEMO_PASSWORD!);
  const anon = await request.newContext({ baseURL });
  const baseSt = await (await orgCtx.get("/api/state")).json();
  const baseEv = baseSt.ev;

  // Create first 2028 event
  const now = Date.now(), day = 86400000;
  const title1 = `G5-2028-A-${randomUUID().slice(0, 6)}`;
  const title2 = `G5-2028-B-${randomUUID().slice(0, 6)}`;
  const createPayload = (title: string) => ({
    e: baseEv.id,
    title,
    year: "2028",
    status: "Yayında",
    seats: "30",
    place: "BAÜN Kampüs",
    contact: "iletisim@balikesir.edu.test",
    description: "Dinamik tema testi",
    rules: "48 saat kuralı",
    faq: "Kimler katılabilir? | BAÜN öğrencileri",
    theme: "Kuzey Işıkları",
    color: "#ff5500",
    secondaryColor: "#2244ff",
    fontFamily: "Space Grotesk",
    layout: "showcase",
    opens: new Date(now - 5 * day).toISOString(),
    closes: new Date(now - 2 * day).toISOString(),
    starts: new Date(now - 1 * day).toISOString(),
    ends: new Date(now + 1 * day).toISOString(),
    results: new Date(now + 2 * day).toISOString(),
    questions: "Motivasyon",
    criteria: "Deneyim:50,Portfolyo:50",
    creative: "Kavram 1|concept,Kavram 2|concept,Renk 1|color,Renk 2|color,Cümle|sentence",
    rubric: "Oynanış:60,Sanat:40",
    threshold: "70",
    certificate: "Katılım Belgesi",
  });

  expect((await orgCtx.post("/api/create", { headers, data: createPayload(title1) })).status()).toBe(200);
  expect((await orgCtx.post("/api/create", { headers, data: createPayload(title2) })).status()).toBe(200);

  const stAfter = await (await orgCtx.get("/api/state")).json();
  const ev1 = stAfter.events.find((x: { title: string }) => x.title === title1);
  const ev2 = stAfter.events.find((x: { title: string }) => x.title === title2);
  expect(ev1.year).toBe(2028);
  expect(ev2.year).toBe(2028);

  // Upload custom cover & logo image to ev1, then edit + archive ev1
  const up = await orgCtx.post("/api/upload?e=" + ev1.id, {
    headers: { ...headers, "content-type": "image/png" },
    data: fs.readFileSync("public/scene0.png"),
  });
  expect(up.status()).toBe(200);
  const { id: coverId } = await up.json();
  expect(
    (
      await orgCtx.post("/api/edit", {
        headers,
        data: { ...createPayload(title1), e: ev1.id, coverFile: coverId, logoFile: coverId, status: "Arşiv" },
      })
    ).status(),
  ).toBe(200);

  // Anonymous visitor can fetch archived event's custom cover image!
  expect((await anon.get("/api/file?id=" + coverId)).status()).toBe(200);

  // Copy archived ev1 to ev3 and mutate ev3's theme completely -> ev1 snapshot and config MUST stay frozen!
  const title3 = `G5-Copy-${randomUUID().slice(0, 6)}`;
  expect((await orgCtx.post("/api/copy", { headers, data: { e: ev1.id, title: title3 } })).status()).toBe(200);
  const ev3 = (await (await orgCtx.get("/api/state")).json()).events.find((x: { title: string }) => x.title === title3);
  expect(
    (
      await orgCtx.post("/api/edit", {
        headers,
        data: {
          ...createPayload(title3),
          e: ev3.id,
          color: "#00ff88",
          fontFamily: "Mono",
          layout: "compact",
          theme: "Değiştirilmiş Tema",
          coverFile: "",
        },
      })
    ).status(),
  ).toBe(200);

  const ev1Check = (await (await orgCtx.get("/api/state?e=" + ev1.id)).json());
  expect(ev1Check.ev.config.color).toBe("#ff5500");
  expect(ev1Check.ev.config.fontFamily).toBe("Space Grotesk");
  expect(ev1Check.ev.config.coverFile).toBe(coverId);
  expect(ev1Check.ev.config.theme).toBe("Kuzey Işıkları");
  expect(ev1Check.themeSnapshots.length).toBeGreaterThanOrEqual(2);

  await anon.dispose();
  await orgCtx.dispose();
});

test("G5-02 ACC-11 Yarışma teması erken okunamaz (tüm yetkisiz roller) ve eşzamanlı oyun teslimi sürüm güvenliği (ACC-13)", async () => {
  const orgUid = (await db.query("select id from users where email='org@example.test'")).rows[0].id;
  const orgCtx = await loginAs("org@example.test", process.env.DEMO_PASSWORD!);
  const anon = await request.newContext({ baseURL });
  const pass = randomUUID() + "Jam1!";
  const p1Email = `g5-p1-${randomUUID().slice(0, 6)}@ogr.balikesir.edu.test`;
  const p2Email = `g5-p2-${randomUUID().slice(0, 6)}@ogr.balikesir.edu.test`;
  const jEmail = `g5-j-${randomUUID().slice(0, 6)}@example.test`;
  const tEmail = `g5-t-${randomUUID().slice(0, 6)}@example.test`;
  const p1 = await makeUser(p1Email, "Takım Üyesi 1", pass);
  const p2 = await makeUser(p2Email, "Takım Üyesi 2", pass);
  const jUid = await makeUser(jEmail, "Jüri Üyesi", pass);
  const tUid = await makeUser(tEmail, "Eğitmen Üyesi", pass);

  const now = Date.now(), hr = 3600000;
  const eid = (
    await db.query(
      "insert into events(title,year,status,seats,opens,closes,starts,ends,results,config) values($1,2027,'Yayında',20,$2,$3,$4,$5,$6,$7) returning id",
      [
        `G5-Jam-${randomUUID().slice(0, 6)}`,
        new Date(now - 72 * hr),
        new Date(now - 24 * hr),
        new Date(now + 24 * hr), // starts in FUTURE
        new Date(now + 72 * hr),
        new Date(now + 96 * hr),
        {
          place: "BAÜN",
          theme: "ÇOK GİZLİ TEMA 2027",
          color: "#68e3ff",
          description: "Jam",
          questions: "Soru",
          criteria: "Puan:100",
          rubric: "Oynanış:60,Sanat:40",
          creative: "Kavram 1|concept,Kavram 2|concept,Renk 1|color,Renk 2|color,Cümle|sentence",
          threshold: 70,
          certificate: "Katılım Belgesi",
        },
      ],
    )
  ).rows[0].id as string;
  await db.query("insert into roles values($1,$2,'Organizatör'),($1,$3,'Jüri'),($1,$4,'Eğitmen')", [eid, orgUid, jUid, tUid]);
  const tid = (await db.query("insert into teams(e,name) values($1,'G5 Takımı') returning id", [eid])).rows[0].id;
  for (const u of [p1, p2]) {
    await db.query("insert into applications(e,uid,info,verified,verification_status,verification_method,state,team) values($1,$2,$3,true,'Doğrulandı','synthetic_seed','Katılıyor',$4)", [eid, u, { category: "Programcı" }, tid]);
  }

  const p1Ctx = await loginAs(p1Email, pass);
  const p2Ctx = await loginAs(p2Email, pass);
  const jCtx = await loginAs(jEmail, pass);
  const tCtx = await loginAs(tEmail, pass);

  // ACC-11: Before starts -> anon, participant, judge, instructor ALL must NOT see theme; organizer DOES see theme!
  for (const c of [anon, p1Ctx, jCtx, tCtx]) {
    const s = await (await c.get("/api/state?e=" + eid)).json();
    expect(s.ev.config.theme).toBeUndefined();
  }
  const orgPre = await (await orgCtx.get("/api/state?e=" + eid)).json();
  expect(orgPre.ev.config.theme).toBe("ÇOK GİZLİ TEMA 2027");

  // Advance starts into the past -> theme is now revealed AND concurrent game submissions serialize cleanly into v1 & v2!
  await db.query("update events set starts=now()-interval '2 hours' where id=$1", [eid]);
  expect((await (await anon.get("/api/state?e=" + eid)).json()).ev.config.theme).toBe("ÇOK GİZLİ TEMA 2027");

  const subBody = (suffix: string) => ({
    e: eid,
    title: "Oyun " + suffix,
    text: "Açıklama",
    genre: "Bulmaca",
    engine: "Godot",
    tech: "GDScript",
    repo: "https://example.test/repo-" + suffix,
    instructions: "WASD ile hareket",
  });
  const subStatuses = (
    await Promise.all([
      p1Ctx.post("/api/submit", { headers, data: subBody("A") }).then((r) => r.status()),
      p2Ctx.post("/api/submit", { headers, data: subBody("B") }).then((r) => r.status()),
    ])
  ).sort();
  expect(subStatuses).toEqual([200, 200]);

  const { rows: versions } = await db.query(
    "select version, info from games where e=$1 and team=$2 order by version",
    [eid, tid],
  );
  expect(versions.map((v) => v.version)).toEqual([1, 2]);
  expect(versions[0].info.genre).toBe("Bulmaca");
  expect(versions[0].info.instructions).toBe("WASD ile hareket");
  expect(versions[0].info.memberRoles).toContain("Takım Üyesi 1");

  // ACC-13: After deadline passes -> submission rejected with 409!
  await db.query("update events set ends=now()-interval '1 minute' where id=$1", [eid]);
  expect((await p1Ctx.post("/api/submit", { headers, data: subBody("Late") })).status()).toBe(409);

  // Team progress visible to organizer
  const orgPost = await (await orgCtx.get("/api/state?e=" + eid)).json();
  expect(orgPost.teamProgress[0].versions).toBe(2);

  await anon.dispose();
  await orgCtx.dispose();
  await p1Ctx.dispose();
  await p2Ctx.dispose();
  await jCtx.dispose();
  await tCtx.dispose();
});

test("G5-03 ACC-14/15/24 Per-game jüri ataması, hatalı ağırlık reddi, kendi takımına oy engeli, sponsor/envanter/görev durumu ve rapor PDF", async () => {
  const orgUid = (await db.query("select id from users where email='org@example.test'")).rows[0].id;
  const orgCtx = await loginAs("org@example.test", process.env.DEMO_PASSWORD!);
  const pass = randomUUID() + "Jury1!";
  const j1Email = `g5-j1-${randomUUID().slice(0, 6)}@example.test`;
  const j2Email = `g5-j2-${randomUUID().slice(0, 6)}@example.test`;
  const memEmail = `g5-m-${randomUUID().slice(0, 6)}@ogr.balikesir.edu.test`;
  const voterEmail = `g5-v-${randomUUID().slice(0, 6)}@example.test`;
  const j1 = await makeUser(j1Email, "Jüri 1", pass);
  const j2 = await makeUser(j2Email, "Jüri 2", pass);
  const mem = await makeUser(memEmail, "Üye 1", pass);
  const voter = await makeUser(voterEmail, "Oylayıcı 1", pass);

  const now = Date.now(), hr = 3600000;
  const eid = (
    await db.query(
      "insert into events(title,year,status,seats,opens,closes,starts,ends,results,config) values($1,2027,'Yayında',20,$2,$3,$4,$5,$6,$7) returning id",
      [
        `G5-Jury-${randomUUID().slice(0, 6)}`,
        new Date(now - 96 * hr),
        new Date(now - 72 * hr),
        new Date(now - 48 * hr),
        new Date(now - 1 * hr),
        new Date(now + 24 * hr),
        {
          place: "BAÜN",
          theme: "Jüri Teması",
          color: "#bdff52",
          description: "Jüri",
          questions: "Soru",
          criteria: "Puan:100",
          rubric: "Oynanış:60,Sanat:40",
          creative: "Kavram 1|concept,Kavram 2|concept,Renk 1|color,Renk 2|color,Cümle|sentence",
          threshold: 70,
          certificate: "Katılım Belgesi",
        },
      ],
    )
  ).rows[0].id as string;
  await db.query("insert into roles values($1,$2,'Organizatör'),($1,$3,'Jüri'),($1,$4,'Jüri')", [eid, orgUid, j1, j2]);
  const tid = (await db.query("insert into teams(e,name) values($1,'Oyun Takımı') returning id", [eid])).rows[0].id;
  await db.query("insert into applications(e,uid,info,verified,verification_status,verification_method,state,team) values($1,$2,$3,true,'Doğrulandı','synthetic_seed','Katılıyor',$4)", [eid, mem, { category: "Programcı", faculty: "Mühendislik Fakültesi", grade: "2" }, tid]);
  const gid = (await db.query("insert into games(e,team,uid,version,info,final,public) values($1,$2,$3,1,$4,true,true) returning id", [eid, tid, mem, { title: "Jüri Oyunu" }])).rows[0].id;

  // Assign ONLY j1 to this game -> j2 gets 403, j1 succeeds!
  expect((await orgCtx.post("/api/assignJury", { headers, data: { e: eid, id: gid, uid: j1 } })).status()).toBe(200);
  const j1Ctx = await loginAs(j1Email, pass);
  const j2Ctx = await loginAs(j2Email, pass);
  expect((await j2Ctx.post("/api/judge", { headers, data: { e: eid, id: gid, marks: "80,80", approved: "Onay", feedback: "Yetkisiz" } })).status()).toBe(403);
  expect((await j1Ctx.post("/api/judge", { headers, data: { e: eid, id: gid, marks: "90,80", approved: "Onay", feedback: "Harika" } })).status()).toBe(200);

  // ACC-15: Invalid rubric rejected with 400 on edit
  const evRow = (await (await orgCtx.get("/api/state?e=" + eid)).json()).ev;
  expect(
    (
      await orgCtx.post("/api/edit", {
        headers,
        data: {
          ...evRow.config,
          e: eid,
          title: evRow.title,
          status: evRow.status,
          seats: String(evRow.seats),
          opens: evRow.opens,
          closes: evRow.closes,
          starts: evRow.starts,
          ends: evRow.ends,
          results: evRow.results,
          rubric: "Oynanış:0,Sanat:100",
        },
      })
    ).status(),
  ).toBe(400);

  // Self-team vote blocked (403); non-team concurrent votes [200, 409] (ACC-24)
  const memCtx = await loginAs(memEmail, pass);
  const voterCtx = await loginAs(voterEmail, pass);
  expect((await memCtx.post("/api/vote", { headers, data: { e: eid, id: gid } })).status()).toBe(403);
  const voteStatuses = (
    await Promise.all([
      voterCtx.post("/api/vote", { headers, data: { e: eid, id: gid } }).then((r) => r.status()),
      voterCtx.post("/api/vote", { headers, data: { e: eid, id: gid } }).then((r) => r.status()),
    ])
  ).sort();
  expect(voteStatuses).toEqual([200, 409]);

  // Sponsor with URL, equipment with inventoryCode/quantity/workspace, duty with status update, analytics & PDF report
  expect((await orgCtx.post("/api/sponsor", { headers, data: { e: eid, text: "BAÜN Teknokent", category: "Nakdi", amount: "5000", url: "https://example.test/sponsor" } })).status()).toBe(200);
  expect((await orgCtx.post("/api/equipment", { headers, data: { e: eid, text: "Monitör", quantity: "4", inventoryCode: "INV-042", workspace: "Masa 3", team: tid } })).status()).toBe(200);
  expect((await orgCtx.post("/api/duty", { headers, data: { e: eid, text: "Sahne ses testi", status: "Yapılacak" } })).status()).toBe(200);
  const dutyId = (await db.query("select id from entries where e=$1 and kind='duty' limit 1", [eid])).rows[0].id;
  expect((await orgCtx.post("/api/dutyStatus", { headers, data: { e: eid, id: dutyId, status: "Tamamlandı" } })).status()).toBe(200);

  const stFinal = await (await orgCtx.get("/api/state?e=" + eid)).json();
  expect(stFinal.analytics.byCategory["Programcı"]).toBe(1);
  expect(stFinal.analytics.byFaculty["Mühendislik Fakültesi"]).toBe(1);
  expect(stFinal.juryProgress.find((x: { uid: string }) => x.uid === j1).approved).toBe(1);

  const pdfRes = await orgCtx.get("/api/report");
  expect(pdfRes.status()).toBe(200);
  expect((await pdfRes.body()).subarray(0, 4).toString()).toBe("%PDF");

  await orgCtx.dispose();
  await j1Ctx.dispose();
  await j2Ctx.dispose();
  await memCtx.dispose();
  await voterCtx.dispose();
});
