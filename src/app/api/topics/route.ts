import { NextResponse, connection } from "next/server";
import { all, get, newId, run, tx } from "@/lib/db";
import { parseInfo, progressOf, targetScenes, todayStr } from "@/lib/examInfo";
import { radarDay, radarDays } from "@/lib/radar";
import { errorResponse, requireUser } from "@/lib/session";
import { matchExam, stageOf, ticketsOfTopics } from "@/lib/tickets";
import type { Exam } from "@/lib/types";

/** 热点页：最近 7 天的热点 + 考情节点提醒 */
export async function GET() {
  await connection();
  try {
    await requireUser();
    const today = todayStr();
    const from = new Date(Date.now() - 6 * 86400000).toLocaleDateString("sv-SE");
    const topics = all<{ id: string; name: string; day: string; exam_id: string | null; who: string | null }>(
      `select t.id, t.name, t.day, t.exam_id, u.name as who from topics t left join users u on u.id = t.created_by
       where t.day >= ? order by t.day desc, t.created_at, t.rowid`,
      from
    );
    const exams = all<Exam>("select * from exams order by updated_at desc");
    const byId = new Map(exams.map((e) => [e.id, e]));
    const tickets = ticketsOfTopics(topics.map((t) => t.id));

    // 销量雷达：标题里带这个考试名的商品，取当天排得最前的
    const day = radarDays()[0]?.day;
    const goods = day ? radarDay(day) : [];
    const heat = (names: (string | null | undefined)[]) => {
      const keys = names.map((n) => (n ?? "").trim()).filter((n) => n.length >= 3);
      const hit = goods.filter((g) => keys.some((k) => g.title.includes(k))).sort((a, b) => a.rank - b.rank)[0];
      return hit ? `「${hit.keyword}」第 ${hit.rank}${hit.daily != null ? `，日销约 ${hit.daily}` : ""}` : null;
    };

    const active = new Set(all<{ exam_id: string }>("select distinct exam_id from tickets where exam_id is not null and status in ('making','review','approved')").map((r) => r.exam_id));
    const listed = new Set(topics.filter((t) => t.day === today).map((t) => t.exam_id));
    const reminders = exams.flatMap((e) => {
      const info = parseInfo(e.info);
      if (!info || listed.has(e.id) || active.has(e.id)) return [];
      const p = progressOf(info, today);
      if (p.phase !== "进行中" && p.phase !== "7天内") return [];
      return [{ exam_id: e.id, name: e.short_name || e.name, label: p.label, scene: targetScenes(info, today).scenes[0] }];
    });

    return NextResponse.json({
      today,
      topics: topics.map((t) => {
        const exam = t.exam_id ? (byId.get(t.exam_id) ?? null) : null;
        return { ...t, exam_name: exam?.name ?? null, stage: stageOf(exam), heat: heat([exam?.short_name, t.name]), tickets: tickets.filter((x) => x.topic_id === t.id) };
      }),
      reminders,
      exams: exams.map((e) => ({ id: e.id, name: e.name })),
    });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 录入热点：{ text } 一行一个（表格粘贴只取第一列），或 { name, exam_id } 从提醒里加一个 */
export async function POST(req: Request) {
  try {
    const me = await requireUser();
    const b = await req.json();
    const names: string[] = b.name
      ? [String(b.name).trim()]
      : String(b.text ?? "")
          .split(/\r?\n/)
          .map((l) => l.split("\t")[0].replace(/^\s*(?:\d+\s*[.、)）]|[-·•])\s*/, "").trim())
          .filter(Boolean);
    const list = [...new Set(names)].filter((n) => n.length <= 60);
    if (!list.length) return NextResponse.json({ error: "一行写一个考试名称" }, { status: 400 });
    if (list.length > 50) return NextResponse.json({ error: "一次最多录 50 个" }, { status: 400 });
    const today = todayStr();
    let added = 0;
    let linked = 0;
    tx(() => {
      for (const name of list) {
        if (get("select id from topics where day = ? and name = ?", today, name)) continue;
        const exam = b.name && b.exam_id && get("select id from exams where id = ?", String(b.exam_id)) ? String(b.exam_id) : matchExam(name);
        run("insert into topics (id, name, day, exam_id, created_by) values (?,?,?,?,?)", newId(), name, today, exam, me.id);
        added++;
        if (exam) linked++;
      }
    });
    return NextResponse.json({ added, linked, skipped: list.length - added });
  } catch (e) {
    return errorResponse(e);
  }
}
