import { NextResponse, connection } from "next/server";
import { all } from "@/lib/db";
import { cardOf } from "@/lib/factory";
import { errorResponse, requireUser } from "@/lib/session";
import { canEdit, type TicketDb } from "@/lib/tickets";

/** 全部笔记，新的在前 */
export async function GET() {
  await connection();
  try {
    const me = await requireUser();
    const rows = all<TicketDb & { kind: string | null; spec: string | null; sty: string | null; lay: string | null; imgs: number; draft: string | null; cov: string | null; thumb: string | null; owner: string | null }>(
      `select t.id, t.exam_id, t.exam_name, t.owner_id, t.status, t.due_at, t.sty, t.lay, t.cov, t.imgs, t.thumb, t.cover_path, t.review_note, t.title, t.created_at, t.post_url, u.name as owner
       from tickets t left join users u on u.id = t.owner_id where t.status <> 'dropped' order by t.created_at desc, t.rowid desc limit 2000`,
    );
    return NextResponse.json({ items: rows.map((t) => ({ ...cardOf(t, me), day: t.created_at.slice(0, 16), can: canEdit(t, me), link: t.post_url })), admin: me.role === "admin" });
  } catch (e) {
    return errorResponse(e);
  }
}
