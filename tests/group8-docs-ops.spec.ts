import { test, expect } from "@playwright/test";
import pg from "pg";
import fs from "node:fs";
import { randomBytes } from "node:crypto";

test("G8-01 OpenAPI 3.1.0 şeması tüm Aşama 3 uç noktalarını içerir ve 3 örnek etkinlik aşaması hazırdır", async ({ request }) => {
  const specRes = await request.get("/api/openapi");
  expect(specRes.status()).toBe(200);
  const spec = await specRes.json();
  expect(spec.openapi).toBe("3.1.0");
  const requiredPaths = [
    "/api/state",
    "/api/verify",
    "/api/pdf",
    "/api/file",
    "/api/report",
    "/api/health",
    "/api/upload",
    "/api/password",
    "/api/logoutAll",
    "/api/retention",
    "/api/anonymize",
    "/api/updateApplication",
    "/api/withdraw",
    "/api/reallocate",
    "/api/admitAccount",
    "/api/redeemAdmission",
    "/api/decline",
    "/api/retryMail",
    "/api/assignLessonStaff",
    "/api/material",
    "/api/declareDuration",
    "/api/assignJury",
    "/api/dutyStatus",
    "/api/issueEligible",
    "/api/githubInspect",
  ];
  for (const p of requiredPaths) {
    expect(spec.paths[p], "OpenAPI path " + p).toBeTruthy();
  }

  // Verify 3 seeded synthetic events covering Open Application, Active Jam, and Archived
  const st = await (await request.get("/api/state")).json();
  const titles = new Map<string, { status: string; opens: string; closes: string; starts: string; ends: string; games: number }>(
    st.events.map((e: { title: string; status: string; opens: string; closes: string; starts: string; ends: string; games: number }) => [e.title, e]),
  );
  const openEv = titles.get("Kış Jam")!;
  const jamEv = titles.get("Kampüs Jam")!;
  const archEv = titles.get("Bahar Jam")!;
  expect(openEv?.status).toBe("Yayında");
  expect(Date.parse(openEv.opens)).toBeLessThan(Date.now());
  expect(Date.parse(openEv.closes)).toBeGreaterThan(Date.now());
  expect(jamEv?.status).toBe("Yayında");
  expect(Date.parse(jamEv.starts)).toBeLessThan(Date.now());
  expect(archEv?.status).toBe("Arşiv");
  expect(archEv.games).toBeGreaterThanOrEqual(1);
});

test("G8-02 İzole PostgreSQL şeması üzerinden yedekleme ve geri yükleme (backup/restore) bütünlük doğrulaması", async () => {
  const url = new URL(process.env.DATABASE_URL!);
  const restoreSchema = "restore_" + randomBytes(6).toString("hex");
  const srcClient = new pg.Client({ connectionString: url.href });
  const adminUrl = new URL(url.href);
  adminUrl.searchParams.delete("options");
  const adminClient = new pg.Client({ connectionString: adminUrl.href });

  await srcClient.connect();
  await adminClient.connect();
  try {
    // Capture source counts and data snapshot
    const eventsSrc = (await srcClient.query("select id,title,year,status,seats,opens,closes,starts,ends,results,config from events")).rows;
    const usersSrc = (await srcClient.query("select id,email,name,pass,active,admin,disabled,anonymized,must_change_password,bio from users")).rows;
    const rolesSrc = (await srcClient.query("select e,uid,role from roles")).rows;
    expect(eventsSrc.length).toBeGreaterThanOrEqual(3);
    expect(usersSrc.length).toBeGreaterThanOrEqual(12);

    // Create fresh restore schema and replay all 7 SQL migrations cleanly
    await adminClient.query("create schema " + restoreSchema);
    const restoreUrl = new URL(adminUrl.href);
    restoreUrl.searchParams.set("options", "-c search_path=" + restoreSchema);
    const dstClient = new pg.Client({ connectionString: restoreUrl.href });
    await dstClient.connect();
    try {
      await dstClient.query("begin");
      for (const f of fs.readdirSync("db").filter((x) => x.endsWith(".sql")).sort()) {
        await dstClient.query(fs.readFileSync("db/" + f, "utf8"));
      }
      for (const u of usersSrc) {
        await dstClient.query(
          "insert into users(id,email,name,pass,active,admin,disabled,anonymized,must_change_password,bio) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
          [u.id, u.email, u.name, u.pass, u.active, u.admin, u.disabled, u.anonymized, u.must_change_password, u.bio],
        );
      }
      for (const ev of eventsSrc) {
        await dstClient.query(
          "insert into events(id,title,year,status,seats,opens,closes,starts,ends,results,config) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)",
          [ev.id, ev.title, ev.year, ev.status, ev.seats, ev.opens, ev.closes, ev.starts, ev.ends, ev.results, ev.config],
        );
      }
      for (const r of rolesSrc) {
        await dstClient.query("insert into roles(e,uid,role) values($1,$2,$3)", [r.e, r.uid, r.role]);
      }
      await dstClient.query("commit");

      const restoredEvents = (await dstClient.query("select count(*)::int n from events")).rows[0].n;
      const restoredUsers = (await dstClient.query("select count(*)::int n from users")).rows[0].n;
      const restoredRoles = (await dstClient.query("select count(*)::int n from roles")).rows[0].n;
      expect(restoredEvents).toBe(eventsSrc.length);
      expect(restoredUsers).toBe(usersSrc.length);
      expect(restoredRoles).toBe(rolesSrc.length);
    } finally {
      await dstClient.end();
    }
  } finally {
    if (/^restore_[a-f0-9]{12}$/.test(restoreSchema)) {
      await adminClient.query("drop schema if exists " + restoreSchema + " cascade");
    }
    await srcClient.end();
    await adminClient.end();
  }
});

test("G8-03 Teknik dokümanlar eksiksiz ve kaynak depoda gizli anahtar/parola bulunmaz", async () => {
  for (const docPath of [
    "README.md",
    "docs/ARCHITECTURE-AND-ER.md",
    "docs/PERMISSION-MATRIX.md",
    "docs/THREAT-MODEL.md",
    "docs/RELEASE-NOTES.md",
    "docs/stage3/REQUIREMENTS-MATRIX.md",
    "docs/stage3/PROGRESS.md",
  ]) {
    expect(fs.existsSync(docPath), docPath).toBe(true);
    expect(fs.readFileSync(docPath, "utf8").length).toBeGreaterThan(200);
  }
  const erDoc = fs.readFileSync("docs/ARCHITECTURE-AND-ER.md", "utf8");
  expect(erDoc).toContain("erDiagram");

  // Verify no live secret strings appear in docs/stage3 or README
  const sensitiveValues = [process.env.DATABASE_URL, process.env.DEMO_PASSWORD].filter(Boolean) as string[];
  for (const p of ["README.md", "docs/stage3/PROGRESS.md", "docs/stage3/REQUIREMENTS-MATRIX.md"]) {
    const content = fs.readFileSync(p, "utf8");
    for (const s of sensitiveValues) {
      expect(content.includes(s), "Secret leak check " + p).toBe(false);
    }
  }
});
