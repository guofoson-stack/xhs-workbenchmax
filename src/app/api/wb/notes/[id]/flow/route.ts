import { NextResponse } from "next/server";
import { get, run, tx } from "@/lib/db";
import { noteOf, specOf } from "@/lib/factory";
import { HttpError, errorResponse, requireAdmin, requireUser } from "@/lib/session";
import { canEdit, log, patchTicket, ticketOf } from "@/lib/tickets";
import { MAX_TITLE } from "@/lib/ticketTypes";

const now = () => new Date().toLocaleString("sv-SE");

/** 往前往后走：take 我来做，submit 提交，approve 通过，reject 退回，withdraw 撤回来改，publish 记为已发布，unpublish 点错了改回待发布，recap 填数据 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    const b = await req.json();
    const t = ticketOf(id) as ReturnType<typeof ticketOf> & { spec: string | null };
    const mine = () => {
      if (!canEdit(t, me)) throw new HttpError(403, "这篇是别人在做的，你能看，不能改");
    };
    const need = (...s: string[]) => {
      if (!s.includes(t.status)) throw new HttpError(409, "这篇的状态刚刚变了，刷新后再点");
    };
    switch (b.action) {
      case "take":
        need("making");
        if (t.owner_id && t.owner_id !== me.id) throw new HttpError(409, "已经有人领走了，换一篇");
        patchTicket(id, { owner_id: me.id });
        log(id, me, "领了这篇");
        break;
      case "submit": {
        mine();
        need("making");
        if (!t.owner_id) throw new HttpError(400, "先定好谁做，再提交");
        const spec = specOf(t.spec);
        const want = spec?.vers?.[spec.v]?.length ?? 0;
        const have = get<{ n: number }>("select count(*) as n from ticket_images where ticket_id = ?", id)!.n;
        if (!want) throw new HttpError(400, "还没有次图，先到第 4 步选内容");
        if (!t.cover_path || have !== want) throw new HttpError(409, "图没有传全，再点一次提交");
        if (!t.title?.trim()) throw new HttpError(400, "还没写标题");
        if ([...t.title].length > MAX_TITLE) throw new HttpError(400, `标题超过 ${MAX_TITLE} 个字，小红书发不出去，先改短`);
        if (!t.body?.trim()) throw new HttpError(400, "还没写正文");
        patchTicket(id, { status: "review", submitted_at: now(), review_note: null });
        log(id, me, "提交审核");
        break;
      }
      case "withdraw":
        mine();
        need("review", "approved");
        patchTicket(id, { status: "making" });
        log(id, me, "撤回来改");
        break;
      case "approve":
        await requireAdmin();
        need("review");
        patchTicket(id, { status: "approved", reviewed_by: me.id, reviewed_at: now(), review_note: null });
        log(id, me, "审核通过");
        break;
      case "reject": {
        await requireAdmin();
        need("review", "approved");
        const note = String(b.note ?? "").trim().slice(0, 100);
        if (!note) throw new HttpError(400, "写一句要改什么");
        patchTicket(id, { status: "making", review_note: note, reviewed_by: me.id, reviewed_at: now() });
        log(id, me, `退回：${note}`);
        break;
      }
      case "publish":
        mine();
        need("approved");
        tx(() => {
          patchTicket(id, { status: "published", published_at: now(), post_url: String(b.link ?? "").match(/https?:\/\/\S+/)?.[0]?.slice(0, 500) ?? null });
          // 对标用过的次数加一，下次推荐往后排
          if (t.note_id) run("update elements set use_count = use_count + 1 where note_id = ?", t.note_id);
          log(id, me, "记为已发布");
        });
        break;
      case "unpublish":
        mine();
        need("published");
        tx(() => {
          patchTicket(id, { status: "approved", published_at: null });
          if (t.note_id) run("update elements set use_count = max(0, use_count - 1) where note_id = ?", t.note_id);
          log(id, me, "点错了，改回待发布");
        });
        break;
      case "recap": {
        mine();
        need("published");
        const [likes, collects, comments] = [b.likes, b.collects, b.comments].map((v) => {
          const n = Math.round(Number(v || 0));
          if (!Number.isFinite(n) || n < 0) throw new HttpError(400, "数据要填数字");
          return n;
        });
        tx(() => {
          patchTicket(id, { likes, collects, comments, recap_at: now() });
          // 收藏第一次过 100，对标的写法加一分
          if (t.note_id && collects >= 100 && (t.collects ?? 0) < 100) run("update elements set rating = min(5, rating + 1) where note_id = ?", t.note_id);
          log(id, me, `填了数据：赞 ${likes}，藏 ${collects}，评 ${comments}`);
        });
        return NextResponse.json({ ok: true });
      }
      default:
        throw new HttpError(400, "不认识的操作");
    }
    return NextResponse.json(noteOf(id, me));
  } catch (e) {
    return errorResponse(e);
  }
}
