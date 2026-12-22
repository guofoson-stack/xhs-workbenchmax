import { NextResponse, connection } from "next/server";
import { run } from "@/lib/db";
import { HttpError, errorResponse, requireUser } from "@/lib/session";
import { mayRemove, paperDb, paperOf, stylesToday, usedOf } from "@/lib/yati";

type Ctx = { params: Promise<{ id: string }> };

/** 整份试卷；带 ?used=1 时只查哪些题用过了 */
export async function GET(req: Request, ctx: Ctx) {
  await connection();
  try {
    await requireUser();
    const { id } = await ctx.params;
    if (new URL(req.url).searchParams.has("used")) return NextResponse.json({ used: usedOf(id), today: stylesToday() });
    return NextResponse.json({ paper: paperOf(id) });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 删试卷和它的批注。已经做好的图自己带着题目，不受影响 */
export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    if (!mayRemove(paperDb(id), me)) throw new HttpError(403, "只有上传的人和管理员能删这份试卷");
    run("delete from papers where id = ?", id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
