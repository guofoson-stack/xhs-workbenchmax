"use client";
import Link from "next/link";
import type { PieceRow, Source } from "@/lib/sourceTypes";

/** 一条提醒归到哪一类。顺序就是报告里的顺序：越影响出图的越靠前 */
const GROUPS: [string, RegExp, string][] = [
  ["缺答案的题", /^缺答案/, "补上答案才会拿去出图"],
  ["没拆对的题", /没拆对/, "题干、选项、答案没分清"],
  ["题号断了", /没读到/, "中间可能漏了题"],
  ["题数和标题对不上", /标题写着/, ""],
  ["像乱码的页", /乱码/, ""],
  ["看图认出来的字", /认出来的|没把握的字/, "可能有错字，对着原图看一眼"],
  ["括号不成对", /不成对/, "看看原文是不是漏了字"],
  ["题目带图", /带图|题目里的图/, "图不会跟着题一起放"],
  ["图上有水印", /水印/, "用不用你定"],
  ["去掉的广告", /广告/, ""],
];
export const groupOf = (warn: string) => GROUPS.find((g) => g[1].test(warn))?.[0] ?? "其他";
const bare = (s: string) => s.replace(/\[\/?[kgaw]?[du]?\]|\[i\d+\]/g, "");

/** 资料体检报告：传完以后一眼看完，认出了什么、哪里要核对、哪种样式合适 */
export default function Report({ s, pieces, only, pick }: { s: Source; pieces: PieceRow[]; only: string; pick: (group: string) => void }) {
  const on = pieces.filter((p) => !p.off);
  const n = (f: (p: PieceRow) => unknown) => on.filter(f).length;
  const qs = n((p) => p.t === "q");
  const got = [
    [n((p) => /^h[1-3]$/.test(p.t)), "个标题"],
    [n((p) => p.t === "p" && !p.body.cap), "段正文"],
    [qs, "道题"],
    [n((p) => p.t === "ex"), "处练习"],
    [n((p) => p.t === "tb"), "张表格"],
    [n((p) => p.t === "img"), "张图"],
    [n((p) => p.t === "tip"), "条提示"],
  ].filter((x) => x[0]);
  const caps = n((p) => p.t === "p" && p.body.cap);
  const off = pieces.length - on.length;
  const warns = new Map<string, number>();
  for (const p of on) if (p.warn) warns.set(groupOf(p.warn), (warns.get(groupOf(p.warn)) ?? 0) + 1);
  const list = [...GROUPS.map((g) => g[0]), "其他"].filter((g) => warns.has(g));
  // 引号不成对不算提醒：原文本来就这样，不影响出图
  const quotes = n((p) => p.t !== "tb" && p.t !== "q" && bare(p.body.s).split("“").length !== bare(p.body.s).split("”").length);
  return (
    <section className="card mb-4 !py-3.5 text-[14.5px] leading-relaxed" aria-label="体检报告">
      <h3 className="mb-1 text-[15px] font-bold">体检报告</h3>
      <p>
        <b>认出了：</b>
        {got.map((x) => `${x[0]} ${x[1]}`).join("，")}
        {!!caps && `，${caps} 条图注跟着图走`}
        {!!off && `；目录这类默认不用的 ${off} 段`}。{s.missing ? `有 ${[...s.missing].length} 个字没放进来。` : s.format === "Word" ? "" : "原文的字一个没漏。"}
        大约能出 {s.cards} 张图。
      </p>
      <p className="mt-1">
        <b>要核对的：</b>
        {list.length ? (
          <>
            {list.map((g) => (
              <button key={g} type="button" className={`mr-2 inline-flex min-h-8 items-center rounded-md border px-2 text-[13.5px] ${only === g ? "border-brand text-brand" : "border-line hover:border-ink"}`} aria-pressed={only === g} title={GROUPS.find((x) => x[0] === g)?.[2] || undefined} onClick={() => pick(only === g ? "" : g)}>
                {g} {warns.get(g)} 处
              </button>
            ))}
            <span className="text-[13px] text-muted">点一类，右边只列这一类。</span>
          </>
        ) : (
          "没有要特别留意的地方。"
        )}
      </p>
      {!!quotes && (
        <details className="mt-1 text-[13.5px] text-muted">
          <summary className="cursor-pointer">不影响出图的小地方 {quotes} 处</summary>
          有 {quotes} 段的引号不成对，多半是原文里直引号、弯引号混着用，出图时照原文印，不用管。
        </details>
      )}
      <p className="mt-1">
        <b>用哪种样式：</b>
        {s.kind === "quiz" || s.cards ? (
          <Link href={`/check?src=${encodeURIComponent(s.id)}`} className="font-semibold text-brand hover:underline">
            把这份在每种样式里真排一遍，看哪几种最合适
          </Link>
        ) : (
          "这份现在出不了图。"
        )}
        <span className="text-[13px] text-muted">（一般十几秒，资料长的要一两分钟）</span>
      </p>
    </section>
  );
}
