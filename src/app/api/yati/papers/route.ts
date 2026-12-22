import { NextResponse, connection } from "next/server";
import { errorResponse, requireUser } from "@/lib/session";
import { listPapers, listTemplates, paperOf, savePaper, stylesToday } from "@/lib/yati";

export async function GET() {
  await connection();
  try {
    const me = await requireUser();
    return NextResponse.json({ me: { id: me.id, name: me.name }, papers: listPapers(me), today: stylesToday(), tpls: listTemplates(me) });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 浏览器读好题目后存进来：{ title, exam, qs } */
export async function POST(req: Request) {
  try {
    const me = await requireUser();
    const { id, existed } = savePaper(await req.json(), me);
    return NextResponse.json({ existed, paper: paperOf(id), papers: listPapers(me) });
  } catch (e) {
    return errorResponse(e);
  }
}
