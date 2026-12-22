import { NextResponse, connection } from "next/server";
import { all, run } from "@/lib/db";
import { deletePages, editablePack, packOf, packPages } from "@/lib/materials";
import { HttpError, errorResponse, requireUser } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  await connection();
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    return NextResponse.json({ pack: packOf(id, me), pages: packPages(id, me) });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    const old = editablePack(id, me);
    const b = await req.json();
    const name = String(b.name ?? old.name).trim().slice(0, 60);
    if (!name) throw new HttpError(400, "名字不能空着");
    run("update packs set name = ?, fits = ? where id = ?", name, String(b.fits ?? old.fits ?? "").trim().slice(0, 60) || null, id);
    return NextResponse.json({ pack: packOf(id, me) });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 删资料包，连同拆出来的页。已经用到选题单里的图是单独一份，不受影响 */
export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    editablePack(id, me);
    await deletePages(all<{ id: string; path: string }>("select id, path from pages where pack_id = ?", id));
    run("delete from packs where id = ?", id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
