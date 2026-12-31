"use client";
import type { ManBlock, ManQuiz, ManSub } from "@/lib/factoryTypes";
import type { PieceRow } from "@/lib/sourceTypes";
import { bare, groupsOf, openMark, toBlocks, toFact } from "./blocks";
import type { Ctx } from "./chrome";
import { canTop, type Den, type Sty, type Top } from "./meta";
import { draw, type Mark } from "./page";
import { queue } from "./row";

/**
 * 文字稿：一篇笔记的全部文字，先核对，再照着排成图（界面在 public/flow/man.js）。
 * 资料 → manOf 整理成一块一块的文字 → piecesFor 变回排版引擎认识的段 → pageOf 一张一张接着排。
 */

/* ---------- 资料变成文字稿 ---------- */
const OPT = /^[A-H][.、．]/;
const ANSWER = /^※?【?(?:正确|参考)?答案】?\s*[:：是为]?\s*([A-H](?:[、,，\s]?[A-H]){0,7})(?![A-Za-z])[。.，,、；;\s]*(?:※?【?(?:解析|详解)】?\s*[:：]?\s*)?/;
const NO = /^((?:\[[kgaw]\])?)\s*(\d{1,4})[.、．]\s*/;
/** 开头几个字（连标记）去掉，后面的标记照留 */
const dropHead = (s: string, n: number) => {
  let [i, c] = [0, 0];
  while (i < s.length && c < n) {
    const m = /^\[(?:\/|[kgaw][du]?|[du]|i\d+)\]/.exec(s.slice(i));
    if (m && !/^\[i/.test(m[0])) i += m[0].length;
    else (i += m ? m[0].length : 1), (c += m ? 0 : 1);
  }
  return (openMark(s, i) + s.slice(i)).replace(/^\[[kgaw]\]\[\/\]/, "");
};
const subOf = (p: PieceRow): ManSub => ({ t: p.t === "img" ? "img" : p.t === "tb" ? "tb" : "p", s: p.body.s || "", ...(p.body.im && { im: p.body.im }), ...(p.body.g && { g: p.body.g, w: p.body.w }), ...(p.body.cap && { cap: 1 as const }) });

/** 一道题占的几段并成一块：题干、选项、答案、解析。拆不清楚的返回空，照原样一段一段放 */
function quizOf(run: PieceRow[], tail: PieceRow[]): Omit<ManBlock, "i"> | null {
  const isO = (p: PieceRow) => p.t === "p" && !p.body.im && OPT.test(bare(p.body.s).trim());
  const [stem] = run;
  if (!stem || stem.t !== "p" || isO(stem)) return null;
  const o: string[] = [];
  for (const p of run.filter(isO))
    for (const x of p.body.s.split(/(?=(?:^|[\s\u3000])(?:\[[kgaw]\])?[A-H][.、．])/)) {
      const m = /^\s*(\[[kgaw]\])?\s*([A-H])[.、．]\s*/.exec(x);
      if (!m) {
        if (!x.trim()) continue;
        return null;
      }
      if (m[2] !== "ABCDEFGH"[o.length]) return null;
      o.push(((m[1] ?? "") + x.slice(m[0].length)).trim());
    }
  if (o.length < 2) return null;
  const mid = run.slice(1).filter((p) => !isO(p)).map(subOf);
  const no = NO.exec(stem.body.s);
  const q: ManQuiz = { o, a: "", e: "", x: "", ...(no && { no: no[2] }), ...(mid.length && { mid }) };
  const t0 = tail[0];
  let rest = tail;
  if (t0?.t === "p") {
    const text = bare(t0.body.s);
    const m = ANSWER.exec(text);
    if (m) q.a = m[1].replace(/[^A-H]/g, "");
    if (m || /^※?【?(解析|详解)】?/.test(text)) {
      q.e = dropHead(t0.body.s, m ? m[0].length : /^※?【?(解析|详解)】?\s*[:：]?\s*/.exec(text)![0].length).trim();
      if (t0.body.im) q.eim = t0.body.im;
      rest = tail.slice(1);
      // 答案一段、解析另起一段的，接在一起
      if (!q.e && rest[0]?.t === "p" && !rest[0].body.cap) {
        q.e = rest[0].body.s.replace(/^((?:\[[kgaw]\])?)※?【(解析|详解)】\s*[:：]?/, "$1").trim();
        if (rest[0].body.im) q.eim = rest[0].body.im;
        rest = rest.slice(1);
      }
    }
  }
  if (rest.length) q.end = rest.map(subOf);
  return { t: "q", s: no ? no[1] + stem.body.s.slice(no[0].length) : stem.body.s, q, ...(stem.body.im && { im: stem.body.im }) };
}

/** 一段的开头：序号、括号序号、圈号、选项、第几章 */
const HEAD = /^\s*(?:\d{1,4}\s*[.、．)）:：]|[（(][一二三四五六七八九十\d]{1,3}[）)]|[①-⑳●•◆■★▲※]|[A-Ha-h][.、．)）]|[一二三四五六七八九十]{1,3}[、.．]|第[一二三四五六七八九十百\d]{1,4}[章节编部篇讲]|[【〔]|(?:注|答|解析|答案)[:：])/;
type Row = PieceRow & { to?: number };
/** 整理前先收拾一遍：封面上的字不要，把一整行正文认成标题的改回正文，被拆成两段的一句话接起来 */
function mend(L: PieceRow[]): Row[] {
  const first = L[0]?.page;
  const front = L.filter((p) => p.page === first);
  const cover = front.length < 7 && front.length < L.length && front.every((p) => /^h/.test(p.t) && !HEAD.test(bare(p.body.s)));
  /** 机构的报名电话、群号这些，不是考试内容 */
  const ad = (p: PieceRow) => /^(p|h\d|tip)$/.test(p.t) && bare(p.body.s).length < 60 && /学员专用|报名专线|报名热线|咨询(?:电话|热线)|版权所有|翻印必究|400-?\d{3,4}-?\d{3,4}/.test(bare(p.body.s));
  const l: Row[] = (cover ? L.slice(front.length) : L).filter((p) => !ad(p)).map((p) => {
    const s = bare(p.body.s || "");
    const long = /^h[1-3]$/.test(p.t) && (s.length > 34 || /[，、；]$|[。；]/.test(s));
    const ring = /○(\[[kgaw]?u?\])?[1-9](?!\d)/.test(p.body.s || "") ? p.body.s.replace(/○(\[[kgaw]?u?\])?([1-9])(?!\d)/g, (_, m, n) => (m ?? "") + "①②③④⑤⑥⑦⑧⑨"[+n - 1]) : null;
    return long || ring ? { ...p, ...(long && { t: "p" as const }), body: { ...p.body, ...(ring && { s: ring }) } } : p;
  });
  const grp = groupsOf(l);
  // 正文右边到哪：一行顶到右边又没有句号，下一段又没有序号，就是同一句
  const xs = l.filter((p) => p.t === "p" && p.body.box).map((p) => p.body.box!.x1).sort((a, b) => a - b);
  const R = xs[Math.floor(xs.length * 0.9)] ?? 0;
  // 几行的一段，最后一行有没有顶到右边：照字数和字号算
  const hs = l.filter((p) => p.t === "p" && p.body.box).map((p) => p.body.box!.y1 - p.body.box!.y0).sort((a, b) => a - b);
  const fs = (hs[Math.floor(hs.length * 0.2)] ?? 12) * 0.93;
  const fullLast = (s: string, w: number) => {
    const n = ([...s].reduce((k, c) => k + (c.charCodeAt(0) < 256 ? 0.52 : 1), 0) * fs) / w;
    return n > 1.5 && Math.abs(n - Math.round(n)) < 0.08;
  };
  const out: Row[] = [];
  for (const p of l) {
    const a = out.at(-1);
    const [x, y] = [a?.body.box, p.body.box];
    const s = a && bare(a.body.s || "").trim();
    if (a && x && y && a.t === "p" && p.t === "p" && !grp.has(a.n) && !grp.has(p.n) && !a.body.cap && !p.body.cap && !(a.body.im && p.body.im) && s!.length > 12 && p.body.s && !/[。！？；：.!?;:”…]$/.test(s!) && !HEAD.test(bare(p.body.s))) {
      const h = Math.min(x.y1 - x.y0, y.y1 - y.y0);
      const one = x.y1 - x.y0 < h * 1.7;
      const near = p.page === a.page ? y.y0 > x.y0 && y.y0 - x.y1 < h * 1.6 : p.page === a.page + 1;
      const no = HEAD.test(s!);
      // 不带序号的一段，下一段反而往里缩的，是另起一段
      if (near && (one || p.page !== a.page || (/[\u4e00-\u9fff]$/.test(s!) && fullLast(s!, x.x1 - x.x0))) && x.x1 > R - h * 1.5 && (no || y.x0 < x.x0 + h * 0.8)) {
        const sp = /[A-Za-z,]$/.test(s!) && /^[A-Za-z]/.test(bare(p.body.s)) ? " " : "";
        out[out.length - 1] = { ...a, to: p.to ?? p.n, warn: a.warn ?? p.warn, body: { ...a.body, s: a.body.s + sp + p.body.s, box: y, ...(p.body.im && { im: p.body.im }) } };
        continue;
      }
    }
    out.push(p);
  }
  return out;
}

