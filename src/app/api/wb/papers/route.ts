import { NextResponse, connection } from "next/server";
import { listPapers, savePaper } from "@/lib/papers";
import { errorResponse, requireUser } from "@/lib/session";
import { turnedPaper } from "@/lib/sources";

/** 全部押题卷和历年真题 */
export async function GET() {
  await connection();
  try {
    return NextResponse.json({ papers: listPapers(await requireUser()) });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 存一份读好的卷子：{ title, kind: yt | zt, exam_id, qs }。from 是它原来按普通资料收的那一份，收成卷子以后就不再单独抽 */
export async function POST(req: Request) {
  try {
    const me = await requireUser();
    const b = await req.json();
    const r = savePaper(b, me);
    if (typeof b.from === "string" && b.from) turnedPaper(b.from, r.id);
    return NextResponse.json(r);
  } catch (e) {
    return errorResponse(e);
  }
}
