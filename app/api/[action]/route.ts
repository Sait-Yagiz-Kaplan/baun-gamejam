import { NextRequest } from "next/server";
import { account, run, check, json, id } from "../../../lib/core";
import { mutate } from "../../../lib/actions";
import { read } from "../../../lib/read";
import { upload, download, document } from "../../../lib/files";
type Context = { params: Promise<{ action: string }> };
export async function GET(r: NextRequest, { params }: Context) {
  const { action } = await params,
    p = r.nextUrl.searchParams;
  return run(r, async (q, u) => {
    if (action === "state") return read(q, u, p.get("e"));
    if (action === "file") return download(q, u, id(p.get("id")));
    if (action === "verify" || action === "pdf") {
      const [row] = await q(
        "select * from certificates where id=$1",
        id(p.get("id")),
      );
      check(row, "Belge bulunamadı.", 404);
      if (action === "verify")
        return json({
          details: row.details,
          issued: row.issued,
          revoked: row.revoked,
        });
      check(!row.revoked);
      return document(row.details.title, [
        "BAUN GameJam",
        row.details.event,
        row.details.name,
        row.issued.toLocaleDateString("tr-TR"),
        row.id,
      ]);
    }
    if (action === "report")
      return document(
        "BAUN GameJam",
        (
          await q(
            "select title, (select count(*) from applications where e=id) applicants from events where status<>'Taslak'",
          )
        ).map((x) => x.title + " • " + x.applicants + " başvuru"),
      );
    if (action === "health") return json({ ok: true });
    return new Response(null, { status: 404 });
  });
}
export async function POST(r: NextRequest, { params }: Context) {
  const { action } = await params;
  return run(r, async (q, u, hash) => {
    if (action === "upload") return upload(q, u, r);
    check(
      Number(r.headers.get("content-length") || Infinity) <= 64000,
      "İstek boyutu aşıldı.",
      413,
    );
    const b = await r.json();
    check(
      b &&
        typeof b === "object" &&
        Object.values(b).every((x) => typeof x === "string"),
      "Geçersiz alan.",
      400,
    );
    if (
      [
        "login",
        "logout",
        "register",
        "reset",
        "forgot",
        "activate",
        "disable",
        "profile",
      ].includes(action)
    )
      return account(q, action, b, u.id, hash);
    return mutate(q, u, action, b);
  });
}
