import { ANS, ANSWER, JUDGE, isSection, judgeOf, keepGap, keysOf, noAds, saidOf } from "./quiz";
import type { Box, Char, Fill, Scan } from "./scan";
import { twice } from "./twice";

/**
 * 第二步：把字、色块、线拼回标题、段落、表格、图和题目。只重新分段，不改字。
 *
 * 文字里的记号（一段一段的，不会套在一起）：
 *   [k]红字或下划线[/]  [g]其他颜色[/]  [a]暖色底[/]  [w]冷色底[/]  再加 d 是下标、u 是上标，比如 [kd]2[/]
 *   [i0] 是夹在字里的小图（分式、根号这类读不成字的，照原样截下来），对应 im[0]
 */
export type Kind = "h0" | "h1" | "h2" | "h3" | "ex" | "p" | "tip" | "tb" | "img" | "q";

export interface Shot extends Box {
  page: number;
}
export interface Quiz {
  n: number;
  s: string;
  o: string[];
  a: string;
  e: string;
  x: string;
}
export interface Piece {
  t: Kind;
  page: number;
  box: Box;
  s: string;
  /** 提示、口诀这类小标签 */
  lab?: string;
  /** 表格：g[行][列]，null 是被左边格子并掉的；w 是每列宽度的百分比 */
  g?: (string | null)[][];
  w?: number[];
  q?: Quiz;
  im?: Shot[];
  /** 要人留意的地方 */
  warn?: string;
  /** 目录、颜色说明这类，默认不拿去做图 */
  off?: boolean;
  /** 图注：跟着上面那张图走，小字居中 */
  cap?: boolean;
  /** 去掉的广告，对字数的时候要算上 */
  cut?: string;
}
export interface Read {
  kind: "note" | "quiz";
  pieces: Piece[];
  /** 原文字数（不算页眉页脚）和没放进内容里的字 */
  total: number;
  missing: string;
  /** 一个字都没有的页，多半是扫描的图 */
  blank: number[];
}

const IMG = "\uFFFC";
/** 答案一条一条列着的：63．【答案】C */
const KEYED = /^\d{1,3}\s*[.．、]\s*【(?:参考|正确)?答案】/;
const MARK = /^(\d+[.、．]|[（(]\d+[)）]|[①-⑳]|[A-E][.、．]|【|※|◆|★|[（(][一二三四五六七八九十]+[）)]|[一二三四五六七八九十]+、|高频考点|随笔练习|正确答案)/;
const OPTION = /^[A-E][.、．]/;
const END = /[。：；？！:;?!）)]$/;
const EX = /^(随笔|随堂|课后|课堂|巩固|真题|强化)?(练习|演练)题?$/;

export const plain = (s: string) => s.replace(/\[\/?[kgaw]?[du]?\]/g, "").replace(/\[i\d+\]/g, "");
/** 有的 PDF 里夹着看不见的控制符，印出来是个方框 */
export const CTRL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
export const squeeze = (s: string) => s.replace(/\s/g, "").replace(CTRL, "");
/** 只去掉中文旁边多余的空格 */
export const tidy = (s: string) => {
  const M = "(?:\\[\\/?[kgaw]?[du]?\\])*";
  return s
    .replace(/[ \t\u00A0]+/g, " ")
    // 英文句子里标点后面的空格留着
    .replace(new RegExp(`(^|[^A-Za-z0-9.,%;:?!)'])(${M}) (?=\\S)`, "g"), "$1$2")
    .replace(new RegExp(`([;:?!)'])(${M}) (?!${M}[A-Za-z])`, "g"), "$1$2")
    .replace(new RegExp(` (?=${M}(?:[^A-Za-z0-9\\[(]|$))`, "g"), "")
    .trim();
};

/* ---------- 颜色 ---------- */
const hsl = (hex: string) => {
  const m = /^#([\da-f]{6})$/i.exec(hex);
  if (!m) return { h: 0, s: 0, l: 0 };
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
  const hi = Math.max(r, g, b);
  const lo = Math.min(r, g, b);
  const d = hi - lo;
  const h = !d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: d, l: (hi + lo) / 2 };
};
const isRed = (h: number) => h < 18 || h > 340;
const inkOf = (hex: string) => {
  const { h, s } = hsl(hex);
  return s < 0.13 ? "" : isRed(h) ? "k" : "g";
};

/* ---------- 小工具 ---------- */
const mid = (b: Box) => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });
const inside = (x: number, y: number, b: Box, p = 0.6) => x >= b.x0 - p && x <= b.x1 + p && y >= b.y0 - p && y <= b.y1 + p;
const join = (a: Box, b: Box): Box => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
const near = (a: Box, b: Box, dx: number, dy: number) => a.x0 - dx <= b.x1 && b.x0 - dx <= a.x1 && a.y0 - dy <= b.y1 && b.y0 - dy <= a.y1;
const only = ({ x0, y0, x1, y1 }: Box): Box => ({ x0, y0, x1, y1 });
const charBox = (c: Char): Box => ({ x0: c.x, y0: c.y - c.size * 0.88, x1: c.x1, y1: c.y + c.size * 0.2 });

/** 挨着的并成一堆 */
function clusters<T extends Box>(list: T[], touch: (a: T, b: T) => boolean): T[][] {
  const id = list.map((_, i) => i);
  const root = (i: number): number => (id[i] === i ? i : (id[i] = root(id[i])));
  for (let i = 0; i < list.length; i++) for (let k = 0; k < i; k++) if (root(i) !== root(k) && touch(list[i], list[k])) id[root(i)] = root(k);
  const out = new Map<number, T[]>();
  list.forEach((x, i) => out.set(root(i), [...(out.get(root(i)) ?? []), x]));
  return [...out.values()];
}
/** 差不多的数并成一个 */
const levels = (v: number[], gap = 3) => [...v].sort((a, b) => a - b).reduce<number[]>((o, x) => (o.length && x - o[o.length - 1] < gap ? o : [...o, x]), []);

