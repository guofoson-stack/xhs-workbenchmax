import { CTRL, check, eyed, plain, polish, read, readQuiz, splitAnswer, squeeze, textOf, tidy, toLine, toLines, type Kind, type Line, type Piece, type Rich, type Shot } from "./blocks";
import { calm, garbled, isText, nonsense, put, rules, sizes, type Eye } from "./look";
import type { Pic } from "./ocr";
import type { Box, Char, Scan } from "./scan";

/**
 * 以前传的资料没留原文件，也能用新读法重新读：文字存着，每页的图和截下来的图也存着。
 *   文字不用再认，直接拿来重新分段、拆题；贴成图的文字、扫描的页、乱码的页，看存着的图补认。
 * 前后端都不依赖，方便单独测
 */
export interface Kept {
  page: number;
  t: Kind;
  body: Omit<Piece, "t" | "page" | "warn" | "off" | "cut" | "im"> & { im?: (Shot & { path?: string })[] };
  off: boolean;
  warn: string | null;
  /** 人改过的。更新读法时这一段原样留着 */
  edited?: boolean;
}
export interface Doc {
  pages: { page: number; w: number; h: number }[];
  pieces: Kept[];
  /** 一个字都没读到的页 */
  blank: number[];
  missing: string;
  total: number;
}
export interface Eyes {
  eye: Eye;
  /** 截下来的一张图 */
  shot(path: string): Promise<Pic | null>;
  /** 一整页，和放大了几倍 */
  page(n: number): Promise<{ pic: Pic; z: number } | null>;
  say(done: number, all: number): void;
}
export interface Again {
  kind: "note" | "quiz";
  pieces: Piece[];
  total: number;
  missing: string;
  blank: number[];
  ocr: number[];
}

/** 一段的内容：存着的那段，或者看图新认出来的一块 */
type Bit = { page: number; old?: Kept; seen?: Scan };

/** 带记号的一段文字还原成一行。各个字的位置用不上，只要前后次序对 */
function lineOf(s: string, page: number, box: Box, im?: Shot[]): Line[] {
  const cs: Rich[] = [];
  let mark = "";
  for (const [all, m, i] of s.replace(CTRL, "").matchAll(/\[(\/|[kgaw][du]?|[du])\]|\[i(\d+)\]|[^]/gu)) {
    if (m) {
      mark = m === "/" ? "" : m;
      continue;
    }
    const x = cs.length * 10;
    const img = i === undefined ? undefined : im?.[+i];
    if (i === undefined || img) cs.push({ c: i === undefined ? all : "\uFFFC", x, x1: x + 10, y: 0, size: 10, color: "#000000", math: false, mark: img ? "" : mark, tag: false, ...(img && { img }) });
  }
  if (!cs.some((c) => c.c.trim())) return [];
  return splitAnswer(toLine(page, cs)).map((l) => ({ ...l, page, box }));
}
/** 存着的一段是哪几行字：已经拆好的题还原成题干、选项、答案。带着记号 */
export function rowsOf(p: Pick<Kept, "body">): string[] {
  const { q, g, lab, s } = p.body;
  const rows = q
    ? [`${q.n}.${q.s}`, ...q.o.map((o, i) => `${"ABCDE"[i]}.${o}`), ...(q.a ? [`【答案】${q.a}。${q.e}`] : []), ...(q.x ? [`【拓展】${q.x}`] : [])]
    : g
      ? g.map((r) => r.map((c) => c ?? "").join("  "))
      : [(lab ? `【${lab}】` : "") + s];
  return rows.flatMap((r) => r.split("\n"));
}
/** 卷子里图的记号，和 public/flow/yati/paper.js 的 PIC 是同一个字 */
export const PIC = "\uFFFC";
/**
 * 存着的一段段还原成卷子的一行行。有图的地方留个记号，那道题就不会缺着图拿去用。
 * 单独成段的图（图形推理的图、材料里的图表）存下来了的，记号后面跟着它存在哪，这张图就能跟着题上图；
 * 夹在一行字中间的小图只留记号，那道题还是用不了
 */
export const paperLines = (pieces: Pick<Kept, "t" | "body" | "off">[], pic: string) =>
  pieces.flatMap((p) =>
    p.off ? [] : p.t === "img" ? [pic + (p.body.im?.[0]?.path ?? "")] : rowsOf(p).map((r) => r.replace(/\[i\d+\]/g, pic).replace(/\[(?:\/|[kgaw][du]?|[du])\]/g, ""))
        // 早先会把两道题的答案接成一段
        .flatMap((r) => r.split(/(?<=[。】）])(?=\d{1,3}\s*[.．、]\s*【(?:参考|正确)?答案】)/))
        .map((r) => r.trim()),
  ).filter(Boolean);

