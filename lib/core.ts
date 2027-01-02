import { Pool, PoolClient } from "pg";
import { NextRequest, NextResponse } from "next/server";
import {
  digest,
  token,
  password,
  sanitizeAudit,
} from "../packages/domain/index.mjs";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
export const env = process.env,
  origin = env.APP_ORIGIN,
  secure = origin?.startsWith("https://");
export const demo =
  env.DEMO === "1" &&
  /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin || "");
export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 12,
  statement_timeout: 12000,
});
export async function recordOutsideTx(sql: string, ...args: unknown[]) {
  await pool.query(sql, args);
}
export class Problem extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function check(
  value: unknown,
  msg = "Bu işlem için yetkiniz yok.",
  status = 403,
): asserts value {
  if (!value) throw new Problem(msg, status);
}
export function json(data: unknown) {
  return NextResponse.json(data, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
export const id = (s: unknown) => z.uuid().parse(s);
export const str = (s: unknown, max = 500) =>
  z.string().trim().min(1).max(max).parse(s);
export const num = (x: unknown, max = 10000000, min = 1) =>
  z.coerce.number().int().min(min).max(max).parse(x);
export const url = (v: unknown) =>
  v
    ? z
        .url({ protocol: /^https$/ })
        .max(500)
        .parse(v)
    : "";
export const stamp = (x: unknown) => z.coerce.date().parse(x);
export type Input = Record<string, string>;
export const query =
  (c: PoolClient) =>
  async (sql: string, ...args: unknown[]) =>
    (await c.query(sql, args)).rows;
export type Q = ReturnType<typeof query>;
export async function run(
  r: NextRequest,
  handler: (
    q: Q,
    user: Record<string, string>,
    hash: string,
  ) => Promise<Response>,
) {
  const c = await pool.connect();
  try {
    const q = query(c),
      hash = digest(r.cookies.get("jam")?.value);
    if (r.method !== "GET") {
      check(
        origin &&
          r.headers.get("origin") === origin &&
          r.headers.get("x-jam") === "1",
        "Geçersiz istek kaynağı.",
      );
      const key = digest(
        (env.PROXY === "1" ? r.headers.get("x-real-ip") : "local") +
          r.nextUrl.pathname,
      );
      const [rate] = await q(
        "insert into limits values($1,1,now()+interval '1 minute') on conflict(key) do update set n=case when limits.until_at<now() then 1 else limits.n+1 end,until_at=case when limits.until_at<now() then excluded.until_at else limits.until_at end returning n",
        key,
      );
      check(
        rate.n <
          (/reset|register|forgot/.test(r.nextUrl.pathname)
            ? 16
            : /login/.test(r.nextUrl.pathname)
              ? 200
              : 200),
        "Çok fazla istek. Bir dakika sonra tekrar deneyin.",
        429,
      );
    }
    await q("begin");
    check(demo || env.DEMO !== "1", "Demo yalnızca yerelde çalışır.", 403);
    const [u] = await q(
      "select u.id,u.name,u.email,u.bio,u.admin,u.must_change_password from users u join tickets t on t.uid=u.id where hash=$1 and kind='session' and expires>now() and active and not disabled",
      hash,
    );
    const result = await handler(q, u || {}, hash);
    await q("commit");
    return result;
  } catch (err) {
    await c.query("rollback");
    const code = (err as { code?: string }).code;
    const problem =
      err instanceof Problem
        ? err
        : err instanceof z.ZodError ||
            err instanceof SyntaxError ||
            code?.startsWith("22")
          ? new Problem("Alanları, tarihleri ve bağlantıları kontrol edin.")
          : code?.startsWith("23")
            ? new Problem(
                "Kayıt mevcut, kontenjan dolu veya işlem kurallara uymuyor.",
                409,
              )
            : new Problem("İşlem tamamlanamadı.", 500);
    if (problem.status === 500)
      console.error("Operation failed", code || "internal");
    return NextResponse.json(
      { error: problem.message },
      { status: problem.status },
    );
  } finally {
    c.release();
  }
}
export async function account(
  q: Q,
  a: string,
  b: Input,
  uid: string,
  hash: string,
  clientIp = "local",
) {
  const out = json({ ok: true });
  const writeAudit = (actor: string | null, action: string, details: object) =>
    q(
      "insert into audit(uid,action,details) values($1,$2,$3)",
      actor,
      action,
      sanitizeAudit(details),
    );
  if (
    a === "logout" ||
    a === "logoutAll" ||
    a === "disable" ||
    a === "profile" ||
    a === "password"
  ) {
    check(uid);
    if (a === "profile") {
      await q(
        "update users set name=$1,bio=$2 where id=$3",
        str(b.name, 80),
        b.bio ? str(b.bio) : "",
        uid,
      );
      await writeAudit(uid, "profile", { target: uid });
      return out;
    }
    if (a === "password") {
      const [u] = await q("select id,pass from users where id=$1", uid);
      check(u, "Kullanıcı bulunamadı.", 404);
      const current = str(b.currentPassword, 128);
      const nextPass = z.string().trim().min(12).max(128).parse(b.password);
      check(
        nextPass !== current,
        "Yeni parola mevcut paroladan farklı olmalı.",
        400,
      );
      const hashedCurrent = String(
        await password(current, u.pass.split(".")[0]),
      );
      check(
        timingSafeEqual(Buffer.from(hashedCurrent), Buffer.from(u.pass)),
        "Mevcut parola hatalı.",
        401,
      );
      await q(
        "update users set pass=$1,must_change_password=false where id=$2",
        await password(nextPass),
        uid,
      );
      await q("delete from tickets where uid=$1 and kind='session'", uid);
      const rotated = token();
      await q(
        "insert into tickets values($1,$2,'session',now()+interval '12 hours')",
        digest(rotated),
        uid,
      );
      out.cookies.set("jam", rotated, {
        httpOnly: true,
        sameSite: "lax",
        secure,
        path: "/",
        maxAge: 43200,
      });
      await writeAudit(uid, "password_change", {
        target: uid,
        sessionsRevoked: true,
      });
      return out;
    }
    if (a === "logoutAll") {
      await q("delete from tickets where uid=$1 and kind='session'", uid);
      out.cookies.delete("jam");
      await writeAudit(uid, "logout_all", { target: uid });
      return out;
    }
    if (a === "disable") {
      check(
        (
          await q(
            "update users set disabled=true where id=$1 and not admin returning id",
            uid,
          )
        ).length,
      );
      await q(
        "update applications set state='Ayrıldı',team=null,reason='Hesap pasifleştirildi' where uid=$1 and state in ('Katılıyor','Davet') and exists(select 1 from events where id=applications.e and status<>'Arşiv')",
        uid,
      );
      await q("delete from tickets where uid=$1", uid);
      await writeAudit(uid, "disable", { target: uid, self: true });
    } else {
      await writeAudit(uid, "logout", { target: uid });
    }
    await q("delete from tickets where hash=$1", hash);
    out.cookies.delete("jam");
    return out;
  }
  const secret = token();
  if (a === "activate" || a === "reset" || a === "redeemAdmission") {
    const ticketKind = a === "redeemAdmission" ? "admit" : a;
    const [t] = await q(
      "delete from tickets where hash=$1 and kind=$2 and expires>now() returning uid",
      digest(str(b.token)),
      ticketKind,
    );
    check(t, "Bağlantı geçersiz veya süresi dolmuş.", 400);
    if (a === "reset" || a === "redeemAdmission") {
      await q(
        "update users set pass=$1,active=true,must_change_password=false where id=$2",
        await password(z.string().min(12).max(128).parse(b.password)),
        t.uid,
      );
      await q(
        "delete from tickets where uid=$1 and kind in ('session','reset','admit')",
        t.uid,
      );
      await writeAudit(
        t.uid,
        a === "redeemAdmission" ? "redeem_admission" : "password_reset",
        { target: t.uid },
      );
    } else {
      await q("update users set active=true where id=$1", t.uid);
      await writeAudit(t.uid, "activate", { target: t.uid });
    }
    return out;
  }
  const email = z.email().max(254).parse(b.email?.trim().toLowerCase());
  if (a === "login") {
    const failKey = digest("login_fail:" + email);
    const [failRow] = await q(
      "select n,until_at from limits where key=$1 and until_at>now()",
      failKey,
    );
    check(
      !failRow || failRow.n < 5,
      "Çok fazla başarısız giriş denemesi. 15 dakika sonra tekrar deneyin.",
      429,
    );
    const [u] = await q("select * from users where email=$1", email);
    if (!demo && email.endsWith("@example.test"))
      throw new Problem("Demo hesabı kapalı.", 403);
    const p = String(
      await password(str(b.password, 128), u?.pass.split(".")[0]),
    );
    const validLogin =
      !!u?.active &&
      !u.disabled &&
      !u.anonymized &&
      timingSafeEqual(Buffer.from(p), Buffer.from(u.pass));
    if (!validLogin) {
      await recordOutsideTx(
        "insert into limits values($1,1,now()+interval '15 minutes') on conflict(key) do update set n=case when limits.until_at<now() then 1 else limits.n+1 end,until_at=case when limits.until_at<now() then excluded.until_at else limits.until_at end",
        failKey,
      );
      await recordOutsideTx(
        "insert into audit(uid,action,details) values($1,'login_failed',$2)",
        u?.id || null,
        sanitizeAudit({
          emailDomain: email.split("@")[1] || "",
          ipHash: digest(clientIp).slice(0, 12),
        }),
      );
      throw new Problem(
        "Giriş bilgilerini veya hesap aktivasyonunu kontrol edin.",
        401,
      );
    }
    await q("delete from limits where key=$1", failKey);
    await q(
      "insert into tickets values($1,$2,'session',now()+interval '12 hours')",
      digest(secret),
      u.id,
    );
    await writeAudit(u.id, "login", { target: u.id });
    out.cookies.set("jam", secret, {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: 43200,
    });
    return out;
  }
  const reg = a === "register";
  const [u] = reg
    ? await q(
        "insert into users(email,name,pass) values($1,$2,$3) on conflict do nothing returning id",
        email,
        str(b.name, 80),
        await password(z.string().trim().min(12).max(128).parse(b.password)),
      )
    : await q(
        "select id from users where email=$1 and active and not disabled",
        email,
      );
  if (u) {
    const k = reg ? "activate" : "reset";
    await q(
      "insert into tickets values($1,$2,$3,now()+interval '1 hour')",
      digest(secret),
      u.id,
      k,
    );
    await q(
      "insert into messages(uid,body,private) values($1,$2,true)",
      u.id,
      (reg ? "Hesabı etkinleştir" : "Şifreni yenile") +
        "\n" +
        origin +
        "/#" +
        k +
        "=" +
        secret,
    );
    await writeAudit(u.id, reg ? "register" : "forgot", { target: u.id });
  }
  return out;
}
