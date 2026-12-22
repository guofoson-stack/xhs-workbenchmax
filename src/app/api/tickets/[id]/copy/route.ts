import { NextResponse } from "next/server";
import { chatJson } from "@/lib/ai";
import { all, parseJsonCol } from "@/lib/db";
import { ticketCopySystem } from "@/lib/prompts";
import { avoidList } from "@/lib/sensitive";
import { allRules } from "@/lib/sensitiveStore";
import { errorResponse, requireUser } from "@/lib/session";
import { benchOf, detailOf, editable, examOf, factsOf, log, patchTicket, stageOf } from "@/lib/tickets";
import type { CoverSpec } from "@/lib/types";

export const maxDuration = 180;

const SCOPES = { all: "标题、正文、标签全部写", titles: "只换 3 个新标题", body: "只改正文和标签" } as const;
type Scope = keyof typeof SCOPES;

/**
 * 写标题和正文：{ scope, feedback, title, body }
 * 带上页面里的最新标题和正文（可能还没存），按意见在它的基础上改。
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    const t = editable(id, me);
    const b = await req.json().catch(() => ({}));
    const scope: Scope = b.scope in SCOPES ? b.scope : "all";
    const feedback = String(b.feedback ?? "").trim().slice(0, 500);
    const title = String(b.title ?? t.title ?? "").trim();
    const body = String(b.body ?? t.body ?? "").trim();

    const bench = benchOf(t);
    const cover = parseJsonCol<CoverSpec | null>(t.cover_spec, null);
    const images = all<{ role: string | null }>("select role from ticket_images where ticket_id = ? order by position", id);
    const today = new Date().toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric" });
    const el = bench?.elements;

    const out = await chatJson<{ titles?: { title?: string; how?: string }[]; body?: string; tags?: string[] }>(
      [
        { role: "system", content: await ticketCopySystem() },
        {
          role: "user",
          content: [
            `【今天】${today}${t.due_at ? `　【计划发布】${t.due_at.slice(0, 10)}（写「还有几天」按这天算）` : ""}`,
            `【目标考情】\n${factsOf(t)}`,
            `【选题场景】${t.scene ?? "备考方法"}（${stageOf(examOf(t.exam_id)).reason}）`,
            `【图序】\n图 1：封面${cover ? `，写着「${[cover.main.replace(/\n/g, " "), cover.sub].filter(Boolean).join("｜")}」` : ""}${images.map((x, i) => `\n图 ${i + 2}：${x.role || "没标内容，不要猜，也不要单独提"}`).join("")}`,
            bench
              ? [
                  `【对标爆款】\n标题：${bench.title}`,
                  bench.summary && `为什么能爆：${bench.summary}`,
                  el?.title && `标题套路：${el.title.template}（${el.title.pattern ?? "-"}）`,
                  el?.structure && `正文结构：${el.structure.template}`,
                  el?.hook && `开头打法：${el.hook.template}`,
                  el?.cta && `结尾打法：${el.cta.template}`,
                  el?.tags && `标签组合：${el.tags.template}`,
                ]
                  .filter(Boolean)
                  .join("\n")
              : "【对标爆款】没有",
            title || body ? `【现在的稿子】\n标题：${title || "还没写"}\n正文：\n${body || "还没写"}` : "",
            `【这次要做】${SCOPES[scope]}${feedback ? `\n修改意见：${feedback}\n在现在的稿子上改，意见没提到的地方尽量保留。` : ""}`,
            `【这些词会被限流，标题、正文、标签都不要用】\n${avoidList(allRules())}`,
          ]
            .filter(Boolean)
            .join("\n\n"),
        },
      ],
      { text: true, temperature: 0.8 }
    );

    const titles = (out.titles ?? [])
      .map((x) => ({ title: String(x?.title ?? "").trim(), how: String(x?.how ?? "").trim() }))
      .filter((x) => x.title)
      .slice(0, 3);
    const cols: Record<string, string | null> = {};
    if (scope !== "body" && titles.length) {
      cols.titles = JSON.stringify(titles);
      if (scope === "all" && (!title || !body)) cols.title = titles[0].title; // 已经有稿子时不替人换标题，只给选项
    }
    if (scope !== "titles" && out.body?.trim()) {
      cols.body = out.body.trim();
      const tags = (out.tags ?? []).map((x) => "#" + String(x).replace(/^#+/, "").replace(/\s/g, "")).filter((x) => x.length > 1);
      if (tags.length) cols.tags = JSON.stringify(tags.slice(0, 10));
    }
    if (!Object.keys(cols).length) return NextResponse.json({ error: "模型没有返回内容，再试一次" }, { status: 502 });
    editable(id, me);
    patchTicket(id, cols);
    log(id, me, feedback ? `按意见改了文案：${feedback.slice(0, 40)}` : scope === "titles" ? "换了一批标题" : "写了标题和正文初稿");
    return NextResponse.json({ item: detailOf(id, me) });
  } catch (e) {
    return errorResponse(e);
  }
}
