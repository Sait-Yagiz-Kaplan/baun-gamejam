import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import pg from "pg";
const env = process.env;
const url = new URL(env.DATABASE_URL);
if (!["localhost", "127.0.0.1"].includes(url.hostname))
  throw Error("Test için yerel PostgreSQL gerekli");
const db = new pg.Client({ connectionString: url.href });
await db.connect();
const schema = "test_" + randomBytes(8).toString("hex");
await db.query("create schema " + schema);

console.log("İzole şema", schema);
url.searchParams.set("options", "-c search_path=" + schema);
Object.assign(env, {
  DATABASE_URL: url.href,
  APP_ORIGIN: "http://127.0.0.1:3088",
  GAME_ORIGIN: "http://localhost:3079",
  DEMO: "1",
  DEMO_PASSWORD: randomBytes(20).toString("hex"),
  BUCKET: "",
  MAIL_LOCAL: "0",
});
for (const args of [
  ["scripts/db.mjs"],
  ["node_modules/@playwright/test/cli.js", "test"],
]) {
  const child = spawnSync(process.execPath, args, { stdio: "inherit", env });
  if (child.status !== 0) {
    process.exitCode = 1;
    break;
  }
}
if (/^test_[a-f0-9]{16}$/.test(schema))
  await db.query("drop schema " + schema + " cascade");
await db.end();