/** 出现最多的字号 */
function bodySize(chars: Char[]) {
  const n = new Map<number, number>();
  for (const c of chars) if (c.c.trim()) n.set(Math.round(c.size * 2) / 2, (n.get(Math.round(c.size * 2) / 2) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 12;
}

/* ---------- 一行字 ---------- */
export interface Rich extends Char {
  mark: string;
  /** 小标签（提示、口诀）里的字 */
  tag: boolean;
  /** 是小图时，图的位置 */
  img?: Box;
}
export interface Line {
  page: number;
  y: number;
  size: number;
  box: Box;
  cs: Rich[];
  text: string;
  /** 分栏的页：这一栏的左边和右边在哪 */
  left?: number;
  full?: number;
}

export function toLine(page: number, cs: Rich[]): Line {
  cs.sort((a, b) => a.x - b.x);
  const real = cs.filter((c) => c.c.trim());
  const body = real.filter((c) => !c.img);
  const size = Math.max(...(body.length ? body : real).map((c) => c.size));
  const big = body.filter((c) => c.size > size * 0.8);
  const ys = (big.length ? big : real).map((c) => c.y).sort((a, b) => a - b);
  const y = ys[ys.length >> 1];
  for (const c of body) if (c.size < size * 0.82 && Math.abs(c.y - y) > size * 0.06) c.mark = (c.mark || "") + (c.y > y ? "d" : "u");
  // 隔得远又没有空格的，补一个空格
  const out: Rich[] = [];
  for (const c of cs) {
    const p = out[out.length - 1];
    const gap = p && p.c.trim() && c.c.trim() ? c.x - p.x1 : 0;
    // 英文单词之间常常只隔开一点，没有真的空格
    const word = gap > size * 0.16 && !c.img && (/[A-Za-z]/.test(c.c) ? /[A-Za-z,.;:?!)'’”]/ : /\d/.test(c.c) ? /[a-z]/ : /$^/).test(p!.c) && !p!.img && !c.math && !p!.math;
    if (gap > size * 0.9 || word) out.push({ ...c, c: gap > size * 0.9 ? "\u3000" : " ", x: p!.x1, x1: c.x, mark: "", img: undefined });
    out.push(c);
  }
  return { page, y, size, box: real.map((c) => c.img ?? charBox(c)).reduce(join), cs: wideGaps(out, size), text: out.map((c) => (c.img ? "" : c.c)).join("").trim() };
}
const HAN = /[\u4e00-\u9fff]/;
/**
 * 两个词中间用空格隔得很开的（填空题一个选项里的两个词：“循环性   殚精竭虑”），收成一个全角空格留着，不然两个词会连成一串。
 * 一个字一个空的是排版撑开的，两边不是汉字的多半是对齐用的，这些照旧不留
 */
function wideGaps(cs: Rich[], size: number): Rich[] {
  const blank = (c?: Rich) => !!c && !c.img && !c.c.trim() && c.c !== "\u3000";
  const word = (c?: Rich) => !!c && !c.img && HAN.test(c.c);
  const out: Rich[] = [];
  for (let i = 0; i < cs.length; i++) {
    if (!blank(cs[i])) {
      out.push(cs[i]);
      continue;
    }
    let j = i;
    while (blank(cs[j])) j++;
    const [p, n] = [out[out.length - 1], cs[j]];
    if (word(p) && word(n) && word(out[out.length - 2]) && word(cs[j + 1]) && n.x - p.x1 > size * 0.9) out.push({ ...cs[i], c: "\u3000", x: p.x1, x1: n.x, mark: "", img: undefined });
    else out.push(...cs.slice(i, j));
    i = j - 1;
  }
  return out;
}

/** 像不像图注：“图1 …”肯定是（sure）；两三个字、不带标点的可能是（short），还要看它是不是紧贴着图；别的短句要看位置（far） */
export const capLike = (t: string) => (t.length > 30 || /[。；？?！!]/.test(t) ? "" : /^图\s*[\d一二三四五六七八九十]+/.test(t) ? "sure" : t.length <= 8 && !/[，、：:,.．\d]/.test(t) ? "short" : "far");
/** 标题开头的装饰符号 */
const DECOR = /^[\s▌▍▎▏▐█■□▪▫◆◇♦❖▶►▷➤]+/;

/** 按基线分行。小字（上标、下标）归到旁边那一行 */
export function toLines(page: number, chars: Rich[]): Line[] {
  const rows: { y: number; cs: Rich[] }[] = [];
  const size = bodySize(chars.filter((c) => !c.img));
  const real = chars.filter((c) => c.c.trim() || c.img);
  const small = (c: Rich) => !!c.img || c.size < size * 0.82;
  for (const c of real.filter((c) => !small(c)).sort((a, b) => a.y - b.y)) {
    const r = rows[rows.length - 1];
    if (r && c.y - r.y < Math.min(4, size * 0.35)) r.cs.push(c);
    else rows.push({ y: c.y, cs: [c] });
  }
  const main = rows.length;
  for (const c of real.filter(small).sort((a, b) => a.y - b.y)) {
    let best: (typeof rows)[number] | null = null;
    let gap = Infinity;
    for (const [i, r] of rows.entries()) {
      const d = Math.abs(r.y - c.y);
      const room = c.img ? Math.max(size * 0.7, (c.img.y1 - c.img.y0) / 2 + 2) : i < main ? size * 0.6 : 2;
      if (d < room && d < gap && (c.img || r.cs.some((o) => c.x - o.x1 < size * 2.5 && o.x - c.x1 < size * 2.5))) [best, gap] = [r, d];
    }
    if (best) best.cs.push(c);
    else rows.push({ y: c.y, cs: [c] });
  }
  // 空格放回它左边那个字的行里
  const blanks = chars.filter((c) => !c.c.trim() && !c.img);
  for (const c of blanks) {
    const r = rows.find((r) => Math.abs(r.y - c.y) < 4 && r.cs.some((o) => o.x1 <= c.x + 1) && r.cs.some((o) => o.x >= c.x1 - 1));
    if (r) r.cs.push(c);
  }
  return rows.map((r) => toLine(page, r.cs)).sort((a, b) => a.y - b.y);
}

/** 一行里隔开写的选项拆成几段：A.20      B.18 */
function splitOptions(l: Line): Line[] {
  const cuts: number[] = [];
  l.cs.forEach((c, i) => {
    if (!i || !/[A-E]/.test(c.c)) return;
    let k = i - 1;
    while (k > 0 && !l.cs[k].c.trim()) k--;
    if (c.x - l.cs[k].x1 > l.size * 0.9 && OPTION.test(l.cs.slice(i, i + 3).map((x) => x.c).join(""))) cuts.push(i);
  });
  if (!cuts.length || (!OPTION.test(l.text) && !/[）)？?：:]$/.test(l.cs.slice(0, cuts[0]).map((c) => c.c).join("").trim()))) return [l];
  return [0, ...cuts].map((a, i) => toLine(l.page, l.cs.slice(a, cuts[i] ?? undefined).filter((c, k, all) => c.c !== "\u3000" || k < all.length - 1)));
}

/** 答案后面紧跟着下一题的拆开：参考答案：A 7.9月3日…… */
export function splitAnswer(l: Line): Line[] {
  const m = new RegExp(`${ANS}\\s*[A-E]{1,5}[。.．]?\\s*(?=\\d{1,3}[.．、][^\\s\\d]|\\d{1,3}[.．、]\\d{1,4}[月年日])`).exec(l.cs.map((c) => c.c).join(""));
  if (!m) return [l];
  const k = m.index + m[0].length;
  return [toLine(l.page, l.cs.slice(0, k)), toLine(l.page, l.cs.slice(k))];
}

/* ---------- 拼成带记号的文字 ---------- */
class Text {
  s = "";
  im: Shot[] = [];
  private cur = "";
  constructor(im?: Shot[]) {
    if (im) this.im = im;
  }
  add(cs: Rich[], page: number, flat = false) {
    for (const c of cs) {
      if (c.img) {
        this.mark("");
        this.s += `[i${this.im.push({ ...only(c.img), page }) - 1}]`;
        continue;
      }
      this.mark(!c.c.trim() ? this.cur : flat ? c.mark.replace(/[kgaw]/g, "") : c.mark);
      this.s += c.c.replace(CTRL, "");
    }
    return this;
  }
  raw(s: string) {
    this.mark("");
    this.s += s;
  }
  private mark(m: string) {
    if (m === this.cur) return;
    if (this.cur) this.s += "[/]";
    if (m) this.s += `[${m}]`;
    this.cur = m;
  }
  end() {
    this.mark("");
    return tidy(this.s.replace(/\[([kgaw]?[du]?)\](\s*)\[\/\]/g, "$2"));
  }
}

/* ---------- 表格 ---------- */
interface Table {
  box: Box;
  xs: number[];
  ys: number[];
  /** 这一格右边、下边有没有线 */
  right: (r: number, c: number) => boolean;
}
function tables(p: Scan): { tables: Table[]; rest: Box[] } {
  // 贴着纸边的长线是整页的边框，不是表格
  const edge = (l: Box) => l.y1 - l.y0 > p.h * 0.8 && (l.x0 < p.w * 0.06 || l.x1 > p.w * 0.94);
  const seg = p.lines.filter((l) => l.x1 - l.x0 < p.w * 0.97 && !edge(l));
  const wide = (l: Box) => l.x1 - l.x0 >= l.y1 - l.y0;
  const out: Table[] = [];
  const rest: Box[] = [];
  for (const g of clusters(seg, (a, b) => near(a, b, 1.6, 1.6))) {
    const v = g.filter((l) => !wide(l) && l.y1 - l.y0 > 5);
    const h = g.filter((l) => wide(l) && l.x1 - l.x0 > 5);
    const xs = levels(v.map((l) => (l.x0 + l.x1) / 2));
    const ys = levels(h.map((l) => (l.y0 + l.y1) / 2));
    if (xs.length < 2 || ys.length < 2 || (xs.length - 1) * (ys.length - 1) < 2) {
      rest.push(...g);
      continue;
    }
    out.push({
      box: { x0: xs[0], y0: ys[0], x1: xs[xs.length - 1], y1: ys[ys.length - 1] },
      xs,
      ys,
      right: (r, c) => {
        const y = (ys[r] + ys[r + 1]) / 2;
        return v.some((l) => Math.abs((l.x0 + l.x1) / 2 - xs[c + 1]) < 3 && l.y0 - 1 <= y && l.y1 + 1 >= y);
      },
    });
  }
  return { tables: out, rest };
}

/* ---------- 每一页 ---------- */
type Item = { y: number; line?: Line; table?: { t: Table; cells: Rich[][][] }; img?: Box };

/** 页眉页脚：在最上最下，而且好几页都有，或者只是页码 */
function furniture(pages: Scan[]) {
  const key = (l: Line) => squeeze(l.text).replace(/\d+/g, "#");
  const edge = pages.map((p, n) => {
    const cs = p.chars.filter((c) => c.y < p.h * 0.075 || c.y > p.h * 0.925).map((c) => ({ ...c, mark: "", tag: false }));
    return cs.length ? toLines(n, cs).filter((l) => l.text) : [];
  });
  const seen = new Map<string, number>();
  for (const l of edge) for (const k of new Set(l.map(key))) seen.set(k, (seen.get(k) ?? 0) + 1);
  return edge.map((l) => l.filter((x) => /^[-—–\s·第页共/\d]+$/.test(x.text) || (seen.get(key(x)) ?? 0) >= Math.min(3, pages.length)).map((x) => x.box));
}


/** 平着写的浅色水印：好几页同一个位置都是同一个字，颜色又很浅 */
function unmark(pages: Scan[]): Scan[] {
  const pale = (c: Char) => {
    const { l } = hsl(c.color);
    return l > 0.62 && l < 0.985;
  };
  const key = (c: Char) => `${c.c}|${Math.round(c.x / 3)}|${Math.round(c.y / 3)}`;
  const seen = new Map<string, number>();
  for (const p of pages) for (const k of new Set(p.chars.filter((c) => c.c.trim() && pale(c)).map(key))) seen.set(k, (seen.get(k) ?? 0) + 1);
  const many = Math.max(3, pages.length * 0.5);
  if (![...seen.values()].some((n) => n >= many)) return pages;
  return pages.map((p) => ({ ...p, chars: p.chars.filter((c) => !pale(c) || (seen.get(key(c)) ?? 0) < many) }));
}

/** 左右两栏的页：拆成上下几块，分栏的那块先左后右，一块一块读。不分栏的原样返回 */
function regions(p: Scan, n: number, off: Box[], S: number): { p: Scan; col: boolean }[] {
  const one = [{ p, col: false }];
  const chars = p.chars.filter((c) => c.c.trim() && !off.some((b) => inside((c.x + c.x1) / 2, c.y - c.size * 0.3, b, 1)));
  if (chars.length < 120) return one;
  const rows = toLines(n, chars.map((c) => ({ ...c, mark: "", tag: false })));
  const X0 = Math.min(...rows.map((r) => r.box.x0));
  const X1 = Math.max(...rows.map((r) => r.box.x1));
  const W = X1 - X0;
  if (W < S * 24) return one;
  const wide = [...tables(p).tables.map((t) => t.box), ...p.imgs.filter((b) => b.y1 - b.y0 < p.h * 0.7)];
  type Row = { y: number; l: Rich[]; r: Rich[]; cross: boolean };
  const cutAt = (x: number): Row[] =>
    [
      ...rows.map((l) => {
        const cs = l.cs.filter((c) => c.c.trim());
        return { y: l.y - l.size * 0.35, l: cs.filter((c) => c.x1 <= x), r: cs.filter((c) => c.x >= x), cross: cs.some((c) => c.x < x + S * 0.5 && c.x1 > x - S * 0.5) || wide.some((b) => b.x0 < x - 2 && b.x1 > x + 2 && l.y > b.y0 && l.y - l.size * 0.7 < b.y1) };
      }),
      ...wide.filter((b) => b.x0 < x - 2 && b.x1 > x + 2).map((b) => ({ y: mid(b).y, l: [], r: [], cross: true })),
    ].sort((a, b) => a.y - b.y);
  const good = (g: Row[], x: number) => {
    const long = (side: "l" | "r", room: number) => {
      const has = g.filter((r) => r[side].length);
      const len = has.map((r) => r[side][r[side].length - 1].x1 - r[side][0].x).sort((a, b) => a - b);
      return has.length >= 6 && len[len.length >> 1] > room * 0.55 && has.filter((r) => OPTION.test(r[side].slice(0, 2).map((c) => c.c).join(""))).length < has.length * 0.5;
    };
    return long("l", x - X0) && long("r", X1 - x);
  };
  let best: { x: number; g: Row[][]; n: number } | null = null;
  for (let x = X0 + W * 0.35; x <= X0 + W * 0.65; x += 3) {
    const g: Row[][] = [[]];
    for (const r of cutAt(x)) {
      if (r.cross) g.push([]);
      else g[g.length - 1].push(r);
    }
    const ok = g.filter((l) => l.length >= 6 && good(l, x));
    const got = ok.reduce((a, l) => a + l.length, 0);
    if (got && (!best || got > best.n)) best = { x, g: ok, n: got };
  }
  if (!best) return one;
  const { x, g } = best;
  const part = (y0: number, y1: number, x0: number, x1: number): Scan => {
    const at = (b: Box) => mid(b).y >= y0 && mid(b).y < y1 && mid(b).x >= x0 && mid(b).x < x1;
    // 两栏中间的分隔线不要
    const bar = (b: Box) => b.x1 - b.x0 < 3 && b.y1 - b.y0 > S * 6 && Math.abs(mid(b).x - x) < S * 2;
    return { ...p, chars: p.chars.filter((c) => at({ x0: c.x, x1: c.x1, y0: c.y - c.size * 0.7, y1: c.y })), fills: p.fills.filter(at), lines: p.lines.filter((b) => at(b) && !bar(b)), imgs: p.imgs.filter(at), draws: p.draws.filter((b) => at(b) && !bar(b)) };
  };
  const out: { p: Scan; col: boolean }[] = [];
  let y = -Infinity;
  for (const l of g) {
    const [a, b] = [l[0].y - S * 0.7, l[l.length - 1].y + S * 0.7];
    out.push({ p: part(y, a, -Infinity, Infinity), col: false }, { p: part(a, b, -Infinity, x), col: true }, { p: part(a, b, x, Infinity), col: true });
    y = b;
  }
  out.push({ p: part(y, Infinity, -Infinity, Infinity), col: false });
  return out;
}

/* ---------- 画出来的图 ---------- */
const CAPTION = /^(图|表|附图|Figure|Fig\.?)\s*[\d一二三四五六七八九十]/;
const HEADING = /^(第[一二三四五六七八九十百\d]+[章节部分篇]|[一二三四五六七八九十]+[、.．]|[（(][一二三四五六七八九十]+[）)]|\d+[.．、])/;
/** 时间线、流程图、柱状图这类用线、框、圆、色块画出来的图：找出它占的那一块，整块照原样截，里面的字不拆出来 */
function figures(p: Scan, chars: Char[], S: number, logos: (b: Box) => boolean): Box[] {
  if (!p.draws?.length || p.draws.length > 6000) return [];
  const w = (b: Box) => b.x1 - b.x0;
  const h = (b: Box) => b.y1 - b.y0;
  const real = chars.filter((c) => c.c.trim());
  const at = (c: Char) => ({ x: (c.x + c.x1) / 2, y: c.y - c.size * 0.35 });
  const within = (b: Box, pad = 0) => real.filter((c) => inside(at(c).x, at(c).y, b, pad));
  const tabs = tables(p).tables;
  // 格子大半是空的“表”，其实是方框加连线的图
  const hollow = (t: Table) => {
    const cells = (t.xs.length - 1) * (t.ys.length - 1);
    if (cells < 4) return false;
    return new Set(within(t.box).map((c) => `${t.ys.filter((v) => v < at(c).y).length},${t.xs.filter((v) => v < at(c).x).length}`)).size / cells < 0.5;
  };
  // 一个字都没有的“表”，是图里的网格线
  const empty = (t: Table) => !within(t.box).length;
  const good = tabs.filter((t) => !hollow(t) && !empty(t));
  const bad = tabs.filter(hollow);
  // 整页的边框、通栏的横线、每页都有的装饰、正经表格里的线不算
  const parts = p.draws.filter((d) => !(w(d) > p.w * 0.85 && (h(d) > p.h * 0.8 || h(d) < 3)) && !(h(d) > p.h * 0.8 && w(d) < 3) && !logos(d) && !good.some((t) => inside(mid(d).x, mid(d).y, t.box, 2)));
  const seed = (d: Scan["draws"][number]) => (d.odd ? Math.min(w(d), h(d)) >= 3 : !!d.fill && hsl(d.fill).l < 0.97 && Math.min(w(d), h(d)) > 5 && !within(d).length);
  const found: Box[] = [];
  // 够不上一张图的零碎（图例的小色块这些），挨着图的时候并进去
  const bits: Box[] = [];
  for (const g of clusters(parts, (a, b) => near(a, b, 5, 5))) {
    let b = g.map(only).reduce(join);
    const box = bad.filter((t) => near(b, t.box, 0, 0));
    const n = g.filter(seed).length;
    // 折线图：一条大的折线，加上坐标轴、网格线
    const curve = g.length >= 3 && g.some((d) => d.odd && !d.fill && w(d) >= 100 && h(d) >= 30);
    if (n < 3 && !box.length && !curve) {
      if (n) bits.push(b);
      continue;
    }
    b = box.map((t) => t.box).reduce(join, b);
    found.push(b);
  }
  /** 图外面紧挨着的标注（年份、数字、小字说明）一起带上；标题、图注、正文不带 */
  const grow = (b: Box): Box => {
    for (let pass = 0; pass < 2; pass++) {
      const out = real.filter((c) => !inside(at(c).x, at(c).y, b, 1));
      const close = out.filter((c) => Math.max(charBox(c).y0 - b.y1, b.y0 - charBox(c).y1) <= S * 1.5 && c.x1 > b.x0 - S * 3 && c.x < b.x1 + S * 3);
      let got = b;
      for (const y of levels(close.map((c) => c.y))) {
        const row = out.filter((c) => Math.abs(c.y - y) < 3).sort((a, c) => a.x - c.x);
        if (!row.length || row.length > 60 || row.some((c) => c.size > S * 1.12)) continue;
        const text = row.map((c) => c.c).join("");
        if (CAPTION.test(text) || HEADING.test(text)) continue;
        const chunks: Char[][] = [];
        for (const c of row) {
          const l = chunks[chunks.length - 1];
          if (l && c.x - l[l.length - 1].x1 <= S * 1.2) l.push(c);
          else chunks.push([c]);
        }
        const x0 = (cs: Char[]) => cs[0].x;
        const x1 = (cs: Char[]) => cs[cs.length - 1].x1;
        const side = charBox(row[0]).y0 > b.y0 - S * 0.5 && charBox(row[0]).y1 < b.y1 + S * 0.5;
        const take = side
          ? chunks.filter((cs) => cs.length <= 8 && (Math.abs(x1(cs) - b.x0) < S * 2.5 || Math.abs(x0(cs) - b.x1) < S * 2.5))
          : chunks.length >= 2
            ? chunks.every((cs) => cs.length <= 14 && (x0(cs) + x1(cs)) / 2 > b.x0 - S * 2 && (x0(cs) + x1(cs)) / 2 < b.x1 + S * 2)
              ? chunks
              : []
            : x0(row) >= b.x0 + S * 0.5 && x1(row) <= b.x1 - S * 0.5 && x1(row) - x0(row) < 0.5 * w(b)
              ? chunks
              : [];
        for (const cs of take) got = cs.map(charBox).reduce(join, got);
      }
      if (got === b) break;
      b = got;
    }
    return b;
  };
  const out: Box[] = [];
  for (const g of clusters(found, (a, b) => near(a, b, S * 1.2, S * 1.2))) {
    let b = g.reduce(join);
    for (const x of bits) if (near(b, x, S * 6, 0) && x.y0 >= b.y0 - S && x.y1 <= b.y1 + S) b = join(b, x);
    // 没连上的坐标轴、网格线：和图差不多宽（高）的细线
    for (let pass = 0; pass < 3; pass++)
      for (const d of parts) {
        if (Math.min(w(d), h(d)) >= 3 || inside(mid(d).x, mid(d).y, b, 0) || !near(b, d, S * 2.5, S * 2.5)) continue;
        const flat = w(d) > h(d);
        if (flat ? w(d) > 0.6 * w(b) && d.x0 > b.x0 - S * 4 && d.x1 < b.x1 + S * 4 : h(d) > 0.6 * h(b) && d.y0 > b.y0 - S * 4 && d.y1 < b.y1 + S * 4) b = join(b, d);
      }
    b = grow(b);
    if (w(b) < 80 || h(b) < S * 2.4) continue;
    const cs = within(b, 1);
    // 里面满满都是字的，是加了框的正文，不是图
    if (cs.reduce((n, c) => n + (c.x1 - c.x) * c.size, 0) / (w(b) * h(b)) > 0.35) continue;
    // 只有一行连着的字：带装饰的标题
    const one = levels(cs.map((c) => c.y)).length === 1 && [...cs].sort((a, c) => a.x - c.x).every((c, i, l) => !i || c.x - l[i - 1].x1 <= S * 1.2);
    if (cs.length ? one : h(b) < 50) continue;
    out.push({ x0: Math.max(0, b.x0 - 3), y0: Math.max(0, b.y0 - 3), x1: Math.min(p.w, b.x1 + 3), y1: Math.min(p.h, b.y1 + 3) });
  }
  return out;
}

/** 没画竖线的表（三线表、用空格对齐的几列）：连着三行以上、每行都分成同样的三列以上、各列上下对得齐，就当表格 */
function plainTables(lines: Line[], S: number): Item[] {
  type Row = { l: Line; k: Rich[][] };
  const cols = (l: Line) => {
    const out: Rich[][] = [];
    for (const c of l.cs.filter((c) => c.c.trim() || c.img)) {
      const g = out[out.length - 1];
      if (g && c.x - g[g.length - 1].x1 <= l.size * 1.5) g.push(c);
      else out.push([c]);
    }
    return out;
  };
  // 格子挨得很近的小表（不画线，一格一格只隔一点点）：单看一行分不出来，要上下两行每一格的开头都对得齐才算
  const tight = (l: Line) => {
    const out: Rich[][] = [];
    let cut = true;
    for (const c of l.cs) {
      if (!c.c.trim() && !c.img) {
        cut = true;
        continue;
      }
      const g = out[out.length - 1];
      if (!cut && g && c.x - g[g.length - 1].x1 <= l.size * 0.2) g.push(c);
      else out.push([c]);
      cut = false;
    }
    return out;
  };
  const calm = (l?: Line): l is Line => !!l && !/[。，；：:,;？?]/.test(l.text) && !OPTION.test(l.text) && !l.cs.some((c) => c.img);
  const lined = (l: Line, o?: Line) => {
    if (!calm(l) || !calm(o) || Math.abs(o.y - l.y) > S * 3) return false;
    const [a, b] = [tight(l), tight(o)];
    return a.length >= 4 && a.length === b.length && a.every((g, i) => Math.abs(g[0].x - b[i][0].x) < 2);
  };
  const span = (g: Rich[]) => ({ x0: g[0].x, x1: g[g.length - 1].x1 });
  const items: Item[] = [];
  let run: Row[] = [];
  let range: { x0: number; x1: number }[] = [];
  const asLine = (l: Line): Item => ({ y: l.y - l.size * 0.4, line: l });
  const flush = () => {
    // 只有两行的（一行名字、一行数）要列多一点、每行列数一样才算，免得把碰巧对齐的两行字当成表
    if (run.length >= 3 || (run.length === 2 && range.length >= 4 && run.every((r) => r.k.every((g) => g.length <= 8)))) {
      const xs = [range[0].x0 - 2, ...range.slice(1).map((r, i) => (range[i].x1 + r.x0) / 2), range[range.length - 1].x1 + 2];
      const ys = [run[0].l.box.y0 - 1, ...run.slice(1).map((r, i) => (run[i].l.box.y1 + r.l.box.y0) / 2), run[run.length - 1].l.box.y1 + 1];
      items.push({ y: run[0].l.y - run[0].l.size * 0.4, table: { t: { box: { x0: xs[0], y0: ys[0], x1: xs[xs.length - 1], y1: ys[ys.length - 1] }, xs, ys, right: () => true }, cells: run.map((r) => r.k) } });
    } else items.push(...run.map((r) => asLine(r.l)));
    run = [];
    range = [];
  };
  for (const [i, l] of lines.entries()) {
    const wide = cols(l);
    const near = wide.length < 3 && (lined(l, lines[i - 1]) || lined(l, lines[i + 1]));
    const k = near ? tight(l) : wide;
    const ok = near || (k.length >= 3 && !OPTION.test(l.text) && !k.some((g) => OPTION.test(g.map((c) => c.c).join(""))));
    if (!ok) {
      flush();
      items.push(asLine(l));
      continue;
    }
    const last = run[run.length - 1];
    const merged = range.length === k.length ? range.map((r, i) => ({ x0: Math.min(r.x0, span(k[i]).x0), x1: Math.max(r.x1, span(k[i]).x1) })) : [];
    if (last && l.y - last.l.y < S * 3 && merged.length && merged.every((r, i) => !i || merged[i - 1].x1 < r.x0 - 1)) {
      run.push({ l, k });
      range = merged;
    } else {
      flush();
      run = [{ l, k }];
      range = k.map(span);
    }
  }
  flush();
  return items;
}

function readPage(whole: Scan, n: number, off: Box[], S: number, logos: (b: Box) => boolean): Item[] {
  const all = whole.chars.filter((c) => !off.some((b) => inside((c.x + c.x1) / 2, c.y - c.size * 0.3, b, 1)));
  // 画出来的图先圈出来，里面的线、色块、字都不再往下拆
  const figs = figures(whole, all, S, logos);
  const inFig = (x: number, y: number) => figs.some((f) => inside(x, y, f, 1));
  const out = <T extends Box>(l: T[]) => l.filter((b) => !inFig(mid(b).x, mid(b).y));
  const p: Scan = figs.length ? { ...whole, lines: out(whole.lines), fills: out(whole.fills), imgs: out(whole.imgs) } : whole;
  const tb = tables(p);
  const chars = all.filter((c) => !inFig((c.x + c.x1) / 2, c.y - c.size * 0.35));

  /* 公式：分式、根号、读不出的字，连同分数线一起照原样截 */
  const inTable = (b: Box) => tb.tables.some((t) => inside(mid(b).x, mid(b).y, t.box));
  const small = chars.filter((c) => c.c.trim() && c.size < S * 0.85);
  const math = chars.filter((c) => c.math && c.c.trim());
  const bars = p.lines.filter((l) => l.x1 - l.x0 < 160 && l.y1 - l.y0 < 1.6 && l.x1 - l.x0 > 2 && !(inTable(l) && tb.tables.some((t) => t.ys.some((y) => Math.abs(y - l.y0) < 2 && l.x1 - l.x0 > 30))));
  // 根号、大括号有时是画出来的，不是字：黑色的小图形也算公式的一部分
  const inks = p.fills.filter((f) => f.x1 - f.x0 < 90 && f.y1 - f.y0 < 45 && hsl(f.color).l < 0.45 && hsl(f.color).s < 0.13 && !chars.some((c) => hsl(c.color).l > 0.9 && inside((c.x + c.x1) / 2, c.y - c.size * 0.35, f)));
  // 用普通小字排的分式：横线上下都有小字
  for (const b of bars) {
    const on = small.filter((c) => (c.x + c.x1) / 2 > b.x0 - 1 && (c.x + c.x1) / 2 < b.x1 + 1);
    const up = on.filter((c) => c.y <= b.y0 + 1 && c.y > b.y0 - c.size * 0.9);
    const down = on.filter((c) => c.y > b.y1 + c.size * 0.4 && c.y < b.y1 + c.size * 1.6);
    if (up.length && down.length) math.push(...[...up, ...down].filter((c) => !c.math));
  }
  const isMath = new Set(math);
  const taken = new Set<Char>();
  const usedBars = new Set<Box>();
  const shots: Rich[] = [];
  const formulas: Box[] = [];
  type Part = Box & { ch?: Char; bar?: Box };
  const parts: Part[] = [...math.map((ch) => ({ ...charBox(ch), ch })), ...[...bars, ...inks].map((bar) => ({ ...only(bar), bar }))];
  for (const g of clusters(parts, (a, b) => near(a, b, 3.2, a.bar || b.bar ? 3.5 : 0.5))) {
    const cs = g.flatMap((x) => (x.ch ? [x.ch] : []));
    const drawn = g.some((x) => x.bar && inks.includes(x.bar as Fill));
    if (!cs.length && drawn) {
      const b = g.map(only).reduce(join);
      cs.push(...chars.filter((c) => c.c.trim() && inside((c.x + c.x1) / 2, c.y - c.size * 0.35, b, 0)));
    }
    if (!cs.length) continue;
    const ys = cs.map((c) => c.y);
    const flat = !drawn && !g.some((x) => x.bar) && !cs.some((c) => c.c === "\uFFFD" || /[\uE000-\uF8FF]|[\u{1D400}-\u{1D7FF}]/u.test(c.c)) && Math.max(...ys) - Math.min(...ys) < 1 && Math.min(...cs.map((c) => c.size)) > S * 0.82;
    // 平平的一串普通字，就当字用
    if (flat && chars.some((c) => !isMath.has(c) && Math.abs(c.y - ys[0]) < 1.5 && c.c.trim())) continue;
    let b = g.map(only).reduce(join);
    for (const c of chars) if (!isMath.has(c) && c.c.trim() && inside((c.x + c.x1) / 2, c.y - c.size * 0.35, b, 0)) cs.push(c);
    b = cs.map(charBox).reduce(join, b);
    cs.forEach((c) => taken.add(c));
    g.forEach((x) => x.bar && usedBars.add(x.bar));
    formulas.push(b);
  }
  // 同一个式子的几块（分数和它后面的等号、得数）并成一张
  for (const g of clusters(formulas, (a, b) => near(a, b, 7, 2))) {
    const b = g.reduce(join);
    chars.filter((c) => !taken.has(c) && c.c.trim() && inside((c.x + c.x1) / 2, c.y - c.size * 0.35, b, 0)).forEach((c) => taken.add(c));
    shots.push({ c: IMG, x: b.x0, x1: b.x1, y: mid(b).y + S * 0.32, size: S, color: "", math: false, mark: "", tag: false, img: { x0: b.x0 - 0.2, y0: b.y0 - 0.6, x1: b.x1 + 0.2, y1: b.y1 + 0.6 } });
  }

  /* 图：挨着的并成一张；矮的、旁边有字的夹在字里 */
  const imgs = clusters(p.imgs.filter((b) => b.x1 - b.x0 > 6 && b.y1 - b.y0 > 6 && !logos(b)).map((b) => ({ x0: Math.max(0, b.x0), y0: Math.max(0, b.y0), x1: Math.min(p.w, b.x1), y1: Math.min(p.h, b.y1) })), (a, b) => near(a, b, 14, 0) && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.6 * Math.min(a.y1 - a.y0, b.y1 - b.y0)).map((g) => g.reduce(join));
  const blocks: Box[] = [...figs];
  for (const b of imgs) {
    // 垫在正文后面的水印图：上面盖着好几行字。不截，不然会多出一张和文字重复的图。整页都是图的（扫描件）不算
    const over = chars.filter((c) => c.c.trim() && inside((c.x + c.x1) / 2, c.y - c.size * 0.35, b, 0));
    const area = (b.x1 - b.x0) * (b.y1 - b.y0);
    if (area < p.w * p.h * 0.6 && over.length >= 20 && levels(over.map((c) => c.y)).length >= 2 && over.reduce((n, c) => n + (c.x1 - c.x) * c.size, 0) / area > 0.12) continue;
    const text = chars.some((c) => c.c.trim() && c.y - c.size * 0.35 > b.y0 && c.y - c.size * 0.35 < b.y1 && (Math.abs(c.x - b.x1) < S * 2 || Math.abs(b.x0 - c.x1) < S * 2));
    if (b.y1 - b.y0 < S * 3.5 && text) {
      const mate = chars.filter((c) => c.c.trim() && c.y > b.y0 && c.y - c.size * 0.4 < b.y1 && (Math.abs(c.x - b.x1) < S * 2 || Math.abs(b.x0 - c.x1) < S * 2))[0];
      shots.push({ c: IMG, x: b.x0, x1: b.x1, y: mate?.y ?? mid(b).y + S * 0.3, size: S, color: "", math: false, mark: "", tag: false, img: b });
    } else blocks.push(b);
  }

  /* 给每个字记上颜色、底色、下划线 */
  const shade = p.fills.filter((f) => {
    const { l } = hsl(f.color);
    if (f.y1 - f.y0 > S * 2.4 || l > 0.985) return false;
    // 和格子一样宽的是表头底色，不是画重点
    return !tb.tables.some((t) => inside(mid(f).x, mid(f).y, t.box) && t.xs.some((x) => Math.abs(x - f.x0) < 2.5) && t.xs.some((x) => Math.abs(x - f.x1) < 2.5));
  });
  const under = tb.rest.filter((l) => l.y1 - l.y0 < 1.6 && l.x1 - l.x0 > 5 && !usedBars.has(l));
  const paint = (c: Char): Rich => {
    const x = (c.x + c.x1) / 2;
    const y = c.y - c.size * 0.35;
    const f = shade.filter((b) => inside(x, y, b)).pop() as Fill | undefined;
    const bg = f && hsl(f.color);
    const white = hsl(c.color).l > 0.9;
    if (bg && bg.l < 0.7) return { ...c, mark: "", tag: white && f!.x1 - f!.x0 < 70 };
    const line = under.some((l) => x >= l.x0 - 1 && x <= l.x1 + 1 && l.y0 > c.y - 1 && l.y0 < c.y + c.size * 0.4);
    return { ...c, tag: false, mark: white ? "" : inkOf(c.color) || (line ? "k" : "") || (bg && bg.s > 0.02 ? (bg.h < 70 || bg.h > 340 ? "a" : "w") : "") };
  };
  const rich: Rich[] = [...chars.filter((c) => !taken.has(c)).map(paint), ...shots];

  /* 表格里的字按格子分 */
  const cells = tb.tables.map((t) => Array.from({ length: t.ys.length - 1 }, () => Array.from({ length: t.xs.length - 1 }, () => [] as Rich[])));
  const loose: Rich[] = [];
  for (const c of rich) {
    const x = (c.x + c.x1) / 2;
    const y = c.img ? mid(c.img).y : c.y - c.size * 0.35;
    const i = tb.tables.findIndex((t) => inside(x, y, t.box, 0));
    if (i < 0) loose.push(c);
    else {
      const t = tb.tables[i];
      const row = t.ys.filter((v) => v < y).length - 1;
      // 公式截图别把表格线带进去
      if (c.img && c.img.y1 - c.img.y0 < t.ys[row + 1] - t.ys[row] + 8) c.img = { ...c.img, y0: Math.max(c.img.y0, t.ys[row] + 0.8), y1: Math.min(c.img.y1, t.ys[row + 1] - 0.8) };
      cells[i][row][t.xs.filter((v) => v < x).length - 1].push(c);
    }
  }
  const items: Item[] = [
    ...(loose.length ? plainTables(toLines(n, loose).flatMap(splitOptions).flatMap(splitAnswer), S) : []),
    ...tb.tables.map((t, i) => ({ y: t.box.y0, table: { t, cells: cells[i] } })),
    ...blocks.map((img) => ({ y: img.y0, img })),
  ];
  return items.sort((a, b) => a.y - b.y || (a.line?.box.x0 ?? 0) - (b.line?.box.x0 ?? 0));
}

function cellText(cs: Rich[], n: number, right: number, im: Shot[]) {
  if (!cs.some((c) => c.c.trim())) return "";
  const t = new Text(im);
  const ls = toLines(n, cs);
  ls.forEach((l, i) => {
    const p = ls[i - 1];
    if (p) {
      if (p.box.x1 < right - l.size * 2 && (/[。；;]$/.test(p.text) || MARK.test(l.text))) t.raw("\n");
      else if (/[A-Za-z][,.;:?!]?$/.test(p.text) && /^[A-Za-z]/.test(l.text)) t.raw(" ");
    }
    t.add(l.cs, n);
  });
  return t.end();
}

/* ---------- 整份 ---------- */
export function read(all: Scan[]): Read {
  const pages = unmark(all);
  const off = furniture(all);
  const kept = pages.map((p, n) => p.chars.filter((c) => !off[n].some((b) => inside((c.x + c.x1) / 2, c.y - c.size * 0.3, b, 1))));
  const grid = pages.map((p) => tables(p).tables);
  const S = bodySize(kept.flatMap((cs, n) => cs.filter((c) => !grid[n].some((t) => inside(c.x, c.y - 2, t.box)))));
  // 好几页同一个位置都有的图是水印或者标志
  const spot = (b: Box) => [b.x0, b.y0, b.x1, b.y1].map(Math.round).join();
  const spots = new Map<string, number>();
  for (const p of pages) for (const k of new Set([...p.imgs, ...p.draws].map(spot))) spots.set(k, (spots.get(k) ?? 0) + 1);
  const edges = (lines: Line[]) => ({
    full: [...lines.map((l) => l.box.x1)].sort((a, b) => a - b)[Math.floor(lines.length * 0.9)] ?? 0,
    left: levels(lines.map((l) => l.box.x0), 2).map((x) => [x, lines.filter((l) => Math.abs(l.box.x0 - x) < 3).length]).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0,
  });
  const items = pages.map((p, n) =>
    regions(p, n + 1, off[n], S).flatMap((r) => {
      const got = readPage(r.p, n + 1, off[n], S, (b) => (spots.get(spot(b)) ?? 0) >= 3);
      if (r.col) {
        const ls = got.flatMap((i) => (i.line ? [i.line] : []));
        const e = edges(ls);
        for (const l of ls) [l.left, l.full] = [e.left, e.full];
      }
      return got;
    }),
  );
  const lines = items.flat().flatMap((i) => (i.line ? [i.line] : []));
  const whole = lines.filter((l) => l.left === undefined);
  const { full, left } = edges(whole.length ? whole : lines);

  /* 标题分级：字比正文大，整行是彩色或者白字；或者大得多 */
  const real = (l: Line) => l.cs.filter((c) => c.c.trim() && !c.img);
  const coloured = (l: Line) => real(l).length > 0 && real(l).every((c) => hsl(c.color).l > 0.9 || hsl(c.color).s >= 0.13);
  const isHead = (l: Line) => l.text.length <= 40 && !l.cs.some((c) => c.tag) && ((l.size >= S + 0.5 && coloured(l)) || l.size >= S * 1.3);
  const sizes = levels(lines.filter(isHead).map((l) => l.size), 0.6).reverse();
  const top = lines.find((l) => l.page === 1);
  const titled = !!top && isHead(top) && top.size >= S * 1.5 && Math.abs(top.size - sizes[0]) < 0.6 && lines.filter((l) => isHead(l) && Math.abs(l.size - sizes[0]) < 0.6).length <= 3;
  const rank = titled ? sizes.slice(1) : sizes;
  const levelOf = (l: Line): Kind => {
    if (titled && Math.abs(l.size - sizes[0]) < 0.6) return "h0";
    const i = rank.findIndex((z) => l.size >= z - 0.05);
    return (["h1", "h2", "h3"] as const)[Math.min(2, i < 0 ? 2 : i)];
  };

  const quiz = readQuiz(items, isHead, levelOf, left, S);
  const note = quiz ? null : readNote(items, isHead, levelOf, coloured, full, left, S);
  // 前面是讲义、后面才是题的：前面那几页一道题都没拆出来，就照讲义的办法读，不然整页的要点会并成一段
  const first = quiz?.pieces.find((p) => p.t === "q");
  const at = first ? first.page - 1 : 0;
  const lead = at >= 2 && quiz!.pieces.filter((p) => p.page <= at && p.t === "p" && p.warn).length >= 5 ? readNote([...items.slice(0, at), items[at].filter((i) => i.y < first!.box!.y0)], isHead, levelOf, coloured, full, left, S) : null;
  const pieces = lead ? [...lead.pieces, ...quiz!.pieces.slice(quiz!.pieces.indexOf(first!))] : (quiz?.pieces ?? note!.pieces);
  for (const p of pieces) p.warn = [p.warn, eyed(p, pages[p.page - 1])].filter(Boolean).join("。") || check(p);
  // 换一种读法再对一遍，顺序不一样的提醒看原文
  for (const p of twice(pages, pieces)) if (!p.warn || /不成对/.test(p.warn)) p.warn = "两种读法读出的文字顺序不同，请对照原文";

  /* 对一遍：原文每个字都要在内容里 */
  const have = new Map<string, number>();
  const put = (s: string, d: number) => {
    for (const c of squeeze(s)) have.set(c, (have.get(c) ?? 0) + d);
  };
  kept.forEach((cs) => put(cs.map((c) => c.c).join(""), 1));
  const total = [...have.values()].reduce((a, b) => a + b, 0);
  pieces.forEach((p) => put(textOf(p) + plain(p.cut ?? ""), -1));
  put(quiz?.extra ?? "", -1); // 集中放的答案已经配到每道题上了
  put((note ?? lead)?.again ?? "", -1); // 跨页的表，表头印了两遍只留一遍
  // 题目的答案统一记成“【答案】”，原文写的“参考答案：”多出来的那几个字不算漏
  if (quiz) for (const m of kept.map((cs) => cs.map((c) => c.c).join("")).join("").match(/(?:参考|正确)?答案\s*[:：]/g) ?? []) put(m.replace("答案", ""), -1);
  const shot = pieces.flatMap((p) => p.im ?? []);
  // 截成图的字也算在内
  kept.forEach((cs, n) => put(cs.filter((c) => shot.some((b) => b.page === n + 1 && inside((c.x + c.x1) / 2, c.y - c.size * 0.35, b, 0))).map((c) => c.c).join(""), -1));
  if (quiz) for (const c of ".．、。") have.delete(c); // 题号、选项后面的点，各家写法不一样
  const missing = [...have].filter(([, v]) => v > 0).map(([c, v]) => c.repeat(v)).join("");
  return { kind: quiz ? "quiz" : "note", pieces, total, missing, blank: pages.flatMap((p, n) => (p.chars.some((c) => c.c.trim()) ? [] : [n + 1])) };
}

/** 一段里的全部文字，按读的顺序 */
export function textOf(p: Pick<Piece, "s" | "lab" | "g" | "q">) {
  if (p.q) return plain(`${p.q.n}.${p.q.s}${p.q.o.map((o, i) => "ABCDE"[i] + "." + o).join("")}【答案】${p.q.a}。${p.q.e}${p.q.x && "【拓展】" + p.q.x}`);
  return plain((p.lab ?? "") + (p.g ? p.g.flat().map((c) => c ?? "").join("") : p.s));
}

/** 看图认出来的字：截图里的每段都提醒看一眼，整页认的只提醒没把握的 */
export function eyed(p: Piece, s: Scan): string {
  if (p.t === "img") return "";
  if (s.bad) return "这一页读出来像乱码，对着原页看一下";
  const doubt = [...new Set(s.chars.filter((c) => c.sure !== undefined && c.sure < 0.6 && /[\p{L}\p{N}]/u.test(c.c) && inside((c.x + c.x1) / 2, c.y - c.size * 0.35, p.box, 1)).map((c) => c.c))];
  const tail = doubt.length ? `没把握的字：${doubt.slice(0, 8).join("、")}` : "";
  if (s.seen?.some((b) => mid(p.box).y > b.y0 && mid(p.box).y < b.y1)) return `从图片里认出来的，对着原图看一眼${tail && "。" + tail}`;
  return tail && `看图认出来的，${tail}`;
}

export function check(p: Piece): string {
  const s = p.t === "tb" || p.t === "q" ? "" : plain(p.s);
  // 引号不查：原文里直引号、弯引号混着用的太多，报出来全是原文本来的样子，也不影响出图
  for (const [a, b] of ["（）", "【】", "《》"]) if (s.split(a).length !== s.split(b).length) return `${a}${b} 不成对，看看原文是不是漏了`;
  return "";
}

/**
 * 段落都拆好以后再理一遍，只看每段的字和位置：标题前的装饰符号、按编号看是标题的、整份的题目、图注、目录。
 * 以前读的旧资料更新读法时也走这里（keep 说了不动的那几段不碰，比如人改过的）。返回有意去掉的字，对字数时要算上
 */
export function polish(pieces: Piece[], S: number, left: number, keep: (p: Piece) => boolean = () => false): string {
  let again = "";
  // 标题前面的装饰符号（▌■◆ 这类）不是字，去掉；对字数时算在“有意不收”里
  for (const p of pieces) {
    const m = !keep(p) && /^h[0-3]$/.test(p.t) && DECOR.exec(p.s);
    if (!m || m[0].length === p.s.length) continue;
    again += squeeze(m[0]);
    p.s = p.s.slice(m[0].length);
  }
  // 字号和正文一样、但按编号看是标题的：“第一章 …”“一、原料配比”“（一）…”。单独一行、不长、不成句，连着好几条的是列举不算
  const numbered = (p?: Piece): Kind | null => {
    if (!p || p.t !== "p" || p.im || p.lab) return null;
    const t = plain(p.s);
    if (t.length > 24 || /[。；，：:？?！!]/.test(t)) return null;
    return /^第[一二三四五六七八九十百\d]+[章篇]/.test(t) ? "h1" : /^(第[一二三四五六七八九十百\d]+[节部]|[一二三四五六七八九十]+[、.．])\s*\S/.test(t) ? "h2" : /^[（(][一二三四五六七八九十]+[）)]\s*\S/.test(t) ? "h3" : null;
  };
  const heads = pieces.map((p, i) => (numbered(p) && !keep(p) && !numbered(pieces[i - 1]) && !numbered(pieces[i + 1]) ? numbered(p) : null));
  heads.forEach((t, i) => t && ((pieces[i].t = t), (pieces[i].s = plain(pieces[i].s))));
  // 第一行是整份的题目：没有更大的标题，开头单独一行短的，后面紧跟着标题
  const first = pieces[0];
  if (first?.t === "p" && !keep(first) && first.page === 1 && !first.im && !pieces.some((p) => p.t === "h0") && plain(first.s).length <= 30 && !/[。；，：:？?！!]/.test(plain(first.s)) && /^h[1-3]$/.test(pieces[1]?.t ?? "")) [first.t, first.s] = ["h0", plain(first.s)];
  // 图注：紧跟在图下面、居中的一小行，或者“图1 …”。跟着图走
  for (const [i, p] of pieces.entries()) {
    const img = pieces[i - 1];
    if (p.t !== "p" || keep(p) || img?.t !== "img" || img.page !== p.page || p.im || p.lab) continue;
    const t = plain(p.s);
    if (!capLike(t)) continue;
    const gap = p.box.y0 - img.box.y1;
    const under = gap < S * 2.5 && Math.abs(mid(p.box).x - mid(img.box).x) < S * 1.5 && p.box.x1 - p.box.x0 < (img.box.x1 - img.box.x0) * 0.9 && p.box.x0 > left + S * 2;
    // 贴着图的两三个字（“取糟”“上甑”），不带标点，也是图注
    if (capLike(t) === "sure" || under || (gap < S * 0.6 && capLike(t) === "short")) p.cap = true;
  }
  // 目录、颜色说明
  const titles = new Set(pieces.filter((p) => /^h[1-3]$/.test(p.t)).map((p) => squeeze(plain(p.s))));
  for (const [i, p] of pieces.entries()) {
    const s = squeeze(textOf(p));
    if (keep(p)) continue;
    if (/[.…·]{6,}\d+$/.test(s) || (p.g && p.page === 1 && i < 4 && /目录/.test(s) && /标注|说明/.test(s))) p.off = true;
    if (!/^目录$/.test(s)) continue;
    p.off = true;
    // “目录”下面那几行章节名：后面真有这个标题的才算，整段默认不用
    let k = i + 1;
    while (pieces[k]?.t === "p" && !keep(pieces[k]) && titles.has(squeeze(plain(pieces[k].s)))) pieces[k++].off = true;
  }
  return again;
}

function readNote(items: Item[][], isHead: (l: Line) => boolean, levelOf: (l: Line) => Kind, coloured: (l: Line) => boolean, full: number, left: number, S: number): { pieces: Piece[]; again: string } {
  let again = "";
  // 正在跨页的那张表，已经接了几页
  let tail: Piece | null = null;
  let tailPages = 0;
  const out: (Piece & { text?: Text })[] = [];
  let prev: Line | null = null;
  const done = () => {
    const p = out[out.length - 1];
    if (!p?.text) return;
    p.s = p.text.end();
    if (p.text.im.length) p.im = p.text.im;
    delete p.text;
  };
  const push = (p: Piece & { text?: Text }) => {
    done();
    out.push(p);
  };
  for (const [i, page] of items.entries())
    for (const it of page) {
      const n = i + 1;
      if (it.img) {
        push({ t: "img", page: n, box: it.img, s: "", im: [{ ...it.img, page: n }] });
        prev = null;
        continue;
      }
      if (it.table) {
        const { t, cells } = it.table;
        const im: Shot[] = [];
        const g: (string | null)[][] = cells.map((row, r) => {
          const line: (string | null)[] = [];
          for (let c = 0; c < row.length; c++) {
            let e = c;
            while (e < row.length - 1 && !t.right(r, e)) e++;
            line.push(cellText(row.slice(c, e + 1).flat(), n, t.xs[e + 1], im), ...Array<null>(e - c).fill(null));
            c = e;
          }
          return line;
        });
        const last = out[out.length - 1];
        // 跨页断开的表：接着往下放。表头又印了一遍的只留一遍；没印表头的，要正好从页头接上、每列一样宽
        const w = t.xs.slice(1).map((x, k) => Math.round(((x - t.xs[k]) / (t.box.x1 - t.box.x0)) * 100));
        const next = last?.g && last.page + (tail === last ? tailPages : 0) === n - 1 && last.w?.length === w.length;
        const head = next && last.g![0].join("|") === g[0].join("|");
        if (next && last.g && (head || (it === page[0] && last.w!.every((x, k) => Math.abs(x - w[k]) <= 2)))) {
          tailPages = tail === last ? tailPages + 1 : 1;
          tail = last;
          const k = last.im?.length ?? 0;
          const more = (head ? g.slice(1) : g).map((r) => r.map((c) => c?.replace(/\[i(\d+)\]/g, (_, d) => `[i${+d + k}]`) ?? null));
          // 一行被分到两页：第一格是空的，接回上一行
          const end = last.g[last.g.length - 1];
          if (more[0] && more[0][0] === "" && last.g.length > 1 && more[0].some((c, j) => c && end[j])) more.shift()!.forEach((c, j) => c && (end[j] = (end[j] ?? "") + c));
          last.g.push(...more);
          if (head) again += squeeze(plain(g[0].map((c) => c ?? "").join("")));
          if (im.length) last.im = [...(last.im ?? []), ...im];
        } else {
          push({ t: "tb", page: n, box: t.box, s: "", g, w, ...(im.length && { im }) });
        }
        prev = null;
        continue;
      }
      const l = it.line!;
      if (isHead(l) && !EX.test(l.text)) {
        push({ t: levelOf(l), page: n, box: l.box, s: "", text: new Text().add(l.cs, n, true) });
        prev = null;
        continue;
      }
      if (EX.test(l.text)) {
        push({ t: "ex", page: n, box: l.box, s: "", text: new Text().add(l.cs, n, true) });
        prev = null;
        continue;
      }
      if (coloured(l) && /^\d+[.、．]/.test(l.text) && l.text.length <= 20 && !/[。；，]/.test(l.text) && !l.cs.some((c) => c.img)) {
        push({ t: "h3", page: n, box: l.box, s: "", text: new Text().add(l.cs, n, true) });
        prev = null;
        continue;
      }
      // 行首的小标签单独记；夹在句子中间的写成【提示】留在原处
      const first = l.cs.find((c) => c.c.trim());
      const lab = first?.tag ? l.cs.filter((c) => c.tag).map((c) => c.c).join("").trim() : "";
      let cs = l.cs;
      if (lab) cs = l.cs.filter((c) => !c.tag);
      else if (l.cs.some((c) => c.tag)) cs = l.cs.flatMap((c, k) => (!c.tag ? [c] : [...(l.cs[k - 1]?.tag ? [] : [{ ...c, c: "【", tag: false }]), c, ...(l.cs[k + 1]?.tag ? [] : [{ ...c, c: "】", tag: false }])]));
      const last = out[out.length - 1];
      const L = l.left ?? left;
      const wasFull = prev && prev.box.x1 > (prev.full ?? full) - S * 1.6;
      const flow = prev && last?.text && !lab && (prev.page !== n || l.y - prev.y < S * 3) && l.box.x0 < Math.max(L, prev.page === n && prev.left === l.left ? Math.min(prev.box.x0, last.box.x0) : L) + S * 1.4;
      const fresh = MARK.test(l.text);
      const cont = flow && !KEYED.test(l.text) && (wasFull ? !(fresh && END.test(prev!.text)) && !OPTION.test(l.text) : !END.test(prev!.text) && prev!.text.length > 28 && !fresh);
      if (cont) {
        if (/[A-Za-z][,.;:?!]?$/.test(prev!.text) && /^[A-Za-z]/.test(l.text)) last.text!.raw(" ");
        last.text!.add(cs, n);
        if (last.page === n) last.box = join(last.box, l.box);
      } else push({ t: lab ? "tip" : "p", page: n, box: l.box, s: "", ...(lab && { lab }), text: new Text().add(cs, n) });
      prev = l;
    }
  done();
  const pieces = out.filter((p) => p.s || p.t === "tb" || p.t === "img");
  // 单独一条的“1.对称的类型”是小标题；好几条连着的是列举
  const short = (p?: Piece) => !!p && (p.t === "p" || p.t === "h3") && /^\d+[.、．](?!\d)/.test(plain(p.s)) && plain(p.s).length <= 20 && !/[。；，：:？?）)=]/.test(plain(p.s)) && !p.im;
  pieces.filter((p, i) => p.t === "p" && short(p) && !short(pieces[i - 1]) && !short(pieces[i + 1]) && !OPTION.test(plain(pieces[i + 1]?.s ?? ""))).forEach((p) => ((p.t = "h3"), (p.s = plain(p.s))));
  again += polish(pieces, S, left);
  return { pieces, again };
}

export const NOKEY = "缺答案：原文没写这道题的答案，补上才会拿去出图";
/** 整份都是题的资料：题号、选项、答案、解析、【拓展】。答案跟在题后面、填在括号里、集中放在最后的都认。不是这种就返回 null */
export function readQuiz(items: Item[][], isHead: (l: Line) => boolean, levelOf: (l: Line) => Kind, left: number, S: number): { pieces: Piece[]; extra: string } | null {
  const HAS = new RegExp(ANS);
  const all = items.flat().flatMap((i) => (i.line ? [i.line] : []));
  const answers = all.filter((l) => HAS.test(l.text)).length;
  // 答案集中放在后面的：先把答案那几行拿出来
  const keys = answers < 5 || all.filter((l) => new RegExp(`^\\d{1,3}\\s*[.．、:：]?\\s*${ANS}`).test(l.text)).length > answers * 0.7 ? keysOf(all.map((l) => l.text)) : { sets: [], used: new Set<number>() };
  const keyed = keys.sets.reduce((n, k) => n + k.size, 0) >= 5;
  // 目录（后面一串点）不是题
  const skip = new Set([...(keyed ? [...keys.used].map((i) => all[i]) : []), ...all.filter((l) => /[.．·…]{8,}\s*\d{0,3}\s*$/.test(l.text))]);
  const parts: { head?: Line; ls: Line[]; no: number; pics?: Shot[]; sec: number }[] = [];
  let sec = -1;
  for (const it of items.flatMap((page, i) => page.map((x) => ({ ...x, n: i + 1 })))) {
    if (it.img && parts.length) (parts[parts.length - 1].pics ??= []).push({ ...it.img, page: it.n });
    if (!it.line || skip.has(it.line)) continue;
    const l = it.line;
    const m = /^(\d{1,3})\s*[.．、]/.exec(l.text);
    const cur = parts[parts.length - 1];
    const no = m ? +m[1] : 0;
    const ended = !!cur?.no && cur.ls.some((x) => HAS.test(x.text) || (OPTION.test(x.text) && (keyed || !answers)));
    const like = /^\d{1,3}\s*[.．、]\s*\D|^\d{1,3}\s*[.．、]\s*\d{1,4}\s*[年月日]/.test(l.text);
    // 题号接着上一题的。中间缺一两道（贴成图没认出来的）也接得上，前提是上一题已经写完答案。写完了又从 1 开始的是新的一节
    const next = (v: number) => {
      const last = parts.findLast((p) => p.no)?.no ?? 0;
      return v === last + 1 || (v === 1 && (!cur || !!cur.head || (last >= 3 && ended && like))) || (v > last && v <= last + 3 && ended && like);
    };
    if (isHead(l) || (ended && isSection(l.text))) parts.push({ head: l, ls: [], no: 0, sec });
    else if (no && next(no)) {
      if (no === 1) sec++;
      parts.push({ ls: [l], no, sec });
    } else if (cur && !cur.head) cur.ls.push(l);
    else parts.push({ ls: [l], no: 0, sec });
  }
  const qs = parts.filter((p) => p.no);
  // 题少的要整份基本都是题才算，免得把带几道练习的笔记当成题库
  const inQs = qs.reduce((n, p) => n + p.ls.length, 0);
  if (qs.length < 5 || qs.length < answers * 0.9 || (qs.length < 10 && inQs < (all.length - skip.size) * 0.75)) return null;
  const out: Piece[] = [];
  let bad = 0;
  let keyless = 0;
  let pics: Shot[] = [];
  const pin = () => {
    for (const b of pics) out.push({ t: "img", page: b.page, box: only(b), s: "", im: [b], warn: "题目里的图，出图时不会跟着题一起放" });
    pics = [];
  };
  let head: Piece | undefined;
  let count = 0;
  let last = 0;
  /** 上一部分的最后一题：有的卷子换了部分，题号接着往下排 */
  let prev = 0;
  const ads: { q: Piece; s: string }[] = [];
  /** 标题写着几道题，就数一遍 */
  const tally = () => {
    const said = head ? saidOf(head.s) : 0;
    if (head && said && count && said !== count) head.warn = `标题写着 ${said} 道题，读到 ${count} 道，对一下原文`;
    count = 0;
  };
  for (const p of parts) {
    pin();
    pics = p.pics ?? [];
    if (p.head) {
      if (saidOf(p.head.text) || count) tally();
      out.push((head = { t: levelOf(p.head), page: p.head.page, box: p.head.box, s: new Text().add(p.head.cs, p.head.page, true).end() }));
      if (last) prev = last;
      last = 0;
      continue;
    }
    const t = new Text();
    for (const l of p.ls) {
      if (l.box.x0 > left + S * 1.2 || OPTION.test(l.text)) t.raw("\n");
      t.add(l.cs, l.page);
    }
    let s = t.s + (/\[[kgaw]?[du]?\][^[]*$/.test(t.s) ? "[/]" : "");
    if (!p.no && p.ls.length === 1 && p.ls[0].text.length <= 24) {
      out.push({ t: "h2", page: p.ls[0].page, box: p.ls[0].box, s: plain(tidy(s.replace(/\n/g, ""))) });
      continue;
    }
    const base = { page: p.ls[0].page, box: p.ls.filter((l) => l.page === p.ls[0].page).map((l) => l.box).reduce(join), ...(t.im.length && { im: t.im }) };
    // 题后面没写答案的：到后面的答案表里找，或者看是不是已经填在括号里
    if (p.no && !HAS.test(s)) {
      const k = keyed ? (keys.sets.length > 1 ? keys.sets[p.sec] : keys.sets[0])?.get(p.no) : undefined;
      if (k) s += `【答案】${k.a}。${k.e}`;
      else {
        const f = /[（(]\s*((?:\[[kgaw]?[du]?\])?\s*[A-E]{1,5}\s*(?:\[\/\])?)\s*[）)]/.exec(s.split(/\n?\s*A[.．、]/)[0]);
        if (f) s = `${s.replace(f[0], "（）")}【答案】${plain(f[1]).trim()}`;
      }
    }
    const m = new RegExp(`^\\s*(\\d+)\\s*[.．、]([^]*?)(?=\\n?\\s*A[.．、])([^]*?)${ANS}\\s*([A-E]+)[。.．]?([^]*?)(?:【拓展】([^]*))?$`).exec(s);
    // 判断题：没有选项，答案写正确、错误
    const j = m ? null : new RegExp(`^\\s*(\\d+)\\s*[.．、]([^]*?)${ANS}\\s*(${ANSWER})[。.．]?([^]*?)$`).exec(s);
    const o = m ? m[3].split(/\s*(?<![A-Za-z])[A-E][.．、]/).slice(1) : j && judgeOf(j[3]) ? JUDGE : [];
    const a = m ? m[4] : j ? judgeOf(j[3]) : "";
    // 题号、题干、选项都齐，只是哪里都没找到答案：先收进来，标“缺答案”，补上答案才会拿去出图
    const bare = m || j || HAS.test(s) ? null : /^\s*(\d+)\s*[.．、]([^]*?)(?=\n?\s*A[.．、])([^]*)$/.exec(s);
    const opts = bare ? bare[3].split(/\s*(?<![A-Za-z])[A-E][.．、]/).slice(1) : [];
    if (p.no && bare && opts.length >= 3 && opts.length <= 5 && opts.every((x) => x.trim() && plain(x).length <= 150)) {
      let cut = "";
      const one = (v = "") => {
        const x = noAds(tidy(keepGap(v.replace(/\n/g, ""))));
        cut += x.cut;
        return x.s;
      };
      out.push({ t: "q", ...base, s: "", q: { n: p.no, s: one(bare[2]), o: opts.map(one), a: "", e: "", x: "" }, ...(cut && { cut }), warn: NOKEY });
      if (cut) ads.push({ q: out[out.length - 1], s: plain(cut) });
      [last, count, keyless] = [p.no, count + 1, keyless + 1];
      continue;
    }
    if (!p.no || !a || o.length < 2 || [...a].some((c) => c.charCodeAt(0) - 65 >= o.length)) {
      bad++;
      if (p.no) [last, count] = [p.no, count + 1];
      out.push({ t: "p", ...base, s: tidy(s.replace(/\n/g, "")), warn: "这道题没拆对，要手动看一下" });
      continue;
    }
    let cut = "";
    const one = (v = "") => {
      const x = noAds(tidy(keepGap(v.replace(/\n/g, ""))));
      cut += x.cut;
      return x.s;
    };
    const q = { n: p.no, s: one(m ? m[2] : j![2]), o: o.map(one), a, e: one(m ? m[5] : j![4]), x: one(m?.[6]) };
    const from = last || (p.no > prev ? prev : 0);
    const warn = [p.no > from + 1 && `第 ${from + 1}${p.no > from + 2 ? ` 到 ${p.no - 1}` : ""} 题没读到，对一下原文`, pics.length && "这道题带图，图没放进题里，用之前看一眼"].filter(Boolean).join("。");
    out.push({ t: "q", ...base, s: "", q, ...(cut && { cut }), ...(warn && { warn }) });
    if (cut) ads.push({ q: out[out.length - 1], s: plain(cut) });
    last = p.no;
    count++;
  }
  tally();
  pin();
  // 广告常常每道题后面都有一句，只在第一处说一次
  if (ads.length) ads[0].q.warn = [ads[0].q.warn, `题里夹的广告去掉了 ${ads.length} 处，比如：${ads[0].s.slice(0, 40)}`].filter(Boolean).join("。");
  // 大半都没答案的不当题库（多半是讲义里带的练习，或者只有题目的卷子，那个另有办法配答案）
  return bad > qs.length * 0.1 || keyless > qs.length * 0.5 ? null : { pieces: out, extra: [...skip].map((l) => l.text).join("") };
}
