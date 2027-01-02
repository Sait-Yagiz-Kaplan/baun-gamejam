import { NextRequest } from "next/server";
import { account, run, check, json, id, env } from "../../../lib/core";
import { mutate } from "../../../lib/actions";
import { read } from "../../../lib/read";
import { upload, download, document } from "../../../lib/files";
import { maskName } from "../../../packages/domain/index.mjs";
type Context = { params: Promise<{ action: string }> };
export async function GET(r: NextRequest, { params }: Context) {
  const { action } = await params,
    p = r.nextUrl.searchParams;
  return run(r, async (q, u) => {
    if (action === "state")
      return read(q, u, p.get("e"), {
        appState: p.get("appState"),
        appCategory: p.get("appCategory"),
        appGrade: p.get("appGrade"),
        appFaculty: p.get("appFaculty"),
        appSearch: p.get("appSearch"),
        appSort: p.get("appSort"),
        page: p.get("page"),
        pageSize: p.get("pageSize"),
        postAlbum: p.get("postAlbum"),
        postDate: p.get("postDate"),
      });
    if (action === "file") return download(q, u, id(p.get("id")));
    if (action === "verify" || action === "pdf") {
      const [row] = await q(
        "select * from certificates where id=$1",
        id(p.get("id")),
      );
      check(row, "Belge bulunamadı.", 404);
      if (action === "verify") {
        const isPrivileged =
          !!u.id &&
          (!!u.admin ||
            u.id === row.uid ||
            !!(
              await q(
                "select 1 from roles where e=$1 and uid=$2 and role='Organizatör'",
                row.e,
                u.id,
              )
            ).length);
        const holder = isPrivileged
          ? row.details.name
          : maskName(row.details.name);
        return json({
          id: row.id,
          valid: !row.revoked,
          revoked: row.revoked,
          issued: row.issued,
          event: row.details.event,
          title: row.details.title,
          role: row.details.role || "Katılımcı",
          holder,
          details: {
            title: row.details.title,
            event: row.details.event,
            role: row.details.role || "Katılımcı",
            holder,
          },
        });
      }
      check(!row.revoked);
      return document(
        row.details.title,
        [
          "BAUN GameJam",
          row.details.event,
          row.details.role ? row.details.role + " · " + row.details.name : row.details.name,
          row.issued.toLocaleDateString("tr-TR"),
          row.id,
        ],
        {
          accent: row.details.accent,
          verifyUrl: (env.APP_ORIGIN || "http://127.0.0.1:3088") + "/?tab=Sertifika&id=" + row.id,
        },
      );
    }
    if (action === "report") {
      const rows = await q(
        `select title, year, status,
         (select count(*)::int from applications where e=events.id) applicants,
         (select count(*)::int from applications where e=events.id and state='Katılıyor') participants,
         (select count(*)::int from teams where e=events.id) teams,
         (select count(*)::int from games where e=events.id and public) games,
         (select coalesce(sum(minutes),0)::int from lessons where e=events.id) training_minutes
         from events where status<>'Taslak' order by year desc, starts desc`,
      );
      return document(
        "BAUN GameJam — Etkinlik Raporu",
        rows.map(
          (x) =>
            `${x.year} • ${x.title} (${x.status}) · ${x.applicants} başvuru · ${x.participants} katılımcı · ${x.teams} takım · ${x.games} oyun · ${x.training_minutes} dk eğitim`,
        ),
      );
    }
    if (action === "health") return json({ ok: true });
    return new Response(null, { status: 404 });
  });
}
export async function POST(r: NextRequest, { params }: Context) {
  const { action } = await params;
  return run(r, async (q, u, hash) => {
    if (action === "upload") return upload(q, u, r);
    const contentLen = r.headers.get("content-length");
    if (contentLen !== null) {
      check(
        Number(contentLen) <= 64000,
        "İstek boyutu aşıldı.",
        413,
      );
    }
    const rawText = await r.text();
    check(
      Buffer.byteLength(rawText, "utf8") <= 64000,
      "İstek boyutu aşıldı.",
      413,
    );
    const rawBody = JSON.parse(rawText);
    check(
      rawBody &&
        typeof rawBody === "object" &&
        !Array.isArray(rawBody) &&
        Object.values(rawBody).every((x) =>
          ["string", "number", "boolean"].includes(typeof x),
        ),
      "Geçersiz alan.",
      400,
    );
    const b: Record<string, string> = Object.fromEntries(
      Object.entries(rawBody as Record<string, string | number | boolean>).map(
        ([k, v]) => [k, String(v)],
      ),
    );
    if (
      [
        "login",
        "logout",
        "logoutAll",
        "register",
        "reset",
        "redeemAdmission",
        "forgot",
        "activate",
        "disable",
        "profile",
        "password",
      ].includes(action)
    )
      return account(
        q,
        action,
        b,
        u.id,
        hash,
        env.PROXY === "1" ? r.headers.get("x-real-ip") || "local" : "local",
      );
    return mutate(q, u, action, b);
  });
}