/** 一份资料整理成文字稿的一块一块。kind：q 只要题目，k 只要考点，a 全要；不给就自己看（题占八成以上的只要题目） */
export function manOf(rows: PieceRow[], kind?: "q" | "k" | "a"): { bl: Omit<ManBlock, "i">[]; heads: { n: number; s: string }[]; quiz: boolean } {
  const L = mend(rows.filter((p) => !p.off && p.t !== "h0"));
  const heads = (["h1", "h2"].map((t) => L.filter((p) => p.t === t)).find((l) => l.length > 1) ?? []).map((p) => ({ n: p.n, s: bare(p.body.s).trim() }));
  const grp = groupsOf(L);
  const len = (p: PieceRow) => (p.body.s || "").length + (p.body.g?.flat().join("").length ?? 0) + (p.body.q ? 60 : 0);
  const isQ = (p: PieceRow) => p.t === "q" || grp.has(p.n);
  const size = (f: (p: PieceRow) => boolean) => L.filter(f).reduce((n, p) => n + len(p), 0);
  const many = L.filter((p) => p.t === "q").length + new Set([...grp.values()].map(Math.floor)).size >= 10;
  const quiz = many && size(isQ) >= size((p) => !isQ(p) && !/^h/.test(p.t)) * 4;
  const want = kind ?? (quiz ? "q" : "a");
  const out: Omit<ManBlock, "i">[] = [];
  for (let i = 0; i < L.length; i++) {
    const p = L[i];
    const base = { og: [p.n, p.to ?? p.n] as [number, number], pg: p.page, ...(p.warn && { warn: p.warn }) };
    if (p.t === "q") {
      const q = p.body.q;
      if (q) out.push({ t: "q", s: q.s, q: { o: q.o, a: q.a, e: q.e || "", x: q.x || "", no: String(q.n) }, ...base, ...(p.body.im && { im: p.body.im }) });
      continue;
    }
    const g = grp.get(p.n);
    if (g != null) {
      let j = i;
      while (j + 1 < L.length && grp.has(L[j + 1].n) && Math.floor(grp.get(L[j + 1].n)!) === Math.floor(g)) j++;
      const run = L.slice(i, j + 1);
      const tail = run.filter((r) => grp.get(r.n)! % 1);
      const og: [number, number] = [p.n, L[j].n];
      const q = quizOf(run.filter((r) => !(grp.get(r.n)! % 1)), tail);
      const warn = run.find((r) => r.warn)?.warn;
      if (q) out.push({ ...q, og, pg: p.page, ...(warn && { warn }) });
      else {
        // 拆不清楚的题：一段一段照放，记住是一起的，不拆到两张图上
        const a = tail.map((r) => ANSWER.exec(bare(r.body.s || ""))?.[1]?.replace(/[^A-H]/g, "")).find(Boolean);
        for (const r of run) out.push({ ...subOf(r), t: r.t as ManBlock["t"], og: [r.n, r.n], pg: r.page, gp: p.n, ...(tail.includes(r) && { an: 1 as const }), ...(a && !tail.includes(r) && OPT.test(bare(r.body.s || "")) && { ra: a }), ...(r.warn && { warn: r.warn }) });
      }
      i = j;
      continue;
    }
    const last = out.at(-1);
    if (p.t === "p" && /^[）)]。?$/.test(p.body.s) && last?.t === "p") {
      last.s += p.body.s;
      last.og = [last.og![0], p.to ?? p.n];
      continue;
    }
    out.push({ ...subOf(p), t: p.t as ManBlock["t"], ...(p.body.lab && { lab: p.body.lab }), ...base });
  }
  const isBQ = (b: Omit<ManBlock, "i">) => b.t === "q" || b.gp != null;
  // 只要题目：标题下面有题的才留。只要考点：题全不要，底下空了的标题也不要
  const pick = want === "a" ? out : out.filter((b) => /^h[12]$/.test(b.t) || (want === "q" ? isBQ(b) : !isBQ(b) && b.t !== "ex"));
  const bl = want === "a" ? pick : pick.filter((b, i) => !/^h/.test(b.t) || !!pick.slice(i + 1).find((x) => !/^h/.test(x.t) || x.t <= b.t)?.t.match(/^(?!h)/));
  return { bl, heads, quiz: want === "q" || (kind == null && quiz) };
}

