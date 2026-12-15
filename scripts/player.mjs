import { createServer } from "node:http";
import pg from "pg";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
const env = process.env;
const app = new URL(env.APP_ORIGIN);
const origin = new URL(env.GAME_ORIGIN || "http://localhost:3079");
if (
  origin.hostname === app.hostname ||
  (app.protocol === "https:" && origin.protocol !== "https:")
)
  throw Error("Ayrı oyun alan adı gerekli");
const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
const s3 = env.BUCKET
  ? new S3Client({
      region: env.AWS_REGION || "us-east-1",
      endpoint: env.S3_ENDPOINT,
      forcePathStyle: true,
    })
  : null;
createServer(async (req, res) => {
  const end = (status) => {
    res.writeHead(status);
    res.end();
  };
  if (
    req.method !== "GET" ||
    req.headers.host !== origin.host ||
    !/^\/[a-f0-9-]{36}$/.test(req.url) ||
    req.headers["sec-fetch-dest"] !== "iframe"
  )
    return end(403);
  try {
    const { rows } = await pool.query(
      "select f.id,f.data from files f join games g on g.asset=f.id join events v on v.id=g.e where g.id=$1 and g.public and g.final and v.status<>'Taslak' and f.mime='text/html'",
      [req.url.slice(1)],
    );
    if (!rows.length) return end(404);
    const f = rows[0];
    const data =
      f.data ||
      (await (
        await s3.send(new GetObjectCommand({ Bucket: env.BUCKET, Key: f.id }))
      ).Body.transformToByteArray());
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Permissions-Policy":
        "camera=(), microphone=(), geolocation=(), payment=()",
      "Content-Security-Policy":
        "sandbox allow-scripts; default-src 'none'; base-uri 'none'; form-action 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; frame-ancestors " +
        app.origin,
    });
    res.end(data);
  } catch {
    end(404);
  }
}).listen(3079, env.CONTAINER === "1" ? "0.0.0.0" : "127.0.0.1");
