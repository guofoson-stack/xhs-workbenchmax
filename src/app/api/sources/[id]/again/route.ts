import { NextResponse } from "next/server";
import { errorResponse, requireUser } from "@/lib/session";
import { renewSource } from "@/lib/sources";

/** 用存着的文字和图重新读过一遍，换掉旧的 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireUser();
    return NextResponse.json(await renewSource((await ctx.params).id, await req.json()));
  } catch (e) {
    return errorResponse(e);
  }
}