/* ---------- 文字稿变成排版用的段 ---------- */
/** 一段：n 是“第几块 × 64 + 块里第几样”，gp 是哪一组（一道题），小数 0.5 是答案和解析 */
export type ManPiece = PieceRow & { gp?: number; /** 接着上一张的：表格已经放了几行、段落已经放了几个字 */ row?: number; ch?: number; carry?: number };
export interface ManItem {
  b: ManBlock;
  /** 0 只标正确选项，1 带解析，2 带解析和拓展，3 速记（答案填回题干） */
  ex: number;
}
export const SUB = 64;
const strip = (s: string) => s.replace(/\[(?:\/|[kgaw])\]/g, "").replace(/\[[kgaw]([du])\]/g, "[$1]");
/** num：空是整篇连着编号，page 每张图从 1 编号，keep 沿用原来的 */
export function piecesFor(L: ManItem[], num = ""): ManPiece[] {
  let no = 0;
  const out: ManPiece[] = [];
  const put = (i: number, k: number, t: PieceRow["t"], body: Omit<PieceRow["body"], "box">, gp?: number) => out.push({ n: i * SUB + k, page: 0, t, body: body as PieceRow["body"], edited: false, off: false, warn: null, ...(gp != null && { gp }) });
  const subs = (i: number, k: number, l: ManSub[] | undefined, gp: number) => l?.slice(0, 14).forEach((x, j) => put(i, k + j, x.t, { s: x.s, ...(x.im && { im: x.im }), ...(x.g && { g: x.g, w: x.w }), ...(x.cap && { cap: true }) }, gp));
  for (const { b, ex } of L) {
    if (b.t === "q" && b.q) {
      const { q } = b;
      no++;
      const n = num === "keep" ? q.no || no : no;
      if (ex === 3 && !b.im) {
        // 速记：答案能填回题干的，填进去标红，一条一行
        const f = toFact({ n: 0, page: 0, t: "q", off: false, edited: false, warn: null, body: { s: "", q: { n: 0, s: b.s, o: q.o, a: q.a, e: "", x: "" } } } as PieceRow);
        if (f?.f) {
          put(b.i, 0, "p", { s: `${n}. ${f.d ? f.ym + f.d + "，" : ""}${f.f}` }, b.i);
          continue;
        }
      }
      put(b.i, 0, "p", { s: `${n}. ${b.s}`, ...(b.im && { im: b.im }) }, b.i);
      subs(b.i, 1, q.mid, b.i);
      q.o.forEach((o, k) => {
        const l = "ABCDEFGH"[k];
        put(b.i, 16 + k, "p", { s: q.a.includes(l) ? `[k]${l}. ${strip(o)}[/]` : `${l}. ${o}` }, b.i);
      });
      if (ex === 1 || ex === 2) {
        put(b.i, 32, "p", { s: q.a || q.e ? `${q.a ? `[k]【答案】${q.a}[/]　` : ""}${q.e ? `[g]【解析】[/]${q.e}` : ""}` : "", ...(q.eim && { im: q.eim }) }, b.i + 0.5);
        subs(b.i, 33, q.end, b.i + 0.5);
        if (ex === 2 && q.x) put(b.i, 48, "p", { s: `[g]【拓展】[/]${q.x}` }, b.i + 0.5);
      }
      continue;
    }
    if (b.an && !ex) continue;
    const s = b.ra && !ex && b.ra.includes(bare(b.s).trim()[0]) ? `[k]${strip(b.s)}[/]` : b.s;
    put(b.i, 0, b.t as PieceRow["t"], { s, ...(b.lab && { lab: b.lab }), ...(b.g && { g: b.g, w: b.w }), ...(b.im && { im: b.im }), ...(b.cap && { cap: true }) }, b.gp != null ? -1 - b.gp - (b.an ? 0.5 : 0) : undefined);
  }
  return out.filter((p) => p.body.s?.trim() || p.body.g || p.body.im);
}

