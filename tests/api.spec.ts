import { test, expect, request, APIRequestContext } from "@playwright/test";
import { schedule } from "../scripts/tasks.mjs";
import pg from "pg";
import { randomUUID } from "node:crypto";
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
const baseURL = process.env.APP_ORIGIN!,
  headers = { origin: baseURL, "x-jam": "1" };
const contexts: Record<string, APIRequestContext> = {};
async function post(who: string, op: string, data: Record<string, string>) {
  const r = await contexts[who].post("/api/" + op, { data, headers });
  return r.status();
}
async function state(who: string, e = "") {
  return (await contexts[who].get("/api/state" + (e ? "?e=" + e : ""))).json();
}
let e: string,
  j: string,
  h: string,
  l: string,
  uid: string,
  teacher: string,
  g: string,
  ada: string,
  app: string;
const samplePdf = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n",
);
test.beforeAll(async () => {
  await db.connect();
  for (const who of [
    "org",
    "efe",
    "juri",
    "aday",
    "ada",
    "cem",
    "egitmen",
    "ogrenci",
    "anon",
  ]) {
    contexts[who] = await request.newContext({ baseURL });
    if (who !== "anon")
      expect(
        await post(who, "login", {
          email:
            who === "ogrenci"
              ? "ogrenci@ogr.balikesir.edu.test"
              : who + "@example.test",
          password: process.env.DEMO_PASSWORD!,
        }),
      ).toBe(200);
  }
  const s = await state("org");
  [e, j, h] = s.events.map((x: { id: string }) => x.id);
  const jam = await state("efe", j);
  uid = jam.u.id;
  ada = (await state("ada")).u.id;
  app = (await state("ogrenci")).u.id;
  l = jam.lessons[0].id;
  teacher = jam.lessons[0].teacher;
  g = jam.games[0].id;
});
test.afterAll(async () => {
  await db.end();
  for (const c of Object.values(contexts)) await c.dispose();
});
test("01 Etkinlikler, gizli tema ve arşiv", async () => {
  const s = await state("anon");
  expect(s.events).toHaveLength(3);
  expect(s.ev.config.theme).toBeUndefined();
  expect((await state("anon", h)).games[0].score).toBe("92.00");
});
test("02 Oturum HttpOnly ve CSRF", async () => {
  const [cookie] = (await contexts.efe.storageState()).cookies;
  expect(cookie.httpOnly).toBeTruthy();
  expect(cookie.sameSite).toBe("Lax");
  expect((await contexts.efe.post("/api/logout", { data: {} })).status()).toBe(
    403,
  );
});
test("03 Anonim ve yanlış role kapalı işlemler", async () => {
  for (const who of ["efe", "anon", "juri"])
    expect(await post(who, "verify", { e, uid })).toBe(403);
  expect((await state("efe")).apps).toHaveLength(0);
});
test("04 Başvuru yarışı ve mükerrer kayıt", async () => {
  const up = await contexts.ogrenci.post("/api/upload?e=" + e, {
    headers: { ...headers, "content-type": "application/pdf" },
    data: samplePdf,
  });
  expect(up.status()).toBe(200);
  const { id: file } = await up.json();
  const send = () =>
    post("ogrenci", "apply", {
      e,
      fullName: "Selin Kaya",
      school: "Balıkesir Üniversitesi",
      faculty: "Mühendislik Fakültesi",
      department: "Bilgisayar Mühendisliği",
      student: "202413709012",
      phone: "05551234567",
      grade: "2",
      gpa: "3.45",
      category: "Programcı",
      file,
      q0: "Oyun",
    });
  expect((await Promise.all([send(), send()])).sort()).toEqual([200, 409]);
});
test("05 Doğrulama ve bağımsız aday inceleme", async () => {
  expect(await post("org", "verify", { e, uid: app })).toBe(200);
  expect(await post("org", "review", { e, uid: app, marks: "50,100" })).toBe(
    200,
  );
  expect((await state("org")).apps[0].score).toBe("80.00");
});
test("06 Son kontenjan için iki eşzamanlı davet", async () => {
  await db.query("update events set seats=1 where id=$1", [e]);
  const invite = (uid: string) =>
    post("org", "decide", { e, uid, state: "Davet", reason: "Başarılı" });
  expect((await Promise.all([invite(uid), invite(ada)])).sort()).toEqual([
    200, 409,
  ]);
});
test("07 Süresi dolmuş davet", async () => {
  const { rows } = await db.query(
    "update applications set deadline=now()-interval '1 hour' where state='Davet' returning uid",
  );
  expect(await post(rows[0].uid === uid ? "efe" : "ada", "accept", { e })).toBe(
    409,
  );
});
test("08 Yedek daveti ve onay", async () => {
  expect(
    await post("org", "decide", {
      e,
      uid: app,
      state: "Yedek",
      reason: "Boş yer",
    }),
  ).toBe(200);
  await schedule(db);
  expect((await state("ogrenci")).me.state).toBe("Davet");
  expect(await post("ogrenci", "accept", { e })).toBe(200);
});
test("09 QR geçerliliği, mükerrer yoklama ve süre", async () => {
  const { link } = await (
    await contexts.egitmen.post("/api/qr", {
      headers,
      data: { e: j, lesson: l },
    })
  ).json();
  const data = { e: j, lesson: l, code: link.split(".").pop() };
  await db.query("delete from attendance where uid=$1 and lesson=$2", [uid, l]);
  expect(await post("efe", "scan", data)).toBe(200);
  expect(await post("efe", "scan", data)).toBe(409);
  await db.query("update lessons set until_at=now() where id=$1", [l]);
  expect(await post("efe", "scan", data)).toBe(403);
});
test("10 Manuel yoklama ve geçmiş", async () => {
  expect(
    await post("egitmen", "attend", { e: j, lesson: l, uid, state: "Geç" }),
  ).toBe(200);
  expect((await state("org", j)).audit[0].details.before.state).toBeTruthy();
});
test("11 Hakediş hesabı ve koruma", async () => {
  const data = { e: j, uid: teacher, lesson: l, rate: "300", minutes: "90" };
  expect(await post("org", "tariff", data)).toBe(200);
  expect(await post("org", "pay", { ...data, rate: "" })).toBe(200);
  expect(await post("org", "pay", data)).toBe(409);
  expect((await state("egitmen", j)).payments[0].amount).toBe("450.00");
  await expect(db.query("update payments set rate=0")).rejects.toMatchObject({
    code: "23514",
  });
  expect((await state("efe", j)).payments).toHaveLength(0);
});
test("12 Etkinlik sınırını aşan takım bağlantısı", async () => {
  const team = (await state("efe", j)).me.team;
  expect(await post("org", "move", { e, uid: app, team })).toBe(409);
});
test("13 Yaratıcı girdilerin gizliliği", async () => {
  expect(
    await post("efe", "creative", {
      e: j,
      q0: "Ev",
      q1: "Rüzgar",
      q2: "#68e3ff",
      q3: "#bdff52",
      q4: "Kanat sesleri ufku aydınlatır.",
    }),
  ).toBe(200);
  // Same team member (ada) sees creative input after team formation
  expect(JSON.stringify((await state("ada", j)).entries)).toContain("Kanat");
  // Different team member (cem) MUST NOT see efe's creative input
  expect(JSON.stringify((await state("cem", j)).entries)).not.toContain(
    "Kanat",
  );
});
test("14 Kanban sahipliği", async () => {
  const task = (await state("efe", j)).entries.find(
    (x: { kind: string }) => x.kind === "task",
  );
  const data = { e: j, id: task.id, state: "Bitti" };
  expect(await post("aday", "progress", data)).toBe(403);
  expect(await post("efe", "progress", data)).toBe(200);
});
test("15 Teslim sürümü ve son tarih", async () => {
  const data = {
    e: j,
    title: "Yeni",
    text: "Test",
    engine: "Test",
    tech: "2D",
    repo: "https://example.test",
  };
  expect(await post("efe", "submit", data)).toBe(200);
  expect(
    (await state("efe", j)).games.map((x: { version: number }) => x.version),
  ).toContain(2);
  await db.query("update events set ends=now() where id=$1", [j]);
  expect(await post("efe", "submit", data)).toBe(409);
});
test("16 Final sürüm ve yayın izni", async () => {
  expect(await post("efe", "final", { e: j, id: g })).toBe(403);
  for (const op of ["final", "publish"])
    expect(await post("org", op, { e: j, id: g })).toBe(200);
  expect((await state("anon", j)).games).toHaveLength(1);
});
test("17 Jüri taslağı, onay ve kilit", async () => {
  const data = { e: j, id: g, marks: "100,50,50", feedback: "Güzel" };
  for (const approved of ["Taslak", "Onay"])
    expect(await post("juri", "judge", { ...data, approved })).toBe(200);
  expect(await post("juri", "judge", data)).toBe(409);
  expect((await state("anon", j)).games[0].score).toBeNull();
  expect(
    (await state("org", j)).games.find((x: { id: string }) => x.id === g).score,
  ).toBe("75.00");
});
test("18 Eşzamanlı halk oylaması", async () => {
  const vote = () => post("aday", "vote", { e: j, id: g });
  expect((await Promise.all([vote(), vote()])).sort()).toEqual([200, 409]);
});
test("19 Planlı duyuru ve okunma", async () => {
  expect(
    await post("org", "announce", {
      e: j,
      text: "Toplantı",
      role: "Katılıyor",
    }),
  ).toBe(200);
  expect((await state("efe", j)).inbox[0].body).toContain("Toplantı");
  expect(await post("efe", "seen", {})).toBe(200);
  expect((await state("efe")).inbox[0].seen).toBe(true);
});
test("20 Sosyal görünürlük ve moderasyon", async () => {
  expect(await post("efe", "post", { e: j, text: "Gizli fotoğraf" })).toBe(200);
  const p = (await state("efe", j)).entries[0];
  expect(
    (await state("anon", j)).entries.map((x: { id: string }) => x.id),
  ).not.toContain(p.id);
  expect(await post("ada", "like", { e: j, id: p.id })).toBe(200);
  expect(await post("org", "hide", { e: j, id: p.id })).toBe(200);
  expect(JSON.stringify((await state("efe", j)).entries)).not.toContain(
    "Gizli fotoğraf",
  );
});
test("21 Sertifika, PDF ve iptal", async () => {
  expect(await post("org", "issue", { e: j, uid })).toBe(200);
  const { id } = (await state("efe", j)).certs[0];
  const pdf = () => contexts.anon.get("/api/pdf?id=" + id);
  expect((await (await pdf()).body()).subarray(0, 4).toString()).toBe("%PDF");
  expect(await post("org", "revoke", { e: j, id })).toBe(200);
  expect((await pdf()).status()).toBe(403);
});
test("22 Özel bütçe verisi", async () => {
  expect(
    await post("org", "expense", {
      e: j,
      text: "Ekipman bedeli",
      amount: "200",
    }),
  ).toBe(200);
  expect(JSON.stringify(await state("efe", j))).not.toContain("Ekipman bedeli");
});
test("23 Dosya türü ve özel dosya erişimi", async () => {
  const r = await contexts.efe.post("/api/upload?e=" + j, {
    headers: { ...headers, "content-type": "application/pdf" },
    data: Buffer.from("invalid"),
  });
  expect(r.status()).toBe(415);
  const clean = await contexts.efe.post("/api/upload?e=" + j, {
    headers: { ...headers, "content-type": "image/png" },
    data: (await import("node:fs")).readFileSync("public/scene0.png"),
  });
  expect(clean.status()).toBe(process.platform === "win32" ? 200 : 422);
  const { rows } = await db.query(
    "insert into files(e,uid,mime,data) values($1,$2,'application/pdf',$3) returning id",
    [j, uid, Buffer.from("PDF")],
  );
  const path = "/api/file?id=" + rows[0].id;
  expect((await contexts.ada.get(path)).status()).toBe(403);
  expect((await contexts.efe.get(path)).status()).toBe(200);
});
test("24 Kayıt, aktivasyon, tek kullanımlık sıfırlama", async () => {
  const email = randomUUID() + "@example.test",
    password = randomUUID();
  const key = async () =>
    (
      await db.query(
        "select body from messages join users on users.id=uid where email=$1 order by due desc",
        [email],
      )
    ).rows[0].body
      .split("=")
      .pop();
  expect(
    await post("anon", "register", { email, password, name: "Test" }),
  ).toBe(200);
  expect(await post("anon", "activate", { token: await key() })).toBe(200);
  expect(await post("anon", "forgot", { email })).toBe(200);
  const reset = { password: randomUUID(), token: await key() };
  expect(await post("anon", "reset", reset)).toBe(200);
  expect(await post("anon", "reset", reset)).toBe(400);
  expect(await post("anon", "login", { email, password: reset.password })).toBe(
    200,
  );
});
