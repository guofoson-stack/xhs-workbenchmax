import { NextResponse, connection } from "next/server";
import { errorResponse, requireUser } from "@/lib/session";
import { listDocs, saveDoc } from "@/lib/yati";

export async function GET(req: Request) {
  await connection();
  try {
    const me = await requireUser();
    return NextResponse.json(listDocs(me, Math.max(0, Math.trunc(Number(new URL(req.url).searchParams.get("skip"))) || 0)));
  } catch (e) {
    return errorResponse(e);
  }
}

/** 存一套图。有题目刚被别人用了时不存，返回 clash 让页面提醒 */
export async function POST(req: Request) {
  try {
    const me = await requireUser();
    return NextResponse.json(saveDoc(await req.json(), me));
  } catch (e) {
    return errorResponse(e);
  }
}
