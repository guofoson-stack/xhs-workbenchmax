import { NextResponse, connection } from "next/server";
import { listPapers, savePaper } from "@/lib/papers";
import { errorResponse, requireUser } from "@/lib/session";

/** 全部押题卷和历年真题 */
export async function GET() {
  await connection();
  try {
    return NextResponse.json({ papers: listPapers(await requireUser()) });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 存一份读好的卷子：{ title, kind: yt | zt, exam_id, qs } */
export async function POST(req: Request) {
  try {
    const me = await requireUser();
    return NextResponse.json(savePaper(await req.json(), me));
  } catch (e) {
    return errorResponse(e);
  }
}
