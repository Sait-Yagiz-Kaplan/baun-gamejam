import fs from "node:fs";
import { randomBytes } from "node:crypto";
const random = () => randomBytes(24).toString("hex");
const pg = random();
fs.writeFileSync(
  ".env",
  [
    "APP_ORIGIN=http://127.0.0.1:3077",
    "GAME_ORIGIN=http://localhost:3079",
    "POSTGRES_PASSWORD=" + pg,
    "DEMO=1",
    "DEMO_PASSWORD=" + random(),
    "MAIL_LOCAL=1",
    "DATABASE_URL=postgresql://jam:" + pg + "@127.0.0.1:55437/postgres",
  ].join("\n"),
  { flag: "wx", mode: 0o600 },
);
console.log("Yerel .env hazır. Parolayı yalnızca bu dosyadan okuyun.");
