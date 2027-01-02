import { test, expect, request } from "@playwright/test";
import pg from "pg";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { fetchGitHubSummary, parseGitHubTarget } from "../lib/github";
import { scanBufferFailClosed } from "../lib/files";
import { password as hashPassword } from "../packages/domain/index.mjs";

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
const baseURL = process.env.APP_ORIGIN!;
const headers = { origin: baseURL, "x-jam": "1" };

function makeSingleEntryZip(fileName: string, compressedSize: number, uncompressedSize: number) {
  const nameBuf = Buffer.from(fileName, "utf8");
  const local = Buffer.alloc(30 + nameBuf.length);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(nameBuf.length, 26);
  nameBuf.copy(local, 30);

  const cd = Buffer.alloc(46 + nameBuf.length);
  cd.writeUInt32LE(0x02014b50, 0);
  cd.writeUInt32LE(compressedSize, 20);
  cd.writeUInt32LE(uncompressedSize, 24);
  cd.writeUInt16LE(nameBuf.length, 28);
  nameBuf.copy(cd, 46);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(local.length, 16);
  return Buffer.concat([local, cd, eocd]);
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

test("G6-01 ACC-21 GitHub API yerel mock başarısı, SSRF reddi ve kesintide sistemin çalışmaya devam etmesi", async () => {
  expect(parseGitHubTarget("https://github.com/baun-student")).toEqual({
    kind: "user",
    owner: "baun-student",
  });
  expect(parseGitHubTarget("https://github.com/baun-team/jam-game")).toEqual({
    kind: "repo",
    owner: "baun-team",
    repo: "jam-game",
  });
  // SSRF / non-GitHub hosts rejected
  expect(parseGitHubTarget("http://127.0.0.1:55440/admin")).toBeNull();
  expect(parseGitHubTarget("https://evil.invalid/user/repo")).toBeNull();

  // Loopback mock GitHub API server: first 200 OK, then 503 outage!
  let outage = false;
  const mockServer = createServer((req, res) => {
    if (outage) {
      res.writeHead(503, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message: "Service Unavailable" }));
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    if (req.url?.startsWith("/repos/")) {
      res.end(
        JSON.stringify({
          full_name: "baun-team/jam-game",
          language: "GDScript",
          stargazers_count: 12,
          forks_count: 2,
          default_branch: "main",
          pushed_at: "2027-01-01T12:00:00Z",
        }),
      );
    } else {
      res.end(
        JSON.stringify({
          login: "baun-student",
          public_repos: 9,
          followers: 15,
          created_at: "2024-01-01T00:00:00Z",
        }),
      );
    }
  });
  await new Promise<void>((resolve) => mockServer.listen(0, "127.0.0.1", () => resolve()));
  const addr = mockServer.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  const apiBase = `http://127.0.0.1:${port}`;

  try {
    const okRepo = await fetchGitHubSummary("https://github.com/baun-team/jam-game", { apiBase });
    expect(okRepo.status).toBe("ok");
    expect(okRepo.degraded).toBe(false);
    expect(okRepo.data?.language).toBe("GDScript");

    const okUser = await fetchGitHubSummary("https://github.com/baun-student", { apiBase });
    expect(okUser.status).toBe("ok");
    expect(okUser.data?.publicRepos).toBe(9);

    // Simulate HTTP 503 outage -> graceful degradation!
    outage = true;
    const degraded503 = await fetchGitHubSummary("https://github.com/baun-team/jam-game", { apiBase });
    expect(degraded503.status).toBe("unavailable");
    expect(degraded503.degraded).toBe(true);
  } finally {
    await new Promise<void>((resolve) => mockServer.close(() => resolve()));
  }

  // Closed loopback port (connection refused) -> graceful degradation!
  const degradedConn = await fetchGitHubSummary("https://github.com/baun-team/jam-game", {
    apiBase: `http://127.0.0.1:${port}`,
    timeoutMs: 800,
  });
  expect(degradedConn.status).toBe("unavailable");
  expect(degradedConn.degraded).toBe(true);

  // API endpoint githubInspect works gracefully offline without breaking app
  const orgCtx = await loginAs("org@example.test", process.env.DEMO_PASSWORD!);
  const st = await (await orgCtx.get("/api/state")).json();
  const liveEv = st.events.find((x: { status: string }) => x.status === "Yayında").id;
  const insp = await orgCtx.post("/api/githubInspect", {
    headers,
    data: { e: liveEv, url: "https://github.com/baun-team/jam-game" },
  });
  expect(insp.status()).toBe(200);
  const inspJson = await insp.json();
  expect(inspJson.ok).toBe(true);
  expect(inspJson.github.degraded).toBe(true);
  await orgCtx.dispose();
});

