import { NextResponse, connection } from "next/server";
import { readSettings } from "@/lib/config";
import { all } from "@/lib/db";
import { errorResponse, requireUser } from "@/lib/session";

/** 复盘：最近 90 天发布的选题单 + 本月每人完成篇数 */
export async function GET() {
  await connection();
  try {
    const me = await requireUser();
    const s = readSettings();
    const since = new Date(Date.now() - 90 * 86400000).toLocaleDateString("sv-SE");
    const month = new Date().toLocaleDateString("sv-SE").slice(0, 8) + "01";
    const items = all<{ owner_id: string | null; published_at: string; recap_at: string | null } & Record<string, unknown>>(
      `select t.id, t.exam_name, t.scene, t.title, t.account, t.owner_id, u.name as owner, t.post_url, t.published_at, t.likes, t.collects, t.comments, t.recap_at,
              n.title as bench_title,
              (select pattern from elements e where e.note_id = t.note_id and e.type = 'title' order by rating desc limit 1) as pattern
       from tickets t left join users u on u.id = t.owner_id left join notes n on n.id = t.note_id
       where t.status = 'published' and t.published_at >= ? order by t.published_at desc`,
      since
    );
    const due = new Date(Date.now() - s.recapDays * 86400000).toLocaleString("sv-SE");
    const people = all(
      `select u.id, u.name,
              (select count(*) from tickets t where t.owner_id = u.id and t.status = 'published' and t.published_at >= ?) as finished,
              (select count(*) from notes n where n.created_by = u.id and n.review != 'rejected' and n.created_at >= ?) as collected
       from users u where u.active = 1 order by finished desc, collected desc, u.created_at`,
      month,
      month
    );
    return NextResponse.json({
      items: items.map((x) => ({ ...x, due: !x.recap_at && x.published_at <= due, can_edit: me.role === "admin" || x.owner_id === me.id })),
      people,
      days: s.recapDays,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
