import { NextResponse, connection } from "next/server";
import { readSettings } from "@/lib/config";
import { all } from "@/lib/db";
import { todayStr } from "@/lib/examInfo";
import { errorResponse, requireUser } from "@/lib/session";
import { activeTickets, ticketsOfTopics } from "@/lib/tickets";

/** 今日看板：全部进行中的选题单、今天的热点、我该回填数据的笔记 */
export async function GET() {
  await connection();
  try {
    const me = await requireUser();
    const topics = all<{ id: string; name: string }>("select id, name from topics where day = ? order by created_at, rowid", todayStr());
    const tickets = ticketsOfTopics(topics.map((t) => t.id));
    const due = new Date(Date.now() - readSettings().recapDays * 86400000).toLocaleString("sv-SE");
    return NextResponse.json({
      tickets: activeTickets(),
      topics: topics.map((t) => ({ ...t, tickets: tickets.filter((x) => x.topic_id === t.id).map((x) => ({ id: x.id, step: x.step })) })),
      recap: all(
        "select id, title, exam_name, published_at from tickets where status = 'published' and recap_at is null and owner_id = ? and published_at <= ? order by published_at limit 10",
        me.id,
        due
      ),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