test("G6-02 ACC-19/ACC-06 Zararlı/geçersiz dosya reddi (ZIP traversal, ZIP bombası, MIME spoofing, fail-closed tarama ve depolama kotası)", async () => {
  const orgCtx = await loginAs("org@example.test", process.env.DEMO_PASSWORD!);
  const efeCtx = await loginAs("efe@example.test", process.env.DEMO_PASSWORD!);
  const st = await (await orgCtx.get("/api/state")).json();
  const liveEv = st.events.find((x: { title: string }) => x.title === "Kampüs Jam").id;

  // 1. ZIP path traversal rejected with 415
  const traversalZip = makeSingleEntryZip("../evil.sh", 10, 10);
  expect(
    (
      await efeCtx.post("/api/upload?e=" + liveEv, {
        headers: { ...headers, "content-type": "application/zip" },
        data: traversalZip,
      })
    ).status(),
  ).toBe(415);

  // 2. ZIP bomb (declared 200 MB uncompressed) rejected with 422
  const bombZip = makeSingleEntryZip("game.bin", 100, 200 * 1024 * 1024);
  expect(
    (
      await efeCtx.post("/api/upload?e=" + liveEv, {
        headers: { ...headers, "content-type": "application/zip" },
        data: bombZip,
      })
    ).status(),
  ).toBe(422);

  // 3. Spoofed MIME (JS bytes sent as PDF) rejected with 415
  expect(
    (
      await efeCtx.post("/api/upload?e=" + liveEv, {
        headers: { ...headers, "content-type": "application/pdf" },
        data: Buffer.from("<script>alert(1)</script>"),
      })
    ).status(),
  ).toBe(415);

  // 4. Oversized HTML (>5 MB) rejected with 413
  const bigHtml = Buffer.concat([
    Buffer.from("<!doctype html><html><body>"),
    Buffer.alloc(5 * 1024 * 1024 + 10, 0x61),
  ]);
  expect(
    (
      await efeCtx.post("/api/upload?e=" + liveEv, {
        headers: { ...headers, "content-type": "text/html" },
        data: bigHtml,
      })
    ).status(),
  ).toBe(413);

  // 5. Fail-closed antivirus scanner check: unavailable scanner MUST reject (422)
  await expect(
    scanBufferFailClosed(Buffer.from("harmless-test-bytes"), "nonexistent-scanner-binary-xyz"),
  ).rejects.toMatchObject({ status: 422 });

  // 6. Storage quota check: seed 50MB synthetic size_bytes for a synthetic user -> next upload returns 413!
  const pass = randomUUID() + "Quota1!";
  const qEmail = `g6-quota-${randomUUID().slice(0, 6)}@ogr.balikesir.edu.test`;
  const qUid = await makeUser(qEmail, "Kota Kullanıcısı", pass);
  await db.query(
    "insert into files(e,uid,mime,data,size_bytes) values($1,$2,'application/pdf',$3,$4)",
    [liveEv, qUid, Buffer.from("%PDF-1.4\n%%EOF\n"), 50 * 1024 * 1024],
  );
  const qCtx = await loginAs(qEmail, pass);
  expect(
    (
      await qCtx.post("/api/upload?e=" + liveEv, {
        headers: { ...headers, "content-type": "application/pdf" },
        data: Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF\n"),
      })
    ).status(),
  ).toBe(413);

  await orgCtx.dispose();
  await efeCtx.dispose();
  await qCtx.dispose();
});

