import { NextResponse, connection } from "next/server";
import { readSettings } from "@/lib/config";
import { all } from "@/lib/db";
import { cardOf, examRows } from "@/lib/factory";
import { errorResponse, requireUser } from "@/lib/session";
import type { TicketDb } from "@/lib/tickets";

/** 今日：每个人的进度，和五列笔记。发布过的只放今天的 */
export async function GET() {
  await connection();
  try {
    const me = await requireUser();
    const s = readSettings();
    const cards = all<TicketDb & { kind: string | null; spec: string | null; sty: string | null; lay: string | null; imgs: number; draft: string | null; cov: string | null; thumb: string | null; owner: string | null }>(
      `select t.id, t.exam_id, t.exam_name, t.owner_id, t.status, t.due_at, t.sty, t.lay, t.cov, t.imgs, t.thumb, t.cover_path, t.review_note, t.title, u.name as owner from tickets t left join users u on u.id = t.owner_id
       where t.status in ('making','review','approved') or (t.status = 'published' and date(t.published_at) = date('now','localtime'))
       order by t.due_at is null, t.due_at, t.created_at`,
    ).map((t) => cardOf(t, me));
    const due = new Date(Date.now() - s.recapDays * 86400000).toLocaleString("sv-SE");
    return NextResponse.json({
      cards: [...cards.filter((c) => c.mine), ...cards.filter((c) => !c.mine)],
      people: all<{ id: string; name: string; n: number }>(
        `select u.id, u.name, (select count(*) from tickets t where t.owner_id = u.id and t.status = 'published' and date(t.published_at) = date('now','localtime')) as n
         from users u where u.active = 1 order by u.id = ? desc, u.created_at`,
        me.id,
      ),
      per: s.perDay,
      exams: examRows(me).map(({ id, name, date }) => ({ id, name, date })),
      fill: all<{ n: number }>("select count(*) as n from tickets where status = 'published' and recap_at is null and owner_id = ? and published_at <= ?", me.id, due)[0].n,
      me: { id: me.id, name: me.name, admin: me.role === "admin" },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
