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
  /** 图注：跟着上面那张图，小字居中 */
  cap?: boolean;
  g?: (string | null)[][];
  w?: number[];
  /** 选项：并在一起排，每一条还记着自己是第几段 */
  o?: { n: number; s: string }[];
  im?: Pic[];
  /** 是哪一道题的。题干、图、选项是整数，这几块绝不拆到两张图上；答案和解析是同一个数加 0.5，一般也跟着题，只有那样会空出一大片时才接到下一张 */
  grp?: number;
  /** 接着上一张的章节名，不是这一张自己的内容 */
  cr?: boolean;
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

/**
 * 一整段都是一种颜色，等于没有重点：只留开头那个词的颜色（“公式：”“（2）中心对称图形：”），后面的字换回正文的颜色，字一个不改。
 * 短的一句（不到 40 个字）整句标色的照留。
 */
export const calm = (s: string): string => {
  const seg: { c: string; m: string; t: string }[] = [];
  let cur = ["", ""];
  for (const t of s.split(/(\[\/\]|\[(?:[kgaw][du]?|[du])\])/)) {
    const m = /^\[([kgaw]?)([du]?)\]$/.exec(t);
    if (t === "[/]") cur = ["", ""];
    else if (m) cur = [m[1], m[2]];
    else if (t) seg.push({ c: cur[0], m: cur[1], t });
  }
  const len = (t: string) => t.replace(/\[i\d+\]|\s/g, "").length;
  const all = seg.reduce((n, x) => n + len(x.t), 0);
  const c = "kgaw".split("").find((k) => seg.reduce((n, x) => n + (x.c === k ? len(x.t) : 0), 0) > all * 0.7);
  if (!c || all < 40) return s;
  const colon = bare(s).slice(0, 16).search(/[：:]/);
  let at = 0;
  const out = seg.flatMap((x) => {
    const from = at;
    at += x.t.replace(/\[i\d+\]/g, "").length;
    if (x.c !== c || at <= colon + 1) return [x];
    const cut = Math.max(0, colon + 1 - from);
    /* 开头那个词正好断在这一截中间（这一截里没有图才好断） */
    return cut && !/\[i\d+\]/.test(x.t) ? [{ ...x, t: x.t.slice(0, cut) }, { ...x, c: "", t: x.t.slice(cut) }] : [{ ...x, c: "" }];
  });
  return out.map((x) => (x.c || x.m ? `[${x.c}${x.m}]${x.t}[/]` : x.t)).join("");
};

/** 截图放大了 4 倍存的（reader/upload.ts 的 SHOT）。有真实宽高就用真实的：整块的图去过白边，和原来的框不一样大 */
const pics = (p: PieceRow): Pic[] => (p.body.im ?? []).map((m) => ({ src: m.path ? fileUrl(m.path) : "", w: m.pw ? m.pw / 4 : m.x1 - m.x0, h: m.ph ? m.ph / 4 : m.y1 - m.y0 }));

/** 选项几行并成一组，标出哪些在练习里 */
/* ---------- 一道题从哪到哪 ---------- */
const OPT = /^[A-E][.、．]/;
const STEM = /^(【例|例\s*\d|例题|\d+[.、．])/;
const ANS = /^※?(【(解析|答案|参考答案|详解)】|(正确|参考)?答案[：:是为]|解析[：:])/;
/** 题干到选项、答案之间最多隔几段（中间是材料、图） */
const FAR = 8;
/**
 * 认出每一道题占哪几段：题干、配图、选项记成同一个整数，答案和解析记成这个数加 0.5。
 * 只看得出是题的才算：带编号的知识点后面没有选项也没有答案，不算题。
 */
export function groupsOf(rows: PieceRow[]): Map<number, number> {
  const L = rows.filter((p) => !p.off && p.t !== "h0" && p.t !== "q");
  const out = new Map<number, number>();
  let [open, last, id, key] = [-1, -1, 0, -1];
  let [sure, ans, ex] = [false, false, false];
  const shut = () => {
    if (open >= 0 && sure) {
      for (let i = open; i <= last; i++) out.set(L[i].n, id + (key >= 0 && i >= key ? 0.5 : 0));
      id++;
    }
    [open, last, key, sure, ans] = [-1, -1, -1, false, false];
  };
  const kind = (p: PieceRow) => {
    if (p.t !== "p") return "";
    const s = bare(p.body.s).trim();
    return ANS.test(s) ? "a" : !p.body.im && OPT.test(s) ? "o" : STEM.test(s) ? "s" : "";
  };
  L.forEach((p, i) => {
    if (/^h/.test(p.t) || p.t === "ex") {
      shut();
      ex = p.t === "ex";
      return;
    }
    const k = kind(p);
    if (k === "s") {
      shut();
      [open, last] = [i, i];
      return;
    }
    if (k === "o" || k === "a") {
      // 答案后面又来选项，是下一道题；题干隔得太远的也不算同一道
      if (open < 0 || (ans && k === "o") || (!sure && i - open > FAR)) {
        shut();
        // 没有编号的题：往回找到题干，中间的图和表一起带上
        let j = i;
        while (j > 0 && i - j < 4 && !out.has(L[j - 1].n) && /^(img|tb)$/.test(L[j - 1].t)) j--;
        if (j > 0 && i - j < 4 && !out.has(L[j - 1].n) && L[j - 1].t === "p" && !kind(L[j - 1])) j--;
        open = j;
      }
      sure = true;
      if (k === "a" && !ans) key = i;
      ans ||= k === "a";
      last = i;
      return;
    }
    if (open < 0) return;
    // 还没到答案：是题干后面的材料和图。到了答案以后：练习里一直算到下一道题，别处就到此为止
    if (!ans) last = sure ? i : last;
    else if (ex) last = i;
    else shut();
  });
  shut();
  // 图注和它上面那张图不分开：图在哪道题里就跟到哪道题，不在题里的两个单独算一组
  L.forEach((p, i) => {
    const img = L[i - 1];
    if (!p.body.cap || p.t !== "p" || img?.t !== "img" || out.has(p.n)) return;
    if (!out.has(img.n)) out.set(img.n, id++);
    out.set(p.n, out.get(img.n)!);
  });
  return out;
}

/** 从一段的中间接着排时，前面开着的颜色记号要补上 */
export const openMark = (s: string, ch: number) => {
  let on = "";
  for (const m of s.slice(0, ch).matchAll(/\[(\/|[kgaw][du]?|[du])\]/g)) on = m[1] === "/" ? "" : m[0];
  return on;
};

export function toBlocks(rows: PieceRow[], ed: Edits = {}, grp?: Map<number, number>): Block[] {
  const out: Block[] = [];
  for (const p of rows) {
    if (p.off || p.t === "h0" || p.t === "q") continue;
    const s = ed[p.n] ?? p.body.s;
    const g = grp?.get(p.n);
    const last = out[out.length - 1];
    if (/^[）)]。?$/.test(s) && last?.t === "p") {
      last.s = ed[last.n] ?? last.s + s;
      continue;
    }
    if (p.t === "p" && !p.body.im && OPT.test(bare(s))) {
      if (last?.t === "op" && last.grp === g) last.o!.push({ n: p.n, s });
      else out.push({ n: p.n, t: "op", s: "", o: [{ n: p.n, s }], ...(g != null && { grp: g }) });
      continue;
    }
    out.push({
      n: p.n,
      t: p.t,
      s,
      ...(g != null && { grp: g }),
      ...(p.body.lab && { lab: p.body.lab }),
      ...(p.body.cap && p.t === "p" && { cap: true }),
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
