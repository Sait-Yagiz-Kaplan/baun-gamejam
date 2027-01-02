import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeFile, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import sharp from "sharp";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { NextRequest } from "next/server";
import { env, Q, check, id, json, Problem } from "./core";
import { digest, inspectZipSafety } from "../packages/domain/index.mjs";
const s3 = env.BUCKET
  ? new S3Client({
      region: env.AWS_REGION || "us-east-1",
      endpoint: env.S3_ENDPOINT,
      forcePathStyle: true,
    })
  : null;
const MAX_PDF_BYTES = 10 * 1024 * 1024;
const MAX_GENERAL_BYTES = 15 * 1024 * 1024;
const MAX_HTML_BYTES = 5 * 1024 * 1024;
const EICAR_SHA256 =
  "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f";
export async function scanBufferFailClosed(data: Buffer, scannerCmd?: string) {
  if (digest(data.toString("latin1")) === EICAR_SHA256) {
    throw new Problem("Zararlı imza tespit edildi. Dosya kabul edilmedi.", 422);
  }
  const key = randomUUID();
  const file = join(tmpdir(), key);
  await writeFile(file, data, { flag: "wx", mode: 0o600 });
  try {
    const win = process.platform === "win32";
    const bin =
      scannerCmd ||
      env.SCANNER_BIN ||
      (win ? "C:/Program Files/Windows Defender/MpCmdRun.exe" : "clamdscan");
    const args = scannerCmd
      ? [file]
      : win
        ? ["-Scan", "-ScanType", "3", "-File", file, "-DisableRemediation"]
        : ["--stream", file];
    await promisify(execFile)(bin, args, { timeout: 45000 });
  } catch {
    throw new Problem("Tarama başarısız. Dosya kabul edilmedi.", 422);
  } finally {
    await unlink(file).catch(() => {});
  }
}
export async function upload(q: Q, u: Record<string, string>, r: NextRequest) {
  const e = id(r.nextUrl.searchParams.get("e"));
  check(
    u.id &&
      (await q("select 1 from events where id=$1 and status='Yayında'", e))
        .length,
  );
  const contentType = (r.headers.get("content-type") || "").split(";")[0].trim();
  const maxBytes =
    contentType === "application/pdf"
      ? MAX_PDF_BYTES
      : contentType === "text/html"
        ? MAX_HTML_BYTES
        : MAX_GENERAL_BYTES;
  const maxLabel =
    contentType === "application/pdf"
      ? "10 MB"
      : contentType === "text/html"
        ? "5 MB"
        : "15 MB";
  const headerSize = Number(r.headers.get("content-length"));
  check(
    Number.isFinite(headerSize) && headerSize > 0 && headerSize <= maxBytes,
    `Dosya en fazla ${maxLabel} olabilir.`,
    413,
  );
  let data: Buffer = Buffer.from(await r.arrayBuffer());
  check(
    data.length > 0 && data.length <= maxBytes,
    `Dosya en fazla ${maxLabel} olabilir.`,
    413,
  );
  const key = randomUUID();
  const mime =
    data.subarray(0, 15).toString().toLowerCase() === "<!doctype html>"
      ? "text/html"
      : Object.entries({
          "255044462d": "application/pdf",
          "504b0304": "application/zip",
          "89504e470d0a1a0a": "image/png",
          ffd8ff: "image/jpeg",
        }).find(([s]) =>
          data.subarray(0, 8).toString("hex").startsWith(s),
        )?.[1];
  check(
    data.length === headerSize && mime && mime === contentType,
    "Desteklenmeyen dosya içeriği.",
    415,
  );
  if (mime === "application/pdf") {
    check(
      data.length <= MAX_PDF_BYTES,
      "Transkript PDF en fazla 10 MB olabilir.",
      413,
    );
    check(data.subarray(-1024).includes("%%EOF"), "PDF tamamlanmamış.", 415);
  }
  if (mime === "application/zip") {
    const zipCheck = inspectZipSafety(data);
    check(zipCheck.ok, zipCheck.reason || "ZIP geçersiz.", zipCheck.status || 415);
  }
  const userQuota = Number(env.MAX_USER_EVENT_QUOTA_BYTES || 50 * 1024 * 1024);
  const eventQuota = Number(env.MAX_EVENT_QUOTA_BYTES || 500 * 1024 * 1024);
  const [usage] = await q(
    "select coalesce(sum(coalesce(size_bytes, octet_length(data), 0)) filter(where uid=$2),0)::bigint user_used, coalesce(sum(coalesce(size_bytes, octet_length(data), 0)),0)::bigint event_used from files where e=$1",
    e,
    u.id,
  );
  check(
    Number(usage.user_used) + data.length <= userQuota,
    "Kullanıcı depolama kotası aşıldı.",
    413,
  );
  check(
    Number(usage.event_used) + data.length <= eventQuota,
    "Etkinlik depolama kotası aşıldı.",
    413,
  );
  await scanBufferFailClosed(data);
  if (mime.startsWith("image/")) {
    try {
      const pipeline = sharp(data, {
        limitInputPixels: 16000000,
        failOn: "warning",
      })
        .rotate()
        .resize(1920, 1920, { fit: "inside", withoutEnlargement: true });
      data =
        mime === "image/jpeg"
          ? await pipeline.jpeg({ quality: 84, mozjpeg: true }).toBuffer()
          : await pipeline.png({ compressionLevel: 8 }).toBuffer();
    } catch {
      throw new Problem("Görsel bozuk veya çok büyük.", 415);
    }
    check(data.length <= 15 * 1024 * 1024, "İşlenmiş görsel çok büyük.", 413);
  }
  if (s3)
    await s3.send(
      new PutObjectCommand({ Bucket: env.BUCKET, Key: key, Body: data }),
    );
  await q(
    "insert into files(id,e,uid,mime,data,size_bytes) values($1,$2,$3,$4,$5,$6)",
    key,
    e,
    u.id,
    mime,
    s3 ? null : data,
    data.length,
  );
  return json({ id: key });
}
export async function download(q: Q, u: Record<string, string>, key: string) {
  const [f] = await q(
    `select f.* from files f where id=$1 and (uid=$2 or $3 or exists(select from roles where e=f.e and uid=$2 and role='Organizatör') or exists(select from events v where v.id=f.e and v.status<>'Taslak' and f.id::text in (coalesce(v.config->>'logoFile',''),coalesce(v.config->>'coverFile',''),coalesce(v.config->>'backgroundFile',''))) or exists(select from teams t join events v on v.id=t.e where t.logo=f.id and v.status<>'Taslak') or exists(select from entries x join events v on v.id=x.e where x.e=f.e and x.kind='sponsor' and not x.hidden and x.body->>'logo'=f.id::text and v.status<>'Taslak') or exists(select from entries x where x.e=f.e and x.kind='material' and not hidden and x.body->>'file'=f.id::text and (exists(select from applications where e=x.e and uid=$2 and state='Katılıyor') or exists(select from roles where e=x.e and uid=$2 and role in ('Eğitmen','Yardımcı','Organizatör')))) or exists(select from games g join events v on v.id=g.e where (asset=f.id or g.info->>'coverFile'=f.id::text) and ((public and v.status<>'Taslak') or (final and exists(select from roles where e=g.e and uid=$2 and role='Jüri')) or exists(select from applications where e=g.e and uid=$2 and team=g.team))) or exists(select from entries x where x.e=f.e and x.kind='post' and not hidden and x.body->>'file'=f.id::text and x.uid=f.uid and exists(select from events where id=f.e and status<>'Taslak') and (x.body->>'visibility'='Herkes' or exists(select from applications where e=x.e and uid=$2 and state='Katılıyor'))))`,
    key,
    u.id || null,
    !!u.admin,
  );
  check(f);
  const bytes =
    f.data ||
    (await s3?.send(new GetObjectCommand({ Bucket: env.BUCKET, Key: key })))
      ?.Body;
  return new Response(f.data || (await bytes.transformToByteArray()), {
    headers: {
      "Content-Type": f.mime,
      "Content-Disposition": f.mime.startsWith("image/")
        ? "inline"
        : 'attachment; filename="BAUN-GameJam.' + f.mime.split("/")[1] + '"',
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
export async function document(
  title: string,
  lines: string[],
  options: { accent?: string; verifyUrl?: string } = {},
) {
  const accent =
    options.accent && /^#[0-9a-f]{6}$/i.test(options.accent)
      ? options.accent
      : "#427359";
  const pdf = new PDFDocument({
    size: "A4",
    layout: "landscape",
    font:
      env.FONT_PATH ||
      (process.platform === "win32"
        ? "C:/Windows/Fonts/arial.ttf"
        : "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
  });
  const chunks: Buffer[] = [];
  const done = new Promise<Response>((resolve, reject) => {
    pdf.on("data", (b) => chunks.push(b));
    pdf.on("error", reject);
    pdf.on("end", () =>
      resolve(
        new Response(new Uint8Array(Buffer.concat(chunks)), {
          headers: {
            "Content-Type": "application/pdf",
            "Cache-Control": "private, no-store",
          },
        }),
      ),
    );
  });
  pdf
    .rect(30, 30, 782, 535)
    .lineWidth(4)
    .stroke(accent)
    .fillColor("#183929")
    .fontSize(34)
    .text(title, { align: "center" })
    .moveDown();
  for (const line of lines)
    pdf.fontSize(18).text(line, { align: "center" }).moveDown();
  if (options.verifyUrl) {
    try {
      const qrBuf = await QRCode.toBuffer(options.verifyUrl, {
        width: 110,
        margin: 1,
      });
      pdf.image(qrBuf, 680, 440, { width: 100, height: 100 });
      pdf
        .fontSize(9)
        .fillColor("#555555")
        .text("Doğrulama QR", 680, 542, { width: 100, align: "center" });
    } catch {
      // Fallback to text verification ID already printed in lines
    }
  }
  pdf.end();
  return done;
}
