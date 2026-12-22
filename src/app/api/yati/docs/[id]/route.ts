import { NextResponse } from "next/server";
import { get, run } from "@/lib/db";
import { HttpError, errorResponse, requireUser } from "@/lib/session";
import { mayRemove } from "@/lib/yati";

/** 删掉一套做好的图，用过的题也放出来给别人用 */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    const d = get<{ created_by: string | null }>("select created_by from yati_docs where id = ?", id);
    if (d && !mayRemove(d, me)) throw new HttpError(403, "只有做图的人和管理员能删");
    run("delete from yati_docs where id = ?", id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