/** 拆成一行行，再和别的一起重新读 */
const linesOf = (p: Kept): Line[] => rowsOf(p).flatMap((r) => lineOf(r, p.page, p.body.box, p.body.im));
const seenLines = (p: Scan, n: number) => toLines(n, p.chars.map((c) => ({ ...c, mark: "", tag: false }))).flatMap(splitAnswer);

/** 早先“引号不成对”也提醒，现在不提了，旧资料上留着的一并去掉 */
const QUOTES = /^“” 不成对/;
/** 逐字对一遍，看有没有漏的 */
function lostOf(from: string, to: string) {
  const have = new Map<string, number>();
  for (const c of squeeze(from)) have.set(c, (have.get(c) ?? 0) + 1);
  for (const c of squeeze(to)) have.set(c, (have.get(c) ?? 0) - 1);
  return [...have].filter(([, v]) => v > 0).map(([c, v]) => c.repeat(v)).join("");
}

export async function reread(d: Doc, { eye, shot, page, say }: Eyes): Promise<Again> {
  const size = new Map(d.pages.map((p) => [p.page, p]));
  const chars = (l: Kept[]) => [...l.map((p) => textOf(p.body)).join("")].map((c) => ({ c }) as Char);
  const scan = (n: number, more: Partial<Scan>): Scan => ({ w: size.get(n)?.w ?? 595, h: size.get(n)?.h ?? 842, chars: [], fills: [], lines: [], imgs: [], draws: [], ...more });
  const on = (n: number) => d.pieces.filter((p) => p.page === n);

  // 整页都要看图认的：没有字的，和读出来是乱码的
  const wrong = nonsense([scan(0, { chars: chars(d.pieces) })]);
  const whole = d.pages.map((p) => p.page).filter((n) => d.blank.includes(n) || (wrong ? on(n).length > 0 : garbled(scan(n, { chars: chars(on(n)) }))));
  const pics = d.pieces.filter((p) => p.t === "img" && !p.off && !whole.includes(p.page) && p.body.im?.[0]?.path);
  const all = whole.length + pics.length;
  let done = 0;

  const paged = new Map<number, Scan>();
  for (const n of whole) {
    say(++done, all);
    const got = await page(n);
    const lines = got ? await eye(got.pic) : [];
    if (!got || !lines.length) continue;
    const { pic, z } = got;
    paged.set(n, scan(n, { chars: put(lines, (x, y) => [x / z, y / z], sizes(lines, 11)), lines: rules(pic, z) }));
  }
  const bits: Bit[] = [];
  const used = new Set<number>();
  /** 没有字的页，没有存着的段落能带出它来，按页码插进去 */
  const upTo = (n: number) => {
    for (const [k, s] of paged) if (k <= n && !used.has(k)) bits.push({ page: (used.add(k), k), seen: s });
  };
  for (const p of d.pieces) {
    upTo(p.page);
    if (paged.has(p.page)) continue;
    const path = pics.includes(p) ? p.body.im![0].path : "";
    if (path) {
      say(++done, all);
      const pic = await shot(path);
      const lines = pic ? await eye(pic, (l) => calm(l)) : [];
      if (pic && lines.length && isText(lines, pic)) {
        const b = p.body.box;
        const [kx, ky] = [(b.x1 - b.x0) / pic.w, (b.y1 - b.y0) / pic.h];
        const high = lines.map((l) => l.y1 - l.y0).sort((x, y) => x - y)[lines.length >> 1] * ky;
        bits.push({ page: p.page, old: p, seen: scan(p.page, { chars: put(lines, (x, y) => [b.x0 + x * kx, b.y0 + y * ky], () => high), seen: [b] }) });
        continue;
      }
    }
    bits.push({ page: p.page, old: p });
  }
  upTo(Infinity);

  const ocr = [...paged.keys()];
  const base = { ocr, blank: d.blank.filter((n) => !paged.has(n)) };
  const quiz = asQuiz(d, bits, scan);
  if (quiz) return { ...base, ...quiz };

  // 不是题库：原来的段落照旧，只把认出来的换进去
  const fixed = new Set<Piece>();
  const pieces = bits.flatMap<Piece>(({ page: n, old, seen }) => {
    if (seen) return read([seen]).pieces.map((p) => ({ ...p, page: n, ...(p.im && { im: p.im.map((x) => ({ ...x, page: n })) }) }));
    const { t, body, off, warn } = old!;
    const p: Piece = { ...body, t, page: n, s: body.s.replace(CTRL, ""), ...(off && { off }), ...(warn && !QUOTES.test(warn) && { warn }) };
    if (old!.edited) fixed.add(p);
    return [p];
  });
  // 没留原文件的，段落照旧，但标题、目录、图注这些只看字和位置就能定的，也按新读法理一遍。人改过的不动
  const xs = pieces.filter((p) => p.t === "p").map((p) => Math.round(p.box.x0));
  const left = [...new Set(xs)].map((x) => [x, xs.filter((v) => v === x).length]).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  polish(pieces, 11, left, (p) => fixed.has(p));
  const text = pieces.map(textOf).join("");
  return { ...base, kind: pieces.some((p) => p.t === "q") && pieces.every((p) => p.t !== "p") ? "quiz" : "note", pieces, total: Math.max(d.total, squeeze(text).length), missing: d.missing };
}

