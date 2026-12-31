"use client";
import { api } from "@/lib/api";
import type { Row } from "@/lib/factoryTypes";
import type { PieceRow } from "@/lib/sourceTypes";
import { bare, groupsOf, isShortFact, isShortQuiz, openMark, toBlocks, toFact, type Block, type Fact } from "./blocks";
import type { Ctx } from "./chrome";
import { canTop, type Lay, type Mode, type Sty, type Top } from "./meta";
import { draw, type Drawn } from "./page";

/** 一份资料从第几段起排成一张知识点。排一次要占用同一个台子，所以一张一张来 */

const store = new Map<string, Promise<PieceRow[]>>();
export function piecesOf(row: Pick<Row, "src" | "rev">): Promise<PieceRow[]> {
  const k = row.src + "|" + row.rev;
  const old = store.get(k);
  if (old) return old;
  for (const x of store.keys()) if (x.startsWith(row.src + "|")) store.delete(x);
  const p = api<{ pieces: PieceRow[] }>("/api/wb/pieces?src=" + encodeURIComponent(row.src)).then((j) => j.pieces);
  p.catch(() => store.delete(k));
  store.set(k, p);
  return p;
}
/** 资料里的一个位置：第几段；表格带小数，12.008 是第 12 段那张表的第 8 行；ch 是这一段的第几个字 */
export interface Pos {
  a: number;
  ch?: number;
  /** 时政：这个位置往后，已经先放到前面那张图上的几条（一条长的放不下，先放了后面短的） */
  not?: number[];
}
export interface RowAsk extends Pos {
  /** 接着上一张排：起点就是上一张停的地方。不是接着排的，起点落在一道题中间会挪到这道题的头上 */
  cont?: boolean;
  /** 只有时政的速记和题目还用：后面那张图从哪里开始，这张排到那里就停 */
  stop?: number;
  sty: Sty;
  /** 平板样式的顶部，不给就是小笔栏 */
  top?: Top;
  mode: Mode;
  title: string;
  ctx: Ctx;
  /** 知识点用哪种排版：A 讲义、B 紧凑、C 双栏、D 左标题右正文、E 宽松。不给就是紧凑。时政的速记和题目只认宽松 */
  lay?: Lay;
  /** 题目的序号：不给是每张图从 1 重新编号，keep 是沿用资料里原来的序号 */
  num?: "keep";
  /** 这份资料用哪一种内容：q 只要选择题（正确选项标红，不带解析），k 只要考点（不要题），a 原文照排。不给就自己看：题占八成以上的算题库，只出选择题 */
  kind?: Kind;
  /** 整篇一起改的：重点字的颜色 */
  tune?: { k?: string };
}
/** 这张图管的那一截一共多少字，其中多少没放上去，头一处没放上的是什么。连着排的时候 gone 应该是 0 */
export interface Lost {
  all: number;
  gone: number;
  first: string;
}
export type Kind = "q" | "k" | "a";
export type DrawnRow = Drawn & {
  /** 这张用的是哪一种内容，这份资料里有没有题、有没有考点（没有的那种不让选） */
  kind?: Kind;
  has?: { q: boolean; k: boolean };
  lost: Lost;
  /** 真正从哪里起的 */
  from: Pos;
  /** 下一张该从哪里接。null 是这份资料排完了 */
  next: Pos | null;
  /** 有一道题比一整张图还长，题干和选项拆开了 */
  torn: boolean;
  /** 这张图最后那道题的解析接到下一张去了（不然这张要空出一大片） */
  half: boolean;
};
const live = (r: PieceRow) => !r.off && r.t !== "h0" && r.t !== "q";
const cells = (g: (string | null)[][]) => g.flat().join("").length;
/** 一段里从这个位置往后还有多少字 */
const sizeFrom = (r: PieceRow, row = 0, ch = 0) => (r.body.g ? cells(r.body.g.slice(row)) + (row ? 0 : (r.body.s || "").length) : Math.max(0, (r.body.s || "").length - ch));
const rowOf = (a: number) => Math.round((a - Math.floor(a)) * 1000);
/** 从这个位置到资料最后一共多少字 */
function rest(L: PieceRow[], p: Pos | null) {
  if (!p) return 0;
  const n = Math.floor(p.a);
  return L.reduce((s, r) => s + (r.n < n ? 0 : r.n === n ? sizeFrom(r, rowOf(p.a), p.ch) : sizeFrom(r)), 0);
}
const GRP = new WeakMap<PieceRow[], Map<number, number>>();
let line: Promise<unknown> = Promise.resolve();
export const queue = <T,>(f: () => Promise<T>) => {
  const p = line.then(f);
  line = p.catch(() => {});
  return p;
};
/** 平7 右边的标签：一级标题两个以上就用一级，不然用二级，和选章节时分的一样（factory.ts 的 chapters） */
const chsOf = (L: PieceRow[], a: number): Ctx["chs"] => {
  const heads = ["h1", "h2"].map((t) => L.filter((r) => r.t === t)).find((l) => l.length > 1);
  return heads && { list: heads.map((r) => r.body.s), at: Math.max(0, heads.findLastIndex((r) => r.n <= a)) };
};
/** 时政的标签写月份：资料里“2026年10月时政”这样的标题两个以上就照标题，没有就照每条自己的日期 */
const monthsOf = (all: PieceRow[], a: number): Ctx["chs"] => {
  const of = (ym: (r: PieceRow) => string | undefined) => {
    const l = all.flatMap((r) => {
      const m = !r.off && ym(r);
      return m ? [{ n: r.n, m }] : [];
    });
    return l.filter((x, i) => x.m !== l[i - 1]?.m);
  };
  const byHead = of((r) => (/^h[12]$/.test(r.t) ? r.body.s.match(/(?:\d{4}年)?(\d{1,2}月)(?!\d)/)?.[1] : undefined));
  const l = byHead.length > 1 ? byHead : of((r) => toFact(r)?.ym.replace(/^\d{4}年/, ""));
  return l.length > 1 ? { list: l.map((x) => x.m), at: Math.max(0, l.findLastIndex((x) => x.n <= a)) } : undefined;
};
/* ---------- 内容类型和序号 ---------- */
const isHead = (r: PieceRow) => /^h[123]$/.test(r.t);
/** 这份资料里有没有题、有没有考点；不指定时用哪一种：十道题以上、题占八成以上的是题库，只出选择题。带例题的笔记不算题库，原文照排 */
function kindsOf(L: PieceRow[], grp: Map<number, number>) {
  const [inQ, out] = [L.filter((r) => grp.has(r.n)), L.filter((r) => !grp.has(r.n) && !isHead(r))];
  const size = (l: PieceRow[]) => l.reduce((s, r) => s + sizeFrom(r), 0);
  const many = new Set(inQ.map((r) => Math.floor(grp.get(r.n)!))).size >= 10;
  return { q: inQ.length > 0, k: out.length > 0, auto: (many && size(inQ) >= size(out) * 4 ? "q" : "a") as Kind };
}
/** 选项那一段里，正确的那一项标红。一段里排了几个选项的，只标那一项 */
const markRight = (s: string, ans: string) =>
  bare(s)
    .split(/(?=(?:^|[\s\u3000])[A-H][.、．])/)
    .map((x) => {
      const m = /^([\s\u3000]*)([A-H])[.、．]/.exec(x);
      return m && ans.includes(m[2]) ? `${m[1]}[k]${x.slice(m[1].length).trimEnd()}[/]` : x;
    })
    .join("");
