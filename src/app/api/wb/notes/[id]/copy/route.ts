import { NextResponse } from "next/server";
import { chatJson } from "@/lib/ai";
import { get, parseJsonCol } from "@/lib/db";
import { segOf, rowOf } from "@/lib/factoryPick";
import { namesOf, rowsOf } from "@/lib/factory";
import type { Spec } from "@/lib/factoryTypes";
import { ticketCopySystem } from "@/lib/prompts";
import { avoidList } from "@/lib/sensitive";
import { allRules } from "@/lib/sensitiveStore";
import { errorResponse, requireUser } from "@/lib/session";
import { benchOf, editable, examOf, factsOf, log, patchTicket, stageOf } from "@/lib/tickets";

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
    const spec = parseJsonCol<Spec | null>(get<{ spec: string | null }>("select spec from tickets where id = ?", id)?.spec, null);
    const rows = rowsOf(spec?.vers.flat().map((i) => i.src) ?? []);
    const images = (spec?.vers[spec.v] ?? []).map((i) => [rowOf(rows, i)?.name, segOf(rows, i)?.title].filter(Boolean).join("，"));
    const { ex } = namesOf(t);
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
            `【图序】\n图 1：首图${spec && !spec.cov.own ? `，写着「${spec.cov.big.replace(/\n/g, " ")}｜${spec.cov.small}」` : ""}${images.map((x, i) => `\n图 ${i + 2}：${x || "没标内容，不要猜，也不要单独提"}`).join("")}\n一共 ${images.length + 1} 张图。考试名写「${ex}」。`,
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
    const tags = (out.tags ?? []).map((x) => String(x).replace(/^#+/, "").replace(/\s/g, "")).filter(Boolean).slice(0, 10);
    const text = scope === "titles" ? "" : (out.body ?? "").trim();
    if (!titles.length && !text) return NextResponse.json({ error: "模型没有返回内容，再试一次" }, { status: 502 });
    // 等模型的时候可能已经提交了
    editable(id, me);
    if (titles.length) patchTicket(id, { titles: JSON.stringify(titles) });
    log(id, me, scope === "titles" ? "换了一批标题" : "用 AI 写了正文");
    return NextResponse.json({ titles: titles.map((x) => x.title), body: text, tags });
  } catch (e) {
    return errorResponse(e);
  }
}
