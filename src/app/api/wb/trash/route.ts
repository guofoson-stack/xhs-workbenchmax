import { NextResponse, connection } from "next/server";
import { HttpError, errorResponse, requireUser } from "@/lib/session";
import { purge, restore, toTrash, trashList } from "@/lib/trash";
import { KINDS, type TrashKind } from "@/lib/trashTypes";

export async function GET() {
  await connection();
  try {
    return NextResponse.json({ items: await trashList(await requireUser()) });
  } catch (e) {
    return errorResponse(e);
  }
}

/** del 放进回收站，back 找回，purge 彻底删。一次可以好几个，有做不了的就说清楚是哪个原因 */
export async function POST(req: Request) {
  try {
    const me = await requireUser();
    const b = await req.json();
    const ids: string[] = Array.isArray(b.ids) ? [...new Set<string>(b.ids.map(String))].slice(0, 500) : [];
    if (!ids.length) throw new HttpError(400, "先选要处理的");
    if (b.action === "del" && !(b.kind in KINDS)) throw new HttpError(400, "不认识要删的是什么");
    const done: string[] = [];
    let bad: unknown;
    for (const id of ids)
      try {
        if (b.action === "del") done.push(toTrash(b.kind as TrashKind, id, me));
        else if (b.action === "back") {
          restore(id, me);
          done.push(id);
        } else if (b.action === "purge") {
          await purge(id, me);
          done.push(id);
        } else throw new HttpError(400, "不认识的操作");
      } catch (e) {
        bad = e;
      }
    if (!done.length) throw bad;
    return NextResponse.json({ done, bad: bad instanceof HttpError ? `有 ${ids.length - done.length} 个没成：${bad.message}` : bad ? `有 ${ids.length - done.length} 个没成` : "" });
  } catch (e) {
    return errorResponse(e);
  }
}