/** 只要选择题：留题干、配图、选项，正确选项标红，答案和解析不要；章节标题留着。只要考点：题全不要 */
function pickKind(L: PieceRow[], grp: Map<number, number>, kind: Kind): PieceRow[] {
  if (kind === "a") return L;
  if (kind === "k") return L.filter((r) => !grp.has(r.n));
  const ans = new Map<number, string>();
  for (const r of L) {
    const g = grp.get(r.n);
    const m = g != null && g % 1 ? /(?:答案|正确选项)[】\]:：\s]*([A-H]{1,6})/.exec(bare(r.body.s || "")) : null;
    if (m && !ans.has(Math.floor(g!))) ans.set(Math.floor(g!), m[1]);
  }
  const keep = L.filter((r) => (grp.has(r.n) ? !(grp.get(r.n)! % 1) : /^h[12]$/.test(r.t)));
  // 后面没有题的标题不留：往后先碰到同级或更大的标题，就是底下一道题也没有
  const led = (r: PieceRow, i: number) => {
    const nx = keep.slice(i + 1).find((x) => grp.has(x.n) || x.t <= r.t);
    return !!nx && grp.has(nx.n);
  };
  return keep
    .filter((r, i) => grp.has(r.n) || led(r, i))
    .map((r) => {
      const a = ans.get(Math.floor(grp.get(r.n) ?? -1));
      return a && r.t === "p" && /^[A-H][.、．]/.test(bare(r.body.s || "")) ? { ...r, body: { ...r.body, s: markRight(r.body.s, a) } } : r;
    });
}
const NO = /^((?:\[[kgaw]\])?)\s*\d{1,4}([.、．])/;
/** 每张图的题从 1 重新编号：只动每道题题干最前面的序号，别的数字不动 */
function renumber(blocks: Block[]) {
  let [i, g] = [0, -1];
  for (const b of blocks) {
    if (b.grp == null || b.grp % 1 || Math.floor(b.grp) === g) continue;
    g = Math.floor(b.grp);
    const m = b.t === "p" ? NO.exec(b.s) : null;
    if (m) b.s = `${m[1]}${++i}${m[2]}${b.s.slice(m[0].length)}`;
  }
}
/** 时政的速记和题目排成宽松：一条一条变成一行行的字，题目的正确选项标红、不带解析 */
function factBlocks(F: Fact[], mode: Mode): Block[] {
  const out: Block[] = [];
  F.forEach((x, i) => {
    const day = x.d ? x.d + " " : "";
    if (mode === "S") {
      if (x.ym && x.ym !== F[i - 1]?.ym) out.push({ n: x.n, t: "h2", s: x.ym, cr: true });
      out.push({ n: x.n, t: "p", s: `${i + 1}. ${day}${x.f}`, grp: i });
    } else {
      out.push({ n: x.n, t: "p", s: `${i + 1}. ${day}${bare(x.s)}`, grp: i });
      out.push({ n: x.n, t: "op", s: "", o: x.o.map((s, j) => ({ n: x.n, s: x.a.includes("ABCDE"[j]) ? `[k]${"ABCDE"[j]}. ${bare(s)}[/]` : `${"ABCDE"[j]}. ${bare(s)}` })), grp: i });
    }
  });
  return out;
}
export async function drawRow(row: Pick<Row, "src" | "rev">, o: RowAsk): Promise<DrawnRow> {
  const all = await piecesOf(row);
  const { sty, mode, title } = o;
  const top = canTop(sty) ? (o.top ?? "") : "";
  if (mode !== "F") {
    // 时政的速记和题目：一条一条排，放满为止。没放上的第一条就是下一张的起点
    const [stop, not] = [o.stop ?? Infinity, new Set(o.not ?? [])];
    const F = all.map((r) => toFact(r)).filter((x) => x !== null).filter((x) => (mode === "S" ? isShortFact(x) : isShortQuiz(x)) && x.n >= o.a && !not.has(x.n));
    const ctx: Ctx = { ...o.ctx, chs: monthsOf(all, F[0]?.n ?? o.a) };
    if (o.lay === "E") {
      const use = F.filter((x) => x.n < stop).slice(0, 50);
      const lay1 = (l: Fact[]) => queue(() => draw({ sty, lay: "E", top, mode: "F", title, ctx, tune: o.tune, blocks: factBlocks(l, mode), whole: true }));
      // 一条时政是几块（题干、选项），整条都放上了才算在这张图上。一条也放不下的（比一整张图还长）硬算第一条，不然后面接不下去
      const onPage = (l: Fact[], r: Drawn) => {
        const B = factBlocks(l, mode);
        const got = l.filter((_, i) => B.every((b, k) => b.grp !== i || k < r.laid!.n));
        return got.length ? got : l.slice(0, 1);
      };
      let d = await lay1(use);
      let page = onPage(use, d);
      // 下一条放不下、底下还空两行以上：往后找一条短的放进来（和原来的排法一样），先放上的记在 not 里，下一张跳过
      if (page.length < use.length && d.left > 130)
        for (const x of use.filter((q) => !page.includes(q)).slice(1, 7)) {
          if (mode === "S" && x.ym !== page[page.length - 1]?.ym) continue;
          const d2 = await lay1([...page, x]);
          if (onPage([...page, x], d2).length <= page.length) continue;
          [d, page] = [d2, [...page, x]];
          if (d.left <= 130) break;
        }
      // 画出来的就是这几条：最后再照这几条排一遍，不带放不下的那半条
      if (page.length < use.length) d = await lay1(page);
      const on = new Set(page.map((x) => x.n));
      const first = F.find((x) => !on.has(x.n));
      const size = page.reduce((n, x) => n + (x.f || x.s).length + x.o.join("").length, 0);
      return { ...d, used: [...on], lost: { all: size, gone: 0, first: "" }, from: { a: F[0]?.n ?? o.a }, next: first ? { a: first.n, not: [...on, ...not].filter((n) => n > first.n) } : null, torn: false, half: false };
    }
    const d = await queue(() => draw({ sty, lay: "B", top, mode, title, ctx, tune: o.tune, facts: F.filter((x) => x.n < stop) }));
    const on = new Set(d.used);
    const first = F.find((x) => !on.has(x.n));
    const size = F.filter((x) => on.has(x.n)).reduce((n, x) => n + (x.f || x.s).length + x.o.join("").length, 0);
    return { ...d, lost: { all: size, gone: 0, first: "" }, from: { a: F[0]?.n ?? o.a }, next: first ? { a: first.n, not: [...on, ...not].filter((n) => n > first.n) } : null, torn: false, half: false };
  }
  const grp = GRP.get(all) ?? groupsOf(all);
  GRP.set(all, grp);
  const L0 = all.filter(live);
  const has = kindsOf(L0, grp);
  const kind: Kind = o.kind && (o.kind === "a" || has[o.kind]) ? o.kind : has.auto;
  const L = pickKind(L0, grp, kind);
  let i0 = L.findIndex((r) => r.n >= Math.floor(o.a));
  if (i0 < 0) i0 = L.length;
  // 带小数的是从长表的中间起，带 ch 的是从长段的中间起，只对起点那一段有用
  const exact = L[i0]?.n === Math.floor(o.a);
  const [r0, ch] = exact ? [rowOf(o.a), o.ch ?? 0] : [0, 0];
  const gid = (r: PieceRow) => Math.floor(grp.get(r.n) ?? -1);
  if (!o.cont && !r0 && !ch) while (i0 > 0 && i0 < L.length && gid(L[i0]) >= 0 && gid(L[i0 - 1]) === gid(L[i0])) i0--;
  const rows = L.slice(i0);
  let carry = 0;
  if (rows[0] && (r0 || ch)) {
    const b = rows[0].body;
    const on = ch ? openMark(b.s, ch) : "";
    carry = on.length;
    rows[0] = { ...rows[0], body: { ...b, ...(b.g && r0 ? { g: [b.g[0], ...b.g.slice(r0)] } : {}), ...(ch ? { s: on + b.s.slice(ch) } : {}) } };
  }
  const from: Pos = rows[0] ? { a: rows[0].n + r0 / 1000, ...(ch ? { ch } : {}) } : { a: o.a };
  const blocks = toBlocks(rows, {}, grp);
  // 不是从大标题、小标题开始的，补上它属于哪一节，不然看不出在讲什么
  const up = rows[0] && !/^h[12]$/.test(rows[0].t) ? L.slice(0, i0).findLast((r) => /^h[12]$/.test(r.t)) : undefined;
  if (o.num !== "keep") renumber(blocks);
  // 宽松不补：一页就是一个文本框，顶上已经有资料名
  if (up && o.lay !== "E") blocks.unshift({ n: up.n, t: up.t as "h1" | "h2", s: up.body.s + "（续）", cr: true });
  // 标题底下那行小字写这张图在哪一章。太长的放不下，就还写“知识点整理”
  const ctx: Ctx = { ...o.ctx, chs: chsOf(L, rows[0]?.n ?? o.a) };
  const chap = L.slice(0, i0 + 1).findLast((r) => r.t === "h1")?.body.s.replace(/\[[^\]]*\]/g, "").trim() ?? "";
  const d = await queue(() => draw({ sty, lay: o.lay ?? "B", top, mode, title, ...(chap && chap.length <= 20 && chap !== title && { sub: chap }), ctx, tune: o.tune, blocks }));
  const { n, part } = d.laid!;
  const b = blocks[n];
  let next: Pos | null = null;
  if (b && part) {
    const mine = b.n === rows[0].n;
    next = part.rows ? { a: b.n + (mine && r0 ? r0 + part.rows - 1 : part.rows) / 1000 } : { a: b.n, ch: (mine ? ch - carry : 0) + part.chars! };
  } else if (b) next = { a: b.n };
  // 这张图管的那一截里，没放上去的。合进上一段的右括号不算
  const on = new Set(d.used);
  const lost: Lost = { all: rest(L, from) - rest(L, next), gone: 0, first: "" };
  for (const r of rows) {
    if (next && r.n >= Math.floor(next.a)) break;
    if (on.has(r.n) || /^[）)]。?$/.test(r.body.s)) continue;
    lost.gone += sizeFrom(r);
    lost.first ||= (r.body.s || (r.t === "img" ? "一张图" : "一张表")).slice(0, 16);
  }
  return { ...d, lost, from, next, torn: d.laid!.torn === 2, half: d.laid!.torn === 1, kind, has: { q: has.q, k: has.k } };
}