/* ---------- 排图 ---------- */
export interface ManAsk {
  sty: Sty;
  top?: Top;
  den: Den;
  title: string;
  ctx: Ctx;
  tune?: { k?: string };
  num?: string;
  /** 每一章从第几块起。标题底下那行小字、平7 右边的标签用 */
  chs?: { i: number; s: string }[];
  /** 这一张在第几章（pagesOf 算好的） */
  at?: number;
}
export interface ManPage {
  html: string;
  ink: Mark[];
  used: number[];
  /** 正文里空了百分之几 */
  gap: number;
  /** 底下还空多少像素 */
  left: number;
  /** 下一张从哪里接着排，空是排完了 */
  next: ManPiece[] | null;
  /** 真放上去的有几段；最后一段只放了一截的是 cut */
  n: number;
  cut?: { n: number };
  /** 一道题的题和解析分在两张图上 */
  half: boolean;
  /** 一道题被拆开了（比一整张图还长才会） */
  torn: boolean;
  /** 排这张图看过后面多少段：这些段不变，结果就不变 */
  dep: number;
  id: string;
}
const hash = (s: string) => {
  let [a, b] = [7, 11];
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = (a * 31 + c) | 0;
    b = (b * 131 + c) | 0;
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
};
const subOfAsk = (o: ManAsk) => {
  const s = o.chs?.[o.at ?? -1]?.s ?? "";
  return s && s.length <= 20 && s !== o.title ? s : "";
};
/** 一张表最多看前 60 行，一张图放不下更多 */
const ROWS = 60;
const LOOK = 110;
const store = new Map<string, ManPage[]>();
const PAGES = new Map<string, number>();
const keyOf = (l: ManPiece[], n: number) => hash(JSON.stringify(l.slice(0, n).map((p) => [p.n, p.t, p.gp ?? "", p.ch ?? 0, p.row ?? 0, p.body])) + (n >= l.length ? "|end" : ""));
const askKey = (o: ManAsk) => hash(JSON.stringify([o.sty, canTop(o.sty) ? o.top : "", o.den, o.title, { ...o.ctx, day: "" }, o.tune?.k, o.num === "page", subOfAsk(o), o.sty === "H7" ? [o.chs, o.at] : 0]));

