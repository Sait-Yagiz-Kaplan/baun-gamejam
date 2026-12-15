import { spawn, execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { connect } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import { loadEnvFile } from "node:process";
loadEnvFile(".env");
const db = new URL(process.env.DATABASE_URL);
if (
  process.env.DEMO !== "1" ||
  db.hostname !== "127.0.0.1" ||
  process.env.APP_ORIGIN !== "http://127.0.0.1:3077"
)
  throw Error("Bu yardımcı yalnızca yerel demo içindir.");
const tools = join(homedir(), ".baun-tools");
const pg = join(
  tools,
  "node_modules",
  "@embedded-postgres",
  "windows-x64",
  "native",
  "bin",
  "pg_ctl.exe",
);
const listening = (port) =>
  new Promise((resolve) => {
    const socket = connect({ host: "127.0.0.1", port });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });
if (
  !(await listening(Number(db.port || 5432))) &&
  db.port === "55437" &&
  existsSync(pg)
) {
  execFileSync(
    pg,
    [
      "-D",
      join(tools, "db"),
      "-l",
      join(tools, "postgres.log"),
      "-o",
      "-p 55437 -h 127.0.0.1",
      "start",
    ],
    { windowsHide: true, stdio: "inherit" },
  );
}
if (!existsSync(".next/BUILD_ID")) throw Error("Önce pnpm build çalıştırın.");
execFileSync(process.execPath, ["scripts/db.mjs"], {
  stdio: "inherit",
  windowsHide: true,
});
const children = [];
for (const [port, args] of [
  [10267, ["scripts/worker.mjs"]],
  [3079, ["scripts/player.mjs"]],
  [
    3077,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3077",
    ],
  ],
]) {
  if (await listening(port)) continue;
  children.push(
    spawn(process.execPath, args, { windowsHide: true, stdio: "inherit" }),
  );
}
for (const sig of ["SIGINT", "SIGTERM"])
  process.on(sig, () => {
    for (const child of children) child.kill();
  });
await wait(1900);
const state = await fetch("http://127.0.0.1:3077/api/state").then((r) =>
  r.json(),
);
if (!state.demo) throw Error("Yerel demo doğrulanamadı.");
console.log(
  "BAUN GameJam · http://127.0.0.1:3077 · " + state.events.length + " etkinlik",
);
