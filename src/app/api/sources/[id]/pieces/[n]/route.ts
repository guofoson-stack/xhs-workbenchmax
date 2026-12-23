import { NextResponse } from "next/server";
import { errorResponse, requireUser } from "@/lib/session";
import { patchPiece } from "@/lib/sources";

/** 改一段。body 文字 / t 标题还是正文 / off 不用 / undo 还原 / seen 提醒看过了 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string; n: string }> }) {
  try {
    const me = await requireUser();
    const { id, n } = await ctx.params;
    return NextResponse.json({ piece: patchPiece(id, Number(n), await req.json(), me) });
  } catch (e) {
    return errorResponse(e);
  }
}
