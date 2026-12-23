import { NextResponse } from "next/server";
import { get, run } from "@/lib/db";
import { HttpError, errorResponse, requireUser } from "@/lib/session";
import { removeImage } from "@/lib/tickets";

type Ctx = { params: Promise<{ id: string }> };

/** 挪一下裁哪一段：y 从 0（最上面）到 1（最下面） */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    await requireUser();
    const y = Number((await req.json()).y);
    if (!(y >= 0 && y <= 1)) throw new HttpError(400, "位置不对");
    run("update photos set y = ? where id = ?", Math.round(y * 100) / 100, (await ctx.params).id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    const p = get<{ path: string; created_by: string | null }>("select path, created_by from photos where id = ?", id);
    if (p && me.role !== "admin" && p.created_by !== me.id) throw new HttpError(403, "只有传的人和管理员能删");
    if (p) {
      run("delete from photos where id = ?", id);
      await removeImage(p.path);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
