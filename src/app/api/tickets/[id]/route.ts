import { NextResponse, connection } from "next/server";
import { get } from "@/lib/db";
import { HttpError, errorResponse, requireUser } from "@/lib/session";
import { attachNote, canEdit, detailOf, editable, log, patchTicket, ticketOf } from "@/lib/tickets";
import { SCENES, type CoverSpec } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  await connection();
  try {
    const me = await requireUser();
    return NextResponse.json({ item: detailOf((await ctx.params).id, me) });
  } catch (e) {
    return errorResponse(e);
  }
}

const text = (v: unknown, max: number) => String(v ?? "").slice(0, max);

function cleanCover(v: unknown): CoverSpec | null {
  const c = v as Partial<CoverSpec> | null;
  if (!c?.main?.trim()) return null;
  return {
    layout: c.layout === "list" || c.layout === "note" ? c.layout : "bigword",
    main: text(c.main, 100),
    sub: text(c.sub, 60),
    badge: text(c.badge, 20),
    lines: Array.isArray(c.lines) ? c.lines.map((l) => text(l, 40)).slice(0, 5) : [],
  };
}

/**
 * 改选题单。内容（对标、封面文案、标题正文）只能在制作中改；
 * 发布账号和截止时间在发布前都能改；换负责人要管理员。
 */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    const b = await req.json();
    const t = ticketOf(id);
    if (!canEdit(t, me)) throw new HttpError(403, "只有负责人和管理员能改这张选题单");
    if (t.status === "published" || t.status === "dropped") throw new HttpError(409, "这张选题单已经结束，不能再改");

    const cols: Record<string, string | number | null> = {};
    if (b.account !== undefined) cols.account = text(b.account, 40).trim() || null;
    if (b.due_at !== undefined) cols.due_at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(b.due_at ?? "") ? b.due_at : null;
    if (b.owner_id !== undefined && b.owner_id !== t.owner_id) {
      if (me.role !== "admin") throw new HttpError(403, "只有管理员能换负责人");
      const u = get<{ name: string }>("select name from users where id = ? and active = 1", String(b.owner_id));
      if (!u) throw new HttpError(400, "负责人不在成员列表里");
      cols.owner_id = String(b.owner_id);
      log(id, me, `负责人换成 ${u.name}`);
    }

    const content = ["scene", "exam_id", "note_id", "cover_spec", "inner_done", "title", "body", "tags"].some((k) => b[k] !== undefined);
    if (content) {
      editable(id, me);
      if (b.scene !== undefined && SCENES.includes(b.scene)) cols.scene = b.scene;
      if (b.exam_id !== undefined) {
        if (b.exam_id && !get("select id from exams where id = ?", String(b.exam_id))) throw new HttpError(400, "考情库里没有这个考试");
        cols.exam_id = b.exam_id ? String(b.exam_id) : null;
      }
      if (b.cover_spec !== undefined) {
        const c = cleanCover(b.cover_spec);
        cols.cover_spec = c && JSON.stringify(c);
      }
      if (b.inner_done !== undefined) cols.inner_done = b.inner_done ? 1 : 0;
      if (b.title !== undefined) cols.title = text(b.title, 200).replace(/\s*\n\s*/g, " ") || null;
      if (b.body !== undefined) cols.body = text(b.body, 5000) || null;
      if (Array.isArray(b.tags)) cols.tags = JSON.stringify(b.tags.map((x: unknown) => text(x, 40).trim()).filter(Boolean).slice(0, 15));
      if (b.note_id) {
        attachNote(t, String(b.note_id), me);
        cols.note_id = String(b.note_id);
      }
    }
    patchTicket(id, cols);
    return NextResponse.json({ item: detailOf(id, me) });
  } catch (e) {
    return errorResponse(e);
  }
}