test("G6-03 ACC-07 Güvenlik başlıkları, 64KB gövde sınırı, SQLi/CSRF ve çoklu rol/kaynak IDOR matrisi", async () => {
  const anon = await request.newContext({ baseURL });
  const efeCtx = await loginAs("efe@example.test", process.env.DEMO_PASSWORD!);
  const juriCtx = await loginAs("juri@example.test", process.env.DEMO_PASSWORD!);

  // 1. Security headers on main HTML response
  const homeRes = await anon.get("/");
  expect(homeRes.status()).toBe(200);
  expect(homeRes.headers()["x-content-type-options"]).toBe("nosniff");
  expect(homeRes.headers()["x-frame-options"]).toBe("DENY");
  expect(homeRes.headers()["referrer-policy"]).toBe("no-referrer");
  expect(homeRes.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(homeRes.headers()["x-powered-by"]).toBeUndefined();

  // 2. >64KB JSON body rejected with 413
  const bigRes = await efeCtx.post("/api/profile", {
    headers,
    data: { name: "Efe", bio: "a".repeat(70000) },
  });
  expect(bigRes.status()).toBe(413);

  // 3. CSRF wrong origin rejected with 403
  const csrfRes = await efeCtx.post("/api/seen", {
    headers: { origin: "https://evil.invalid", "x-jam": "1" },
    data: {},
  });
  expect(csrfRes.status()).toBe(403);

  // 4. SQLi payload safely parameterized in search/query
  const sqliRes = await anon.get("/api/state?appSearch=" + encodeURIComponent("' OR '1'='1'; DROP TABLE users;--"));
  expect(sqliRes.status()).toBe(200);
  const { rows: stillThere } = await db.query("select count(*)::int n from users");
  expect(stillThere[0].n).toBeGreaterThan(5);

  // 5. Multi-endpoint IDOR / unauthorized role denial matrix
  const st = await (await efeCtx.get("/api/state")).json();
  const evId = st.events.find((x: { title: string }) => x.title === "Kampüs Jam").id;
  const dummyId = randomUUID();
  const forbiddenOps: Array<[string, Record<string, string>]> = [
    ["verify", { e: evId, uid: dummyId }],
    ["decide", { e: evId, uid: dummyId, state: "Davet", reason: "X" }],
    ["tariff", { e: evId, lesson: dummyId, uid: dummyId, rate: "500" }],
    ["pay", { e: evId, lesson: dummyId, uid: dummyId, minutes: "60" }],
    ["paid", { e: evId, id: dummyId }],
    ["issue", { e: evId, uid: dummyId }],
    ["revoke", { e: evId, id: dummyId }],
    ["announce", { e: evId, text: "Hack", role: "Tümü" }],
    ["hide", { e: evId, id: dummyId }],
    ["access", { uid: dummyId }],
    ["retention", {}],
    ["anonymize", { uid: dummyId }],
    ["githubInspect", { e: evId, url: "https://github.com/test/test" }],
  ];
  for (const [op, payload] of forbiddenOps) {
    expect((await efeCtx.post("/api/" + op, { headers, data: payload })).status(), "efe " + op).toBe(403);
    expect((await juriCtx.post("/api/" + op, { headers, data: payload })).status(), "juri " + op).toBe(403);
    expect((await anon.post("/api/" + op, { headers, data: payload })).status(), "anon " + op).toBe(403);
  }

  await anon.dispose();
  await efeCtx.dispose();
  await juriCtx.dispose();
});
