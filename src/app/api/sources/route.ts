import { NextResponse, connection } from "next/server";
import { all } from "@/lib/db";
import { catRows, examUsedAt } from "@/lib/factory";
import { errorResponse, requireUser } from "@/lib/session";
import { createSource, listSources, readBefore } from "@/lib/sources";

export async function GET(req: Request) {
  await connection();
  try {
    const q = new URL(req.url).searchParams;
    // 传之前先问一声：这个文件是不是已经读过了
    if (q.get("hash")) return (await requireUser()) && NextResponse.json({ old: readBefore(q.get("hash")!, q.get("name") ?? "", Number(q.get("pages")) || 0) });
    const at = examUsedAt();
    const exams = all<{ id: string; name: string; cat_id: string | null }>("select id, name, cat_id from exams order by updated_at desc").map((e) => ({ id: e.id, name: e.name, cat: e.cat_id ?? "", at: at.get(e.id) ?? "" }));
    return NextResponse.json({ sources: await listSources(await requireUser()), exams, cats: catRows() });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 存拆好的内容。每一页的图接着传到 /pages，传完再把状态改成 ready */
export async function POST(req: Request) {
  try {
    const me = await requireUser();
    return NextResponse.json(await createSource(await req.json(), me));
  } catch (e) {
    return errorResponse(e);
  }
}
