import { NextResponse } from "next/server";
import { chatJson } from "@/lib/ai";
import { coverCopySystem } from "@/lib/prompts";
import { avoidList } from "@/lib/sensitive";
import { allRules } from "@/lib/sensitiveStore";
import { errorResponse, requireUser } from "@/lib/session";
import { benchOf, detailOf, editable, examOf, factsOf, log, patchTicket, stageOf } from "@/lib/tickets";
import { parseJsonCol } from "@/lib/db";
import type { CoverSpec } from "@/lib/types";

export const maxDuration = 120;

/** 按对标写 3 组封面文案 */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    const t = editable(id, me);
    const bench = benchOf(t);
    const c = bench?.elements.cover;
    const before = parseJsonCol<CoverSpec[]>(t.cover_options, []);
    const today = new Date().toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric" });
    const out = await chatJson<{ options?: Partial<CoverSpec>[] }>(
      [
        { role: "system", content: await coverCopySystem() },
        {
          role: "user",
          content: [
            `【今天】${today}${t.due_at ? `　【计划发布】${t.due_at.slice(0, 10)}（写「还有几天」按这天算）` : ""}`,
            `【目标考情】\n${factsOf(t)}`,
            `【选题场景】${t.scene ?? "备考方法"}（${stageOf(examOf(t.exam_id)).reason}）`,
            bench
              ? `【对标爆款】\n标题：${bench.title}\n封面文字：${bench.cover_text || c?.template || "没有记录"}${c ? `\n封面套路：${c.template}（${c.pattern ?? "-"}）\n画面：${JSON.stringify(c.detail)}` : ""}`
              : "【对标爆款】没有，按常见的考试资料爆款封面来写",
            before.length ? `【已经写过的，这次不要重复】\n${before.map((o) => o.main.replace(/\n/g, " / ")).join("\n")}` : "",
            `【这些词会被限流，不要用】\n${avoidList(allRules())}`,
          ]
            .filter(Boolean)
            .join("\n\n"),
        },
      ],
      { text: true, temperature: 0.8 }
    );
    const s = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
    const options: CoverSpec[] = (out.options ?? [])
      .filter((o) => o?.main)
      .slice(0, 3)
      .map((o) => ({
        layout: o.layout === "list" || o.layout === "note" ? o.layout : "bigword",
        main: s(o.main, 100).replace(/\\n/g, "\n"),
        sub: s(o.sub, 60),
        badge: s(o.badge, 20),
        lines: Array.isArray(o.lines) ? o.lines.map((l) => s(l, 40)).slice(0, 5) : [],
      }));
    if (!options.length) return NextResponse.json({ error: "模型没有返回封面文案，再试一次" }, { status: 502 });
    editable(id, me); // 等模型的时候单子可能已经被提交或作废
    patchTicket(id, { cover_options: JSON.stringify(options) });
    log(id, me, `写了 ${options.length} 组封面文案`);
    return NextResponse.json({ item: detailOf(id, me) });
  } catch (e) {
    return errorResponse(e);
  }
}