/** 从 rest 开头起排满一张。文字和样式都没变的直接用上次排好的 */
export async function pageOf(rest: ManPiece[], o: ManAsk): Promise<ManPage> {
  const ak = askKey(o) + (rest[0]?.n ?? "") + "." + (rest[0]?.ch ?? 0) + "." + (rest[0]?.row ?? 0);
  const had = store.get(ak)?.find((p) => p.id === ak + keyOf(rest, p.dep));
  if (had) return again(had, rest);
  const look = rest.slice(0, LOOK).map((p) => (p.body.g && p.body.g.length > ROWS ? { ...p, body: { ...p.body, g: p.body.g.slice(0, ROWS) } } : p));
  // 每张图从 1 编号：只动每道题题干最前面的序号
  if (o.num === "page") {
    let k = 0;
    look.forEach((p, i) => {
      if (p.gp != null && p.gp >= 0 && p.n % SUB === 0 && !p.ch) look[i] = { ...p, body: { ...p.body, s: p.body.s.replace(/^\d+\./, `${++k}.`) } };
    });
  }
  const grp = new Map(look.flatMap((p) => (p.gp == null ? [] : [[p.n, p.gp < 0 ? 1e7 - p.gp : p.gp] as [number, number]])));
  const blocks = toBlocks(look, {}, grp);
  const heads = o.chs ?? [];
  const sub = subOfAsk(o);
  const d = await queue(() =>
    draw({ sty: o.sty, lay: "N", den: o.den, top: canTop(o.sty) ? (o.top ?? "") : "", mode: "F", title: o.title, sub: sub || (look.every((p) => p.gp != null || /^h/.test(p.t)) ? "选择题精选" : "知识点整理"), ctx: { ...o.ctx, ...(o.sty === "H7" && heads.length > 1 && { chs: { list: heads.map((h) => h.s), at: Math.max(0, o.at ?? 0) } }) }, tune: o.tune, blocks }),
  );
  const { n, part, torn } = d.laid!;
  const b = blocks[n];
  const i = b ? look.findIndex((p) => p.n === b.n) : look.length;
  // 看过的：排下的，加上第一样没排下的那一整组，再多看一段
  let dep = Math.min(rest.length, i + 1);
  while (dep < look.length && look[dep].gp != null && Math.floor(look[dep].gp!) === Math.floor(look[dep - 1].gp ?? NaN)) dep++;
  dep = Math.min(rest.length, dep + 1);
  const bdh = d.box ?? 1440;
  const p: ManPage = { html: d.html, ink: d.ink, used: d.used, left: d.left, gap: Math.round((d.left / bdh) * 100), n: i, next: null, half: torn === 1, torn: torn === 2, dep, id: "" };
  if (b && part) p.cut = part.rows ? { n: part.rows - 1 } : { n: part.chars! };
  const res = again(p, rest);
  p.id = ak + keyOf(rest, dep);
  store.set(ak, [p, ...(store.get(ak) ?? [])].slice(0, 6));
  PAGES.set(ak, 1);
  if (PAGES.size > 400) {
    const old = PAGES.keys().next().value!;
    PAGES.delete(old);
    store.delete(old);
  }
  return { ...res, id: p.id };
}
/** 照排好的结果，算出下一张从哪里起 */
function again(p: ManPage, rest: ManPiece[]): ManPage {
  const r = rest[p.n];
  if (!r) return { ...p, next: null };
  const after = rest.slice(p.n + 1);
  if (!p.cut) return { ...p, next: [r, ...after] };
  const { g, s } = r.body;
  if (g) return { ...p, next: [{ ...r, row: (r.row ?? 0) + p.cut.n, body: { ...r.body, g: [g[0], ...g.slice(p.cut.n + 1)] } }, ...after] };
  const on = openMark(s, p.cut.n);
  return { ...p, next: [{ ...r, ch: (r.ch ?? 0) + p.cut.n - (r.carry ?? 0), carry: on.length, body: { ...r.body, s: on + s.slice(p.cut.n) } }, ...after] };
}