function asQuiz(d: Doc, bits: Bit[], scan: (n: number, more: Partial<Scan>) => Scan): Pick<Again, "kind" | "pieces" | "total" | "missing"> | null {
  const heads = new Map<Line, Kind>();
  const pages: Parameters<typeof readQuiz>[0] = Array.from({ length: Math.max(1, ...bits.map((b) => b.page)) }, () => []);
  let from = "";
  for (const { page: n, old, seen } of bits) {
    const to = pages[n - 1];
    if (seen) {
      for (const line of seenLines(seen, n)) {
        to.push({ y: 0, line });
        from += line.text;
      }
    } else if (old && !old.off) {
      if (old.t === "img") {
        to.push({ y: 0, img: old.body.box });
        continue;
      }
      for (const line of linesOf(old)) {
        to.push({ y: 0, line });
        from += line.text;
        // “1.”开头的短句以前会当成小标题，在题库里是题干
        if (/^h/.test(old.t) && !/^\d{1,3}\s*[.．、]/.test(line.text)) heads.set(line, old.t);
      }
    }
  }
  const r = readQuiz(pages, (l) => heads.has(l), (l) => heads.get(l) ?? "h3", Infinity, 10);
  if (!r) return null;
  const before = d.pieces.filter((p) => p.t === "q");
  // 以前拆出来的题更多，说明这样读不合适，不动它
  if (r.pieces.filter((p) => p.t === "q").length < before.length) return null;
  const same = (a: Box, b: Box) => Math.abs(a.x0 - b.x0) + Math.abs(a.y0 - b.y0) + Math.abs(a.x1 - b.x1) + Math.abs(a.y1 - b.y1) < 2;
  const eyes = new Map<number, Scan>();
  for (const { page: n, seen } of bits) if (seen) eyes.set(n, scan(n, { chars: [...(eyes.get(n)?.chars ?? []), ...seen.chars], seen: [...(eyes.get(n)?.seen ?? []), ...(seen.seen ?? [])] }));
  const shots = d.pieces.flatMap((p) => p.body.im ?? []);
  for (const p of r.pieces) {
    p.im = p.im?.map((x) => ({ ...shots.find((o) => o.page === x.page && same(o, x)), ...x }));
    if (!p.im) delete p.im;
    // 存着的图是去掉白边以后的，单独一张图的位置按原来那段的来
    const pic = p.t === "img" && d.pieces.find((o) => o.t === "img" && o.page === p.page && same(o.body.box, p.box));
    if (pic) p.im = pic.body.im;
    p.warn = [p.warn, eyes.has(p.page) && eyed(p, eyes.get(p.page)!)].filter(Boolean).join("。") || check(p);
    if (!p.warn) delete p.warn;
  }
  const to = r.pieces.map((p) => textOf(p) + plain(p.cut ?? "")).join("") + r.extra;
  const lost = lostOf(from, to).replace(/[.．、。:：]/g, "");
  // 原文写的“参考答案：”统一成“【答案】”，多出来的那几个字不算漏
  const spare = new Map<string, number>();
  for (const m of from.match(/(?:参考|正确)答案/g) ?? []) for (const c of m.slice(0, 2)) spare.set(c, (spare.get(c) ?? 0) + 1);
  const missing = [...lost].filter((c) => !spare.get(c) || !spare.set(c, spare.get(c)! - 1)).join("");
  return { kind: "quiz", pieces: r.pieces.map((p) => ({ ...p, s: tidy(p.s) })), total: squeeze(from).length, missing: d.missing + missing };
}
