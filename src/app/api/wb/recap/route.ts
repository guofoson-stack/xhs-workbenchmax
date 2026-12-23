import { NextResponse, connection } from "next/server";
import { readSettings } from "@/lib/config";
import { all } from "@/lib/db";
import { styleAvg } from "@/lib/factory";
import { errorResponse, requireUser } from "@/lib/session";

/** 复盘：最近 90 天发布的 */
export async function GET() {
  await connection();
  try {
    const me = await requireUser();
    const s = readSettings();
    const items = all<{ owner_id: string | null; published_at: string; recap_at: string | null } & Record<string, unknown>>(
      `select t.id, t.title, t.exam_name as exam, u.name as who, t.sty, t.lay, t.likes, t.collects, t.comments, t.post_url as link, t.published_at, t.recap_at, t.owner_id
       from tickets t left join users u on u.id = t.owner_id where t.status = 'published' and t.published_at >= ? order by t.published_at desc`,
      new Date(Date.now() - 90 * 86400000).toLocaleDateString("sv-SE"),
    );
    const due = new Date(Date.now() - s.recapDays * 86400000).toLocaleString("sv-SE");
    return NextResponse.json({
      items: items.map(({ owner_id, recap_at, ...t }) => ({ ...t, filled: !!recap_at, due: !recap_at && t.published_at <= due, can: me.role === "admin" || owner_id === me.id })),
      avg: styleAvg(),
      day: s.recapDays,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
