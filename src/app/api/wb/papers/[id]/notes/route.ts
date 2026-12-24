import { NextResponse } from "next/server";
import { writeNotes } from "@/lib/papers";
import { HttpError, errorResponse, requireUser } from "@/lib/session";

export const maxDuration = 180;

/** AI 写手写批注：{ srcs: 一次最多 5 道, again: 重写 }，写好存下来全组用 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser();
    const b = await req.json();
    const srcs: number[] = Array.isArray(b.srcs) ? b.srcs.map(Number).filter(Number.isInteger) : [];
    if (!srcs.length || srcs.length > 5) throw new HttpError(400, "一次写 1 到 5 道");
    return NextResponse.json({ notes: await writeNotes((await ctx.params).id, srcs, true, !!b.again, me) });
  } catch (e) {
    return errorResponse(e);
  }
}
