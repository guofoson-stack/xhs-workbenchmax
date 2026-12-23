import { NextResponse, connection } from "next/server";
import { all, get, run, tx } from "@/lib/db";
import { isKind } from "@/lib/draw/meta";
import { cleanSpec, dueOf, namesOf, noteOf, saveSpec } from "@/lib/factory";
import { HttpError, errorResponse, requireUser } from "@/lib/session";
import { canEdit, editable, examOf, log, patchTicket, removeImage, ticketOf } from "@/lib/tickets";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  await connection();
  try {
    const me = await requireUser();
    return NextResponse.json(noteOf((await ctx.params).id, me));
  } catch (e) {
    return errorResponse(e);
  }
}

const text = (v: unknown, max: number) => String(v ?? "").slice(0, max);

/** 改一篇：只带改了的几项。做完提交以后，只有发到哪个号、几点发和链接还能改 */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    const b = await req.json();
    const t = ticketOf(id);
    if (!canEdit(t, me)) throw new HttpError(403, "这篇是别人在做的，你能看，不能改");
    if (t.status === "dropped") throw new HttpError(409, "这篇已经不做了");
    const cols: Record<string, string | null> = {};
    if (b.account !== undefined) cols.account = text(b.account, 40).trim() || null;
    if (b.due !== undefined) cols.due_at = dueOf(b.due);
    if (b.link !== undefined) cols.post_url = text(b.link, 500).match(/https?:\/\/\S+/)?.[0] ?? null;
    if (b.owner_id !== undefined && (b.owner_id || null) !== t.owner_id) {
      if (me.role !== "admin") throw new HttpError(403, "只有管理员能换人做");
      const u = b.owner_id ? get<{ name: string }>("select name from users where id = ? and active = 1", String(b.owner_id)) : { name: "" };
      if (!u) throw new HttpError(400, "这个人不在团队里");
      cols.owner_id = b.owner_id ? String(b.owner_id) : null;
      log(id, me, u.name ? `换成 ${u.name} 做` : "放回待做");
    }
    let again = false;
    if (["exam_id", "kind", "note_id", "title", "body", "tags", "titles", "spec"].some((k) => b[k] !== undefined)) {
      editable(id, me);
      if (isKind(b.kind)) cols.kind = b.kind;
      if (b.note_id !== undefined) {
        if (b.note_id && !get("select id from notes where id = ? and review <> 'rejected'", String(b.note_id))) throw new HttpError(404, "这篇对标不在了，换一篇");
        cols.note_id = b.note_id ? String(b.note_id) : null;
        again = true;
      }
      if (b.title !== undefined) cols.title = text(b.title, 100).replace(/\s*\n\s*/g, " ");
      if (b.body !== undefined) cols.body = text(b.body, 5000);
      if (Array.isArray(b.tags)) cols.tags = JSON.stringify(b.tags.map((x: unknown) => text(x, 40).replace(/^#+/, "").trim()).filter(Boolean).slice(0, 15));
      if (Array.isArray(b.titles)) cols.titles = JSON.stringify(b.titles.slice(0, 6).map((x: unknown) => ({ title: text(x, 100) })));
      if (b.exam_id !== undefined) {
        const e = examOf(String(b.exam_id));
        if (!e) throw new HttpError(400, "这个考试不在了，刷新一下");
        // 图上、首图上、标题正文里写的考试名一起换掉
        const [was, now] = [namesOf(t), namesOf({ exam_id: e.id, exam_name: e.name })];
        const swap = (s: string) => s.replaceAll(was.ex, now.ex);
        cols.exam_id = e.id;
        cols.exam_name = e.name;
        cols.title = swap(cols.title ?? t.title ?? "");
        cols.body = swap(cols.body ?? t.body ?? "");
        cols.titles = swap(cols.titles ?? t.titles ?? "[]");
        cols.tags = (cols.tags ?? t.tags ?? "[]").replaceAll(was.ex.replace(/^\d{2,4}年?/, ""), now.ex.replace(/^\d{2,4}年?/, ""));
        again = true;
      }
    }
    patchTicket(id, cols);
    if (b.spec !== undefined) saveSpec(id, cleanSpec(b.spec, id), b.ends ?? {});
    // 只有换了考试或对标，页面才需要重新拿一遍
    if (again) return NextResponse.json(noteOf(id, me));
    return NextResponse.json({ ok: true, ...(b.title !== undefined || b.body !== undefined || b.tags !== undefined ? { checks: noteOf(id, me).note.checks } : {}) });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 不做了：从列表里拿掉，内容让出来给别人用。已发布的不能删 */
export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    const t = ticketOf(id);
    if (!canEdit(t, me)) throw new HttpError(403, "这篇是别人在做的，你不能删");
    if (t.status === "published") throw new HttpError(409, "已经发布的要留着复盘，不能删");
    const imgs = all<{ path: string }>("select path from ticket_images where ticket_id = ?", id);
    tx(() => {
      run("delete from uses where ticket_id = ?", id);
      run("delete from ticket_images where ticket_id = ?", id);
      patchTicket(id, { status: "dropped" });
      log(id, me, "不做了");
    });
    for (const i of imgs) await removeImage(i.path);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
