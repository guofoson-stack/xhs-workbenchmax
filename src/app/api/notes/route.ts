import { NextResponse, connection } from "next/server";
import { all, newId, run, tx } from "@/lib/db";
import type { ElementDraft } from "@/lib/types";
import { canonicalUrl } from "@/lib/xhs";
import { dupMessage } from "@/lib/dup";
import { errorResponse, requireUser } from "@/lib/session";
import { attachNote, editable, ticketOf } from "@/lib/tickets";

const TYPES = new Set(["title", "cover", "structure", "hook", "cta", "tags"]);
const s = (v: unknown) => (v === undefined || v === null || v === "" ? null : String(v));

/** 入库：人工确认后的笔记 + 积木一起保存 */
export async function POST(req: Request) {
  try {
    const { note, elements, ticket_id } = (await req.json()) as {
      note: Record<string, unknown>;
      elements: ElementDraft[];
      ticket_id?: string; // 给哪张选题单采的：入库后直接挂上去
    };
    if (!note?.title) return NextResponse.json({ error: "缺少标题" }, { status: 400 });
    const me = await requireUser();
    const ticket = ticket_id ? editable(ticket_id, me) : null;
    const url = canonicalUrl(s(note.url)); // 同一篇笔记不同分享链接也能去重
    const dup = dupMessage(url);
    if (dup) return NextResponse.json({ error: dup }, { status: 400 });

    const id = newId();
    const rows = (elements ?? []).filter((e) => e.template?.trim() && TYPES.has(e.type));
    tx(() => {
      run(
        `insert into notes (id,url,title,body,cover_text,cover_path,likes,collects,comments,exam_name,exam_category,account_type,summary,published_at,scene,image_count,created_by,review)
         values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        id,
        url,
        String(note.title),
        s(note.body),
        s(note.cover_text),
        s(note.cover_path),
        Number(note.likes) || 0,
        Number(note.collects) || 0,
        Number(note.comments) || 0,
        s(note.exam_name),
        s(note.exam_category),
        s(note.account_type),
        s(note.summary),
        s(note.published_at),
        s(note.scene),
        Number(note.image_count) || null,
        me.id,
        me.role === "admin" || ticket ? "ok" : "pending" // 员工采的先进「待审核」；管理员采的、为选题单采的（发布前会审整篇）直接通过
      );
      for (const e of rows) {
        run(
          "insert into elements (id,note_id,type,template,pattern,detail,rating) values (?,?,?,?,?,?,?)",
          newId(),
          id,
          e.type,
          e.template.trim(),
          s(e.pattern),
          JSON.stringify(e.detail ?? {}),
          Math.min(5, Math.max(1, Number(e.rating) || 3))
        );
      }
      if (ticket) attachNote(ticketOf(ticket.id), id, me);
    });
    return NextResponse.json({ id, count: rows.length, pending: me.role !== "admin" && !ticket, ticket_id: ticket?.id ?? null });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 爆款笔记列表（生成页「指定模仿」用） */
export async function GET() {
  await connection();
  const items = all(
    `select n.id, n.title, n.url, n.scene, n.exam_category, n.likes, n.collects,
            coalesce(n.likes,0) + coalesce(n.collects,0) + 2*coalesce(n.comments,0) as heat,
            (select count(*) from elements e where e.note_id = n.id) as element_count
     from notes n where n.review != 'rejected' order by heat desc limit 500`
  );
  return NextResponse.json({ items });
}
