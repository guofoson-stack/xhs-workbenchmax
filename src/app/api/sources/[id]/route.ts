import { NextResponse, connection } from "next/server";
import { HttpError, errorResponse, requireUser } from "@/lib/session";
import { mayDelete, patchSource, removeSource, sourceDb, sourceOf } from "@/lib/sources";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  await connection();
  try {
    const me = await requireUser();
    return NextResponse.json(sourceOf((await ctx.params).id, me));
  } catch (e) {
    return errorResponse(e);
  }
}

/** 改名字，或者改状态：ready 传完了 / ok 核对完了 / check 要重新核对 */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    patchSource(id, await req.json(), me);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    if (!mayDelete(sourceDb(id) as unknown as { created_by: string | null }, me)) throw new HttpError(403, "只有上传的人和管理员能删这份资料");
    await removeSource(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
