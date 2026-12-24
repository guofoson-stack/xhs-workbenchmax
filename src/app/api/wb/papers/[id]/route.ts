import { NextResponse, connection } from "next/server";
import { run } from "@/lib/db";
import { mayRemove, paperDb, paperOf, patchPaper } from "@/lib/papers";
import { HttpError, errorResponse, requireUser } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };

/** 整份卷子：题目和已经写好的批注 */
export async function GET(_req: Request, ctx: Ctx) {
  await connection();
  try {
    await requireUser();
    return NextResponse.json({ paper: paperOf((await ctx.params).id) });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 改名字，或者改成押题卷 / 真题 */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    await requireUser();
    patchPaper((await ctx.params).id, await req.json());
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 删卷子和它的批注。已经提交过的图不受影响 */
export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    if (!mayRemove(paperDb(id), me)) throw new HttpError(403, "只有上传的人和管理员能删这份卷子");
    run("delete from papers where id = ?", id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