/** at 是这张图从第几章起 */
export type Placed = ManPage & { rest: ManPiece[]; at: number };
/** 接着排，最多排 max 张 */
export async function pagesOf(rest: ManPiece[], o: ManAsk, max = 99, stop?: () => boolean): Promise<Placed[]> {
  const out: Placed[] = [];
  // 每一章从第几段起，这一张的开头落在哪一章
  const pos = (o.chs ?? []).map((c) => rest.findIndex((p) => Math.floor(p.n / SUB) === c.i));
  let r: ManPiece[] | null = rest;
  while (r?.length && out.length < max) {
    if (stop?.()) return out;
    const from = rest.length - r.length;
    const at = pos.findLastIndex((x) => x >= 0 && x <= from);
    const p: ManPage = await pageOf(r, { ...o, at });
    out.push({ ...p, rest: r, at });
    r = p.next;
  }
  return out;
}

/**
 * 按张数取内容：have 是已经有的，more 是后面还能取的，排满 n 张为止。
 * 题目放不下时，往后找一道放得下的补上（只从 more 里找）。最后一块没放完整的不要，留给下一篇。
 */
export async function takeFor(have: ManItem[], more: ManItem[], n: number, o: ManAsk): Promise<{ ids: number[]; pages: number; full: boolean }> {
  const cand = new Set(more.map((x) => x.b.i));
  const all = [...have, ...more];
  const by = new Map(all.map((x) => [x.b.i, x]));
  // 序号先随便编，取完会重新编。宽度只差一点
  let order = all.map((x) => x.b.i);
  const P = (ids: number[]) => piecesFor(ids.map((i) => by.get(i)!), o.num);
  const idOf = (p: ManPiece) => Math.floor(p.n / SUB);
  // 这张图的开头落在哪一章：标题底下那行小字占地方，不算进去会差几行
  const seat = new Map(order.map((i, k) => [i, k]));
  const pos = (o.chs ?? []).map((c) => seat.get(c.i) ?? -1);
  const inCh = (r: ManPiece[]): ManAsk => ({ ...o, at: pos.findLastIndex((x) => x >= 0 && x <= (seat.get(idOf(r[0])) ?? 0)) });
  let rest: ManPiece[] | null = P(order.slice(0, 400));
  const kept: number[] = [];
  let pages = 0;
  while (rest?.length && pages < n) {
    const oo = inCh(rest);
    let d: ManPage = await pageOf(rest, oo);
    let on: number[] = [...new Set(rest.slice(0, d.n).map(idOf))];
    const nx = d.next?.[0];
    // 这张还空着两行以上，下一块是一道题：往后十道里找放得下的
    if (nx && nx.gp != null && nx.n % SUB === 0 && !nx.ch && cand.has(idOf(nx)) && by.get(idOf(nx))!.b.t === "q" && on.length) {
      const base = rest.slice(0, d.n);
      let tries = 0;
      let mine = base;
      const later: number[] = [...new Set(d.next!.map(idOf))].filter((i) => cand.has(i)).slice(1, 13);
      for (const i of later) {
        if (d.left < 130 || tries++ > 10) break;
        const x = by.get(i)!;
        if (x.b.t !== "q") break;
        const add = [...mine, ...P([i])];
        const d2 = await pageOf(add, oo);
        if (d2.next) continue;
        d = { ...d2, next: rest.slice(base.length).filter((p) => !add.includes(p) && !add.some((q) => q.n === p.n)) };
        mine = add;
        on = [...on, i];
      }
    }
    pages++;
    const here: ManPiece[] = rest;
    kept.push(...on);
    rest = d.next?.length ? d.next : null;
    // 最后一张断在一块中间：这一块不要了，留给下一篇。只有这样会空出四成以上的，才照放得下的那一截收住（表格按整行，段落按整句）
    if (pages === n && rest && d.cut) {
      const i = idOf(rest[0]);
      const { b } = by.get(i)!;
      const without = d.n ? await pageOf(here.slice(0, d.n), oo) : null;
      if ((!without || without.gap > 40) && (b.t === "p" || b.t === "tb")) {
        b.was = { s: b.s, ...(b.g && { g: b.g }) };
        if (rest[0].row) b.g = b.g!.slice(0, rest[0].row + 1);
        else if (rest[0].ch) b.s = b.s.slice(0, rest[0].ch) + (openMark(b.s, rest[0].ch) ? "[/]" : "");
        b.cut = 1;
        kept.push(i);
      }
    }
  }
  order = [...new Set(kept)];
  while (order.length && /^(h|ex)/.test(by.get(order.at(-1)!)!.b.t) && cand.has(order.at(-1)!)) order.pop();
  // 再整个排一遍核对张数。多出来的从最后去掉
  for (let k = 0; k < 12 && order.length > 1; k++) {
    if ((await pagesOf(P(order), o, n + 1)).length <= n) break;
    order.pop();
    while (order.length > 1 && /^(h|ex)/.test(by.get(order.at(-1)!)!.b.t)) order.pop();
  }
  return { ids: order, pages, full: pages >= n };
}
