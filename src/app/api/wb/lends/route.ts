import { NextResponse } from "next/server";
import { get, run } from "@/lib/db";
import { HttpError, errorResponse, requireUser } from "@/lib/session";

/** 别的考试传过的资料或者卷子，这个考试拿过来用；on 是 false 就还回去 */
export async function POST(req: Request) {
  try {
    await requireUser();
    const b = await req.json();
    const exam = String(b.exam_id ?? "");
    const ref = String(b.ref ?? "");
    if (!get("select id from exams where id = ?", exam)) throw new HttpError(404, "这个考试不在了，刷新一下");
    if (b.on === false) {
      run("delete from lends where exam_id = ? and ref = ?", exam, ref);
      return NextResponse.json({ ok: true });
    }
    const s = get<{ exam_id: string | null }>("select exam_id from sources where id = ? and status <> 'loading'", ref) ?? get<{ exam_id: string | null }>("select exam_id from papers where id = ?", ref);
    if (!s) throw new HttpError(404, "这份资料不在了，刷新一下");
    if (!s.exam_id) throw new HttpError(400, "这份本来就是通用的，不用拿");
    if (s.exam_id !== exam) run("insert or ignore into lends (exam_id, ref) values (?, ?)", exam, ref);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
