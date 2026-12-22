import { findHits, type Rule } from "@/lib/sensitive";
import type { Check } from "@/lib/ticketTypes";
import { MAX_TITLE } from "@/lib/ticketTypes";

/**
 * 发布前检查：全部由程序算，不问大模型。
 * 违禁词、和对标的雷同度、和团队最近做的是否撞车、考试数字有没有出处、图文对不对得上。
 */

const strip = (s: string) => s.replace(/[\s\p{P}\p{S}]/gu, "").toLowerCase();

function grams(s: string, n: number) {
  const a = [...strip(s)];
  const out: string[] = [];
  for (let i = 0; i + n <= a.length; i++) out.push(a.slice(i, i + n).join(""));
  return out;
}

/** 两个标题有多像 0~1（按相邻两个字比） */
export function titleLike(a: string, b: string) {
  const x = grams(a, 2);
  const y = grams(b, 2);
  if (!x.length || !y.length) return 0;
  const left = new Map<string, number>();
  for (const g of y) left.set(g, (left.get(g) ?? 0) + 1);
  let same = 0;
  for (const g of x) {
    const n = left.get(g) ?? 0;
    if (n > 0) {
      same++;
      left.set(g, n - 1);
    }
  }
  return (2 * same) / (x.length + y.length);
}

/** 新正文里有多少内容能在原文里连着 6 个字找到 0~1 */
export function bodyLike(mine: string, other: string) {
  const x = grams(mine, 6);
  if (!x.length) return 0;
  const set = new Set(grams(other, 6));
  return x.filter((g) => set.has(g)).length / x.length;
}

export const TITLE_LIMIT = 0.6;
export const BODY_LIMIT = 0.2;

const pct = (n: number) => `${Math.round(n * 100)}%`;

/** 正文和标题里的日期、天数、题量、分数、人数 */
const FACT = /(?:\d{4}年)?\d{1,2}月\d{1,2}[日号]|\d+(?:\.\d+)?\s*(?:天|人|名|个岗位|题|道|分钟|分(?!钟|析|类|段)|%|元|岁|科)/g;

const DAY_MS = 86400000;

/**
 * 每个数字去考情里找出处。
 * @param facts 考情文字版（一行一条）
 * @param dates 考情时间线里的日期 YYYY-MM-DD，用来核对「还有 N 天」
 * @param from 按哪些日期倒数：今天，和计划发布那天
 */
export function traceFacts(text: string, facts: string, dates: string[], from: string[]) {
  const lines = facts.split("\n").filter((l) => l && !l.startsWith("当前阶段"));
  const flat = lines.map((l) => l.replace(/\s/g, ""));
  const gaps = new Set(dates.flatMap((d) => from.map((f) => Math.round((Date.parse(d) - Date.parse(f)) / DAY_MS))).filter((n) => n >= 0));
  const seen = new Set<string>();
  const out: { text: string; source: string | null }[] = [];
  for (const m of text.matchAll(FACT)) {
    const raw = m[0].replace(/\s/g, "").replace(/号$/, "日");
    if (seen.has(raw)) continue;
    seen.add(raw);
    let i: number;
    if (/月/.test(raw)) {
      const short = raw.replace(/^\d{4}年/, "");
      i = flat.findIndex((l) => new RegExp(`(^|[^\\d])${short}`).test(l));
    } else {
      const [, num, unit] = raw.match(/^([\d.]+)(.+)$/)!;
      if (unit === "天" && gaps.has(Number(num))) {
        out.push({ text: raw, source: "按考情时间线倒数" });
        continue;
      }
      // 「100分」也认考情里写成「满分100」的；但必须是完整的数字，40 不能算出自 140
      const whole = new RegExp(`(^|[^\\d.])${num.replace(".", "\\.")}(?![\\d.]|年|月|日)`);
      i = flat.findIndex((l) => whole.test(l));
    }
    out.push({ text: raw, source: i >= 0 ? lines[i].replace(/^- /, "").slice(0, 60) : null });
  }
  return out;
}

