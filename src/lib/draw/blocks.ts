import type { PieceRow } from "@/lib/sourceTypes";
import { fileUrl } from "@/lib/ticketTypes";

/** 内容库里的一段，变成排版用的一块。字和顺序都不动 */
export interface Pic {
  src: string;
  w: number;
  h: number;
}
export interface Block {
  /** 内容库里第几段 */
  n: number;
  t: "h1" | "h2" | "h3" | "ex" | "p" | "tip" | "tb" | "img" | "op";
  s: string;
  lab?: string;
  g?: (string | null)[][];
  w?: number[];
  /** 选项：并在一起排，每一条还记着自己是第几段 */
  o?: { n: number; s: string }[];
  im?: Pic[];
  /** 在练习里：题干和解析不能拆到两张图上 */
  q?: boolean;
  /** 图最高多少：这一页剩的地方不够放原样大小时，缩一点放进去 */
  mh?: number;
}
export interface Fact {
  n: number;
  ym: string;
  d: string;
  /** 答案填回题干，填进去的字标红 */
  f: string;
  /** 题干和选项 */
  s: string;
  o: string[];
  a: string;
  /** 拓展里的一句 */
  x: string;
}
/** 改过的字：段落编号到新的文字 */
export type Edits = Record<string, string>;

export const bare = (s: string) => s.replace(/\[(?:\/|[kgaw][du]?|[du])\]/g, "").replace(/\[i\d+\]/g, "");

/** 截图放大了 4 倍存的（reader/upload.ts 的 SHOT）。有真实宽高就用真实的：整块的图去过白边，和原来的框不一样大 */
const pics = (p: PieceRow): Pic[] => (p.body.im ?? []).map((m) => ({ src: m.path ? fileUrl(m.path) : "", w: m.pw ? m.pw / 4 : m.x1 - m.x0, h: m.ph ? m.ph / 4 : m.y1 - m.y0 }));

/** 选项几行并成一组，标出哪些在练习里 */
export function toBlocks(rows: PieceRow[], ed: Edits = {}): Block[] {
  const out: Block[] = [];
  let q = false;
  for (const p of rows) {
    if (p.off || p.t === "h0" || p.t === "q") continue;
    const s = ed[p.n] ?? p.body.s;
    if (p.t === "ex") q = true;
    else if (/^h/.test(p.t)) q = false;
    const last = out[out.length - 1];
    if (/^[）)]。?$/.test(s) && last?.t === "p") {
      last.s = ed[last.n] ?? last.s + s;
      continue;
    }
    if (p.t === "p" && !p.body.im && /^[A-E][.、．]/.test(bare(s))) {
      if (last?.t === "op") last.o!.push({ n: p.n, s });
      else out.push({ n: p.n, t: "op", s: "", o: [{ n: p.n, s }], q });
      continue;
    }
    out.push({
      n: p.n,
      t: p.t,
      s,
      q,
      ...(p.body.lab && { lab: p.body.lab }),
      ...(p.body.g && { g: p.body.g.map((r, i) => r.map((c, j) => (c === null ? null : (ed[`${p.n}.${i}.${j}`] ?? c)))), w: p.body.w }),
      ...(p.body.im && { im: pics(p) }),
    });
  }
  return out;
}

const unpaired = (s: string) => ["“”", "（）", "《》"].some(([a, b]) => s.split(a).length !== s.split(b).length);
/** 拓展里挑一句短的，承接上文的不要，单独看会不知道在说谁 */
const pick = (x: string) => (bare(x).match(/[^。]+。/g) ?? []).find((s) => s.length >= 8 && s.length <= 46 && !/^([①-⑳]|\d|其|这|但|同时|此外|该|它|据|一是|二是|（)/.test(s.trim()) && !unpaired(s))?.trim() ?? "";

/** 一道题：答案能填回题干的，就能当速记用 */
export function toFact(p: PieceRow, ed: Edits = {}): Fact | null {
  const q = p.body.q;
  if (p.off || !q) return null;
  const at = (k: string, v: string) => ed[`${p.n}.${k}`] ?? v;
  const m = /^(\d{4}年\d{1,2}月)(\d{1,2}日)[，,]?/.exec(q.s);
  const s = (m ? q.s.slice(m[0].length) : q.s).replace(q.a.length > 1 ? "" : "（多选）", "");
  const blanks = (s.match(/（\s*）/g) ?? []).length;
  let f = "";
  if (q.a.length === 1 && blanks && !/(正确的|错误的|不属于|表述|说法|不包括|不正确|不是|下列)/.test(s)) {
    const v = blanks > 1 ? q.o["ABCDE".indexOf(q.a)]?.split("；") : [q.o["ABCDE".indexOf(q.a)]];
    if (v?.length === blanks && v.every(Boolean)) {
      let i = 0;
      f = bare(s).replace(/（\s*）/g, () => `[k]${bare(v[i++])}[/]`);
    }
  }
  return { n: p.n, ym: m?.[1] ?? "", d: m ? m[1].replace(/^\d{4}年/, "") + m[2] : "", f: f && at("f", f), s: at("s", s.replace(/（\s*）/g, "（　）")), o: q.o.map((o, i) => at("o" + i, o)), a: q.a, x: at("x", pick(q.x || "")) };
}
export const isShortFact = (x: Fact) => !!x.f && bare(x.f).length <= 78;
/** 一道题占多少地方：题干加选项的字数，题号和行距按 20 个字算 */
export const quizSize = (x: Fact) => bare(x.s).length + x.o.join("").length + 20;
/** 一道题大约排几行，切段用：题干和解析一行 44 个字，选项怎么分行和 forms.ts 一样，题和题之间算半行 */
export const quizLines = (x: Fact) => {
  const o = x.o.map((v) => bare(v).length);
  const per = o.reduce((n, v) => n + v, 0) <= 30 ? 4 : Math.max(...o) <= 12 ? 2 : 1;
  const text = (s: string) => Math.ceil(bare(s).length / 44);
  return text(x.s) + (per > 1 ? Math.ceil(x.o.length / per) : x.o.reduce((n, o) => n + text(o), 0)) + text(x.x) + 0.5;
};
/** 能上题目图的：有答案、有选项，不超过半页。漏一道买家都会看出来，所以多选、长题、几个空的都收 */
export const isShortQuiz = (x: Fact) => !!x.a && x.o.length > 1 && quizSize(x) <= 520;
