import { NextResponse } from "next/server";
import { get, newId, run } from "@/lib/db";
import { HttpError, errorResponse, requireUser } from "@/lib/session";
import { copyImage, detailOf, editable } from "@/lib/tickets";
import { MAX_INNER } from "@/lib/ticketTypes";

type Ctx = { params: Promise<{ id: string }> };

/** 从素材库挑一页，加到次图最后 */
export async function POST(req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    editable(id, me);
    const pageId = String((await req.json()).page_id ?? "");
    const p = get<{ path: string; label: string | null; shared: string | null }>("select path, label, shared from pages where id = ?", pageId);
    if (!p) throw new HttpError(404, "这一页不在素材库里了，刷新一下");
    if (get<{ n: number }>("select count(*) as n from ticket_images where ticket_id = ?", id)!.n >= MAX_INNER) throw new HttpError(400, `次图最多 ${MAX_INNER} 张（小红书一篇最多 18 张图）`);
    const to = await copyImage(p.path, id);
    run(
      "insert into ticket_images (id, ticket_id, path, role, page_id, position) values (?,?,?,?,?,(select coalesce(max(position), -1) + 1 from ticket_images where ticket_id = ?))",
      newId(),
      id,
      to,
      p.label ?? p.shared,
      pageId,
      id
    );
    return NextResponse.json({ item: detailOf(id, me) });
  } catch (e) {
    return errorResponse(e);
  }
}