export interface CheckInput {
  title: string;
  body: string;
  tags: string[];
  coverText: string;
  imageCount: number; // 封面 + 次图
  rules: Rule[];
  bench: { title: string; body: string } | null;
  mine: { exam_name: string; title: string; body: string; sameBench: boolean }[]; // 团队最近 30 天做的其他笔记
  facts: string | null; // 没关联考情时为空
  dates: string[];
  from: string[];
}

export function runChecks(x: CheckInput): Check[] {
  const out: Check[] = [];
  const len = [...x.title].length;
  out.push(
    !x.title
      ? { key: "title", label: "标题", level: "warn", text: "还没写" }
      : len > MAX_TITLE
        ? { key: "title", label: "标题", level: "warn", text: `${len} 字，超过小红书 ${MAX_TITLE} 字上限` }
        : { key: "title", label: "标题", level: "ok", text: `${len} 字` }
  );

  const hits = [
    ["封面", x.coverText],
    ["标题", x.title],
    ["正文", x.body],
    ["标签", x.tags.join(" ")],
  ].flatMap(([where, text]) => findHits(text, x.rules).map((h) => `${where}「${h.text}」：${h.rule.tip || h.rule.category}`));
  out.push({
    key: "words",
    label: "违禁词",
    level: hits.length ? "warn" : "ok",
    text: hits.length ? `${hits.length} 处可能被限流` : "没有发现",
    items: hits.length ? hits : undefined,
  });

  if (x.bench) {
    const t = titleLike(x.title, x.bench.title);
    const b = bodyLike(x.body, x.bench.body);
    const items: string[] = [];
    if (t >= TITLE_LIMIT) items.push(`标题和对标像 ${pct(t)}：${x.bench.title}`);
    if (b >= BODY_LIMIT) items.push(`正文有 ${pct(b)} 和对标原文一样，换成自己的说法`);
    out.push({
      key: "bench",
      label: "和对标的雷同度",
      level: items.length ? "warn" : "ok",
      text: items.length ? "太像，容易被判同质化" : `标题 ${pct(t)}，正文 ${pct(b)}`,
      items: items.length ? items : undefined,
    });
  }

  const clash = x.mine.flatMap((m) => {
    const t = titleLike(x.title, m.title);
    const b = bodyLike(x.body, m.body);
    const why = [t >= TITLE_LIMIT && `标题像 ${pct(t)}`, b >= BODY_LIMIT && `正文像 ${pct(b)}`, m.sameBench && "用了同一篇对标"].filter(Boolean);
    return why.length ? [`《${m.title || m.exam_name}》：${why.join("，")}`] : [];
  });
  out.push({
    key: "mine",
    label: "和团队最近 30 天的笔记",
    level: clash.length ? "warn" : "ok",
    text: clash.length ? `${clash.length} 篇相近` : "没有撞车",
    items: clash.length ? clash : undefined,
  });

  const words = `${x.coverText}\n${x.title}\n${x.body}`;
  if (x.facts === null) {
    const n = traceFacts(words, "", [], []).length;
    out.push({
      key: "facts",
      label: "考试事实",
      level: n ? "warn" : "ok",
      text: n ? `没关联考情，${n} 个数字要自己核对` : "没写具体数字",
    });
  } else {
    const facts = traceFacts(words, x.facts, x.dates, x.from);
    const miss = facts.filter((f) => !f.source);
    out.push({
      key: "facts",
      label: "考试事实",
      level: miss.length ? "warn" : "ok",
      text: miss.length ? `${miss.length} 个数字在考情里没找到，确认一下` : facts.length ? `${facts.length} 个数字都有出处` : "没写具体数字",
      items: facts.length ? facts.map((f) => `${f.text}：${f.source ?? "考情里没找到"}`) : undefined,
    });
  }

  const refs = [...x.body.matchAll(/图\s*(\d{1,2})|第\s*(\d{1,2})\s*张/g)].map((m) => Number(m[1] ?? m[2]));
  const over = [...new Set(refs.filter((n) => n > x.imageCount || n < 1))];
  out.push({
    key: "images",
    label: "图文对应",
    level: over.length ? "warn" : "ok",
    text: over.length ? `正文提到图 ${over.join("、")}，但一共只有 ${x.imageCount} 张图` : refs.length ? "正文提到的图都在" : `共 ${x.imageCount} 张图`,
  });
  return out;
}
