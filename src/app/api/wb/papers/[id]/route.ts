import { NextResponse, connection } from "next/server";
import { paperOf, patchPaper } from "@/lib/papers";
import { errorResponse, requireUser } from "@/lib/session";
import { toTrash } from "@/lib/trash";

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

/** 放进回收站，30 天内能找回 */
export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    return NextResponse.json({ ok: true, trash: toTrash("paper", (await ctx.params).id, me) });
  } catch (e) {
    return errorResponse(e);
  }
}
