import { NextResponse } from "next/server";
import { get, run, tx } from "@/lib/db";
import { HttpError, errorResponse, requireAdmin, requireUser } from "@/lib/session";
import { canEdit, detailOf, log, patchTicket, ticketOf } from "@/lib/tickets";
import { MAKE_STEPS, MAX_TITLE, STEP_LABELS, type MakeStep } from "@/lib/ticketTypes";

const now = () => new Date().toLocaleString("sv-SE");

/**
 * 选题单往前往后走：
 * submit 提交审核 → approve 通过 / reject 退回到某一步 → publish 记录已发布 → recap 回填数据
 * withdraw 撤回修改，drop 作废，restore 恢复
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    const b = await req.json();
    const t = ticketOf(id);
    const mine = () => {
      if (!canEdit(t, me)) throw new HttpError(403, "只有负责人和管理员能操作这张选题单");
    };
    const need = (...status: string[]) => {
      if (!status.includes(t.status)) throw new HttpError(409, "这张选题单的状态变了，刷新后再操作");
    };

    switch (b.action) {
      case "submit": {
        mine();
        need("making");
        const lack = [!t.note_id && "对标", !t.cover_path && "封面", !t.inner_done && "次图（做完后点「次图完成」）", !t.title && "标题", !t.body && "正文"].filter(Boolean);
        if (lack.length) throw new HttpError(400, "还差：" + lack.join("、"));
        if ([...t.title!].length > MAX_TITLE) throw new HttpError(400, `标题超过 ${MAX_TITLE} 个字，小红书发不出去，先改短`);
        patchTicket(id, { status: "review", submitted_at: now(), back_step: null });
        log(id, me, "提交审核");
        break;
      }
      case "withdraw":
        mine();
        need("review", "approved");
        patchTicket(id, { status: "making" });
        log(id, me, "撤回修改");
        break;
      case "approve":
        await requireAdmin();
        need("review");
        patchTicket(id, { status: "approved", reviewed_by: me.id, reviewed_at: now(), review_note: null, back_step: null });
        log(id, me, "审核通过");
        break;
      case "reject": {
        await requireAdmin();
        need("review", "approved");
        if (!MAKE_STEPS.includes(b.step)) throw new HttpError(400, "选一下退回到哪一步");
        const note = String(b.note ?? "").trim().slice(0, 300);
        if (!note) throw new HttpError(400, "写一句要改什么");
        patchTicket(id, { status: "making", back_step: b.step, review_note: note, reviewed_by: me.id, reviewed_at: now() });
        log(id, me, `退回到「${STEP_LABELS[b.step as MakeStep]}」：${note}`);
        break;
      }
      case "publish": {
        mine();
        need("approved");
        const account = String(b.account ?? t.account ?? "").trim().slice(0, 40);
        if (!account) throw new HttpError(400, "填一下发到哪个账号");
        const url = String(b.post_url ?? "").match(/https?:\/\/\S+/)?.[0]?.slice(0, 500) ?? null;
        tx(() => {
          patchTicket(id, { status: "published", published_at: now(), account, post_url: url, ai_labelled: b.ai_labelled ? 1 : 0 });
          // 对标的积木「用过次数」+1，下次推荐时会往后排
          if (t.note_id) run("update elements set use_count = use_count + 1 where note_id = ?", t.note_id);
          log(id, me, `已发布到「${account}」`);
        });
        break;
      }
      case "recap": {
        mine();
        need("published");
        const num = (v: unknown) => {
          if (v === undefined || v === null || v === "") return null;
          const n = Math.round(Number(v));
          if (!Number.isFinite(n) || n < 0) throw new HttpError(400, "数据要填数字");
          return n;
        };
        const [likes, collects, comments] = [num(b.likes), num(b.collects), num(b.comments)];
        if (likes === null || collects === null) throw new HttpError(400, "至少填点赞和收藏");
        const url = b.post_url === undefined ? t.post_url : (String(b.post_url).match(/https?:\/\/\S+/)?.[0]?.slice(0, 500) ?? null);
        tx(() => {
          patchTicket(id, { likes, collects, comments, post_url: url, recap_at: now() });
          // 收藏第一次过 100：对标的积木评分 +1（和旧版「生成记录」同一条规则）
          if (t.note_id && collects >= 100 && (t.collects ?? 0) < 100) run("update elements set rating = min(5, rating + 1) where note_id = ?", t.note_id);
          log(id, me, `回填数据：赞 ${likes}，藏 ${collects}`);
        });
        break;
      }
      case "drop":
        mine();
        need("making", "review", "approved");
        patchTicket(id, { status: "dropped" });
        log(id, me, "作废");
        break;
      case "restore":
        mine();
        need("dropped");
        if (t.topic_id && !get("select id from topics where id = ?", t.topic_id)) patchTicket(id, { topic_id: null });
        patchTicket(id, { status: "making" });
        log(id, me, "恢复");
        break;
      default:
        throw new HttpError(400, "不认识的操作");
    }
    return NextResponse.json({ item: detailOf(id, me) });
  } catch (e) {
    return errorResponse(e);
  }
}
