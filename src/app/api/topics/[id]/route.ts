import { NextResponse } from "next/server";
import { get, run, tx } from "@/lib/db";
import { HttpError, errorResponse, requireUser } from "@/lib/session";

/** 改热点对应的考情；还没提交的选题单跟着改 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireUser();
    const { id } = await ctx.params;
    const { exam_id } = await req.json();
    if (!get("select id from topics where id = ?", id)) throw new HttpError(404, "这个热点不在了");
    if (exam_id && !get("select id from exams where id = ?", String(exam_id))) throw new HttpError(400, "考情库里没有这个考试");
    const v = exam_id ? String(exam_id) : null;
    tx(() => {
      run("update topics set exam_id = ? where id = ?", v, id);
      run("update tickets set exam_id = ? where topic_id = ? and status = 'making'", v, id);
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 删热点：已经有选题单的不能删 */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    const t = get<{ created_by: string | null }>("select created_by from topics where id = ?", id);
    if (!t) throw new HttpError(404, "这个热点不在了");
    if (me.role !== "admin" && t.created_by !== me.id) throw new HttpError(403, "只能删自己录入的热点");
    if (get("select id from tickets where topic_id = ? and status != 'dropped'", id)) throw new HttpError(400, "这个热点已经有选题单了，先作废选题单");
    run("delete from topics where id = ?", id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
