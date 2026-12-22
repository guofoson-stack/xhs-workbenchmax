import { NextResponse, connection } from "next/server";
import { run } from "@/lib/db";
import { errorResponse, requireUser } from "@/lib/session";
import { attachNote, collectingTicket, editable } from "@/lib/tickets";

/** 现在采集的笔记会自动挂到哪张选题单 */
export async function GET() {
  await connection();
  try {
    const t = collectingTicket(await requireUser());
    return NextResponse.json({ ticket: t ? { id: t.id, exam_name: t.exam_name, scene: t.scene } : null });
  } catch (e) {
    return errorResponse(e);
  }
}

/** { ticket_id } 开始给这张单子采集；{ note_id } 把库里已有的一篇直接挂上去 */
export async function POST(req: Request) {
  try {
    const me = await requireUser();
    const b = await req.json();
    if (b.note_id) {
      const t = collectingTicket(me);
      if (!t) return NextResponse.json({ error: "没有正在采集的选题单" }, { status: 400 });
      attachNote(t, String(b.note_id), me);
      return NextResponse.json({ ticket_id: t.id });
    }
    const t = editable(String(b.ticket_id), me);
    run("update users set collect_ticket = ?, collect_at = ? where id = ?", t.id, new Date().toISOString(), me.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 停止自动挂单 */
export async function DELETE() {
  try {
    const me = await requireUser();
    run("update users set collect_ticket = null, collect_at = null where id = ?", me.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
