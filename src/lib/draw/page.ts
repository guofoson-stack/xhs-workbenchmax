"use client";
import { bare, isShortFact, isShortQuiz, type Block, type Fact } from "./blocks";
import { B, R, Y, banner, esc, memoFoot, memoHead, sidePage, topOf, type Ctx } from "./chrome";
import { FORM, manuscript, margin, news, type News } from "./forms";
import { DEN, type Den, type Lay, type Mode, type Sty, type Top } from "./meta";
import { FAMS, loadFonts, stage } from "./stage";

/** 把内容排进一张 1242 × 1656 的图。从头往下连着排，放满为止，不跳也不改字 */

export interface Drawn {
  html: string;
  /** 用到了内容库里哪几段 */
  used: number[];
  /** 底下还空多少 */
  left: number;
  /** 正文一共多高 */
  box: number;
  /** 知识点排到哪为止 */
  laid?: Laid;
  /** 哪些字用荧光笔、画线、画圈，拆成能改的元素时要用 */
  ink: Mark[];
}
export interface Ask {
  sty: Sty;
  /** N 是文字稿那一种（man.ts），松紧看 den */
  lay: Lay | "N";
  den?: Den;
  top: Top;
  mode: Mode;
  title: string;
  /** 标题底下那行小字：这张图讲的是哪一章。没有就写“知识点整理” */
  sub?: string;
  ctx: Ctx;
  /** 整篇一起改的：k 是重点字的颜色，不给就用样式自己的 */
  tune?: { k?: string };
  blocks?: Block[];
  facts?: Fact[];
  /** 一组（一道题、一条时政）绝不拆到两张图上。时政排成宽松时用：下一张是从下一条整条开始的，拆开了后半条就丢了 */
  whole?: boolean;
}

/** 横线纸和方格纸：每一行都要落在线上 */
const LINE: Partial<Record<Sty, number>> = { H1: 37, H5: 36 };
/** 宽松排版的行距，和 draw.css 的 .FE 一致 */
const LOOSE = 61;
export type Mark = [string, "h" | "u" | "o", string];
/** 哪些字用荧光笔、画线、画圈 */
const INK: Partial<Record<Sty, Mark[]>> = {
  H1: [[".a", "u", R], [".w", "u", R]],
  H2: [[".h1 span", "u", R], [".a", "h", Y], [".w", "u", R]],
  H4: [[".h1 span", "h", Y], [".a", "u", R], [".w", "u", R]],
  H5: [[".h1 span", "u", B], [".a", "h", "#ffe98f"], [".w", "h", "#ffe98f"]],
  H6: [[".h1 span", "h", "#bfe0ff"], [".a", "h", Y], [".w", "u", R]],
};
const inkNews = (s: Sty): Mark[] => (s.startsWith("M") ? [] : s === "H2" || s === "H7" ? [[".op .ok i", "o", R]] : [[".op .ok", "o", s === "T3" ? "#b3382c" : R]]);

const over = (b: HTMLElement) => b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 2;
const free = (b: HTMLElement) => Math.max(0, b.getBoundingClientRect().bottom - Math.max(0, ...[...b.children].map((e) => e.getBoundingClientRect().bottom)));

/** 夹在句子里的公式不把这一行撑高：比一行高不了多少的（带上下标、根号的），上下收进去，这一行和别的行一样高；
    真的高的（分数），横线纸和方格纸上让这一行正好占两格、三格，后面的字还落在线上，别的样式照它自己的高度。
    收进去以后上下两行的公式碰到一起的，下面那个不收。画布那边照着这里的上下留白画（scene.js 的 inImg） */
function snapFi(bd: HTMLElement, line?: number) {
  const fis = [...bd.querySelectorAll<HTMLElement>("img.fi")];
  if (!fis.length) return;
  const at = fis.map((e) => [e.offsetHeight, line ?? parseFloat(getComputedStyle(e.parentElement!).lineHeight)]);
  const tall = (h: number) => (line ? Math.ceil((h + 4) / line) * line : h);
  const set = (e: HTMLElement, h: number, box: number) => (e.style.margin = box === h ? "" : `${(box - h) / 2}px 0`);
  const tight = fis.filter((e, i) => {
    const [h, lh] = at[i];
    const fits = h <= lh * (line ? 1.3 : 1.12);
    set(e, h, fits ? Math.min(h, 20) : tall(h));
    return fits && h > lh;
  });
  if (tight.length < 2) return;
  const r = tight.map((e) => e.getBoundingClientRect());
  tight.forEach((e, i) => {
    if (r.slice(0, i).some((q) => q.bottom > r[i].top + 1 && q.top < r[i].top && q.left < r[i].right && q.right > r[i].left)) set(e, r[i].height, tall(r[i].height));
  });
}

const WIDE = 1130;
/** 考试名和标题各占一行，绝不折行：先一起缩小，缩得太多就分成上下两行 */
function fitTitle(e: HTMLElement, sty: Sty) {
  const [x, t] = ["X", "T"].map((k) => [...e.querySelectorAll<HTMLElement>(`[data-k=${k}]`)].find((n) => n.offsetWidth));
  if (!x || !t) return;
  for (const n of [x, t, x.parentElement!]) n.style.whiteSpace = "nowrap";
  const wide = (row: HTMLElement[]) => row[row.length - 1].getBoundingClientRect().right - row[0].getBoundingClientRect().left;
  const fit = (row: HTMLElement[]) => {
    const w = wide(row);
    if (w > WIDE) row.map((n) => [n, parseFloat(getComputedStyle(n).fontSize)] as const).forEach(([n, f]) => (n.style.fontSize = `${Math.floor((f * WIDE) / w)}px`));
  };
  const [a, b] = [x, t].map((n) => n.getBoundingClientRect());
  const stacked = b.top > a.top + a.height / 2;
  if (stacked) return [[x], [t]].forEach(fit);
  if (wide([x, t]) <= WIDE * 1.3) return fit([x, t]);
  const box = x.closest<HTMLElement>(".tt, .bt")!;
  // 横线纸和方格纸多出来的一行要正好是两格，后面的字才还落在线上
  box.style.setProperty("--more", `${(LINE[sty] ?? 34) * 2}px`);
  box.classList.add("two");
  [[x], [t]].forEach(fit);
}

/** 空的页：抬头、顶部、纸 */
function blank(a: Ask) {
  const { sty, ctx, title } = a;
  const e = document.createElement("div");
  const memo = sty.startsWith("M");
  e.className = `p ${sty} ${memo ? "mm" : sty === "H7" ? "hs" : sty.startsWith("H") ? "hh" : "tt1"} v11 m${a.top || "C"} ${a.mode === "F" ? `F F${a.lay}${a.lay === "N" ? ` d${a.den || "l"}` : ""}` : "Z"}`;
  const sheet = `<div class="sheet"><div class="in"><div class="tt"><span><span data-k="X">${esc(ctx.ex)}</span><b data-k="T">${esc(title)}</b></span></div><div class="bd"></div></div></div>`;
  e.innerHTML = memo
    ? `<div class="in">${memoHead(sty, ctx, title, a.sub || "知识点整理")}<div class="bd"></div>${memoFoot(sty)}</div>`
    : sty === "H7"
      ? sidePage(ctx, sheet)
      : (sty.startsWith("H") ? topOf(sty, a.top, ctx) : banner(sty, ctx, title)) + sheet;
  if (a.tune?.k && /^#[0-9a-f]{6}$/i.test(a.tune.k)) e.style.setProperty("--k", a.tune.k);
  stage().replaceChildren(e);
  fitTitle(e, sty);
  const bd = e.querySelector<HTMLElement>(".bd")!;
  // 文字稿有三档行距，横线、方格跟着行距走，第一条线从正文开始的地方算起
  const sh = a.lay === "N" && LINE[sty] ? e.querySelector<HTMLElement>(".sheet") : null;
  if (sh) sh.style.setProperty("--by", `${Math.round((bd.getBoundingClientRect().top - sh.getBoundingClientRect().top) % DEN[a.den || ""].u)}px`);
  return [e, bd] as const;
}

/* ---------- 知识点 ---------- */
/** 排到哪为止。part 是最后一块只放了前一截：表格放了几行（连表头），一段字放了几个字 */
export interface Laid {
  used: number[];
  /** 真放上去的有几块（不算最后那半块） */
  n: number;
  part?: { rows?: number; chars?: number };
  /** 这张图停在一道题的中间。1 是题和解析之间、解析的两段之间；2 是题干、选项被拆开了（整道题比一张图还长才会） */
  torn?: 1 | 2;
}
const head = (b?: Block) => !!b && /^h|ex/.test(b.t);
/** 两块是不是同一道题的 */
const same = (a: Block, b: Block) => a.grp != null && b.grp != null && Math.floor(a.grp) === Math.floor(b.grp);
/** 底下空出这么多（占正文的几成）就算一大片 */
const BLANK = 0.25;
function layBlocks(a: Ask, bd: HTMLElement): Laid {
  const l = a.blocks!.slice(0, 110);
  // 宽松的行距是 61，横线纸、方格纸的格子跟着放大（draw.css 的 .FE）
  const den = DEN[a.den || ""];
  const line = LINE[a.sty] && a.lay === "E" ? LOOSE : LINE[a.sty] && a.lay === "N" ? den.u : LINE[a.sty];
  const put = (u: Block[]) => {
    bd.innerHTML = a.lay === "N" ? manuscript(u, den.fs, bd.clientWidth) : a.sty === "H2" && (a.lay === "A" || a.lay === "B") ? margin(u, a.lay) : FORM[a.lay](u);
    snapFi(bd, line);
    if (line)
      bd.querySelectorAll<HTMLElement>(".im, :is(p, .ops, .tp):has(.fi)").forEach((e) => {
        e.style.height = `${Math.ceil(e.offsetHeight / line - 0.05) * line}px`;
      });
    return !over(bd);
  };
  let [lo, hi] = [0, l.length];
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (put(l.slice(0, m))) lo = m;
    else hi = m - 1;
  }
  /** 开头接着上一张的章节名不算内容 */
  const c0 = l[0]?.cr ? 1 : 0;
  /** 标题不留在最底下 */
  const up = (n: number) => {
    while (n > c0 && n < l.length && head(l[n - 1])) n--;
    return n;
  };
  /** 下一块是图，原样大小放不下、剩的地方还不小：缩一点放进去，最多缩到一半，再小就看不清了 */
  const squeeze = (u: Block[], b: Block) => {
    if (b.t !== "img" || !b.im?.[0] || u.length <= c0 || (put(u), free(bd)) <= 300) return null;
    const space = Math.floor(free(bd)) - 24;
    put([...u, b]);
    const full = [...bd.querySelectorAll<HTMLElement>(".im img")].pop()?.offsetHeight ?? 0;
    for (let h = Math.min(space, full); full && h >= full * 0.5; h -= 30) if (put([...u, { ...b, mh: h }])) return { ...b, mh: h };
    return null;
  };
  let n = lo;
  let part: Laid["part"];
  let tail: Block | null = null;
  const b = l[lo];
  /** 图放下了、它的图注没放下：把图缩一点，图和图注一起留在这张，不拆开 */
  const withCap = () => {
    const im = l[lo - 1];
    if (!b?.cap || !im || im.t !== "img" || !same(im, b) || (l[lo + 1] && same(l[lo + 1], b))) return false;
    put(l.slice(0, lo));
    const full = [...bd.querySelectorAll<HTMLElement>(".im img")].pop()?.offsetHeight ?? 0;
    for (let h = full - 30; full && h >= full * 0.5; h -= 30)
      if (put([...l.slice(0, lo - 1), { ...im, mh: h }, b])) {
        l[lo - 1] = { ...im, mh: h };
        n = lo + 1;
        return true;
      }
    return false;
  };
  if (b && !withCap()) {
    // 下一块是一道题里的：整道题留给下一张，不拆开。除非这道题自己就比一张图长
    const [g0, g1] = b.grp == null ? [lo, lo] : [l.findIndex((x) => same(x, b)), l.findLastIndex((x) => same(x, b)) + 1];
    if (g1 > g0 && up(g0) > c0 && put([...l.slice(0, c0), ...l.slice(g0, g1)])) {
      n = up(g0);
      // 这样会空出四分之一以上的：题干和选项留在这张，解析接到下一张；解析有几段的，放得下几段放几段
      put(l.slice(0, n));
      if (free(bd) > bd.clientHeight * BLANK)
        for (let m = lo; m > g0; m--)
          // 宽松一页放得少，一道长题整道挪走会空一大片：放得下几块放几块，题干和选项之间也可以断开
          if (((a.lay === "E" && !a.whole) || l[m].grp! % 1) && !l[m].cap && !head(l[m - 1])) {
            n = m;
            break;
          }
      // 解析里的图放不下：缩一点能放就放
      const small = n === lo ? squeeze(l.slice(0, lo), b) : null;
      if (small) {
        l[lo] = small;
        n = lo + 1;
      }
    } else {
      const u = l.slice(0, lo);
      const bare0 = lo <= c0;
      const room = () => (put(u), free(bd));
      // 文字稿：一张能放下的表不拆，整张挪到下一张图。只有这样会空出三分之一以上时才拆
      const h0 = up(lo);
      const whole = a.lay === "N" && b.t === "tb" && !bare0 && h0 > c0 && put(l.slice(h0, lo + 1)) && (put(l.slice(0, h0)), free(bd)) <= bd.clientHeight * 0.3;
      // 下一块是表格，剩的地方又大，就先放前几行。表头和第一行不分开；文字稿里也不只剩一行给下一张
      if (b.t === "tb" && !whole && (bare0 || room() > 260))
        for (let r = b.g!.length - (a.lay === "N" && b.g!.length > 4 ? 2 : 1); r > (bare0 ? 1 : 3); r--)
          if (put([...u, { ...b, g: b.g!.slice(0, r) }])) {
            tail = { ...b, g: b.g!.slice(0, r) };
            part = { rows: r };
            break;
          }
      const small = squeeze(u, b);
      if (small) {
        l[lo] = small;
        n = lo + 1;
      }
      // 下一块是一大段字，放不下、剩的地方又大（或者这一页就它一段）：先放前几句，停在句号上，剩下的下一张接着排
      if (b.t === "p" && (bare0 || room() > 300)) {
        const parts = b.s.split(/(?<=[。！？；])/);
        let [m0, m1] = [0, parts.length - 1];
        while (m0 < m1) {
          const m = (m0 + m1 + 1) >> 1;
          if (put([...u, { ...b, s: parts.slice(0, m).join("") }])) m0 = m;
          else m1 = m - 1;
        }
        if (m0 >= (bare0 ? 1 : 2)) {
          const s = parts.slice(0, m0).join("");
          tail = { ...b, s };
          part = { chars: s.length };
        }
      }
      if (!tail) {
        n = up(n);
        // 一块也放不下（一段没有句号的长字、一张很宽的表）：硬放一块，不然这张图是空的，后面也接不下去
        if (n <= c0) n = Math.max(lo, c0 + 1);
      }
    }
  }
  const u = [...l.slice(0, n), ...(tail ? [tail] : [])];
  put(u);
  // 后面那块放不下、空得多的，拉开得多一点
  // 宽松不拉段距：每一行都一样高，整页才能并成一个文本框
  if (!line && a.lay === "N") spread(bd, free(bd) > 150 ? 60 : 40);
  else if (!line && a.lay !== "E") spread(bd, free(bd) > 150 ? 34 : 18);
  const z = tail ?? (n > 0 && l[n] && same(l[n - 1], l[n]) ? l[n] : null);
  const torn = z?.grp == null ? 0 : z.grp % 1 ? 1 : 2;
  return { used: u.filter((x) => !x.cr).flatMap((x) => (x.o ? x.o.map((o) => o.n) : [x.n])), n, ...(part && { part }), ...(torn && { torn }) };
}
/** 底下还有空，就把段距拉开一点 */
function spread(bd: HTMLElement, max: number) {
  let [lo, hi] = [0, max * 2];
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    bd.style.setProperty("--g", `${m / 2}px`);
    if (over(bd)) hi = m - 1;
    else lo = m;
  }
  bd.style.setProperty("--g", `${lo / 2}px`);
}

/* ---------- 时政 ---------- */
/** 末行只剩一两个字的，收紧一点字距拉回上一行 */
function tidy(bd: HTMLElement) {
  bd.querySelectorAll<HTMLElement>(".e>span,.st>span").forEach((e) => {
    const u = parseFloat(getComputedStyle(e).lineHeight);
    const H = e.offsetHeight;
    if (H < u * 1.5 || e.style.letterSpacing) return;
    const r = document.createRange();
    r.selectNodeContents(e);
    const q = [...r.getClientRects()].filter((x) => x.width);
    const b = Math.max(...q.map((x) => x.bottom));
    if (Math.max(...q.filter((x) => x.bottom > b - u * 0.5).map((x) => x.right)) - e.getBoundingClientRect().left > u * 3.2) return;
    for (const s of [-0.2, -0.4, -0.6, -0.8, -1]) {
      e.style.letterSpacing = `${s}px`;
      if (e.offsetHeight < H - 4) return;
    }
    e.style.letterSpacing = "";
  });
}
function layNews(a: Ask, bd: HTMLElement) {
  const t = a.mode === "S" ? "S" : "Q";
  const l = a.facts!.filter(t === "S" ? isShortFact : isShortQuiz).slice(0, 60);
  const list = (u: Fact[]) => u.flatMap<News>((x, i) => [...(t === "S" && x.ym && (!i || u[i - 1].ym !== x.ym) ? [{ t: "h1" as const, s: x.ym }] : []), { ...x, t }]);
  const put = (u: Fact[]) => {
    bd.innerHTML = news(list(u));
    // 平7 圈的是选项的字母，圈比字母宽，后面留一点空，不压住选项的第一个字
    if (a.sty === "H7") bd.querySelectorAll(".op i").forEach((i) => i.after(" "));
    return !over(bd);
  };
  let [lo, hi] = [0, l.length];
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (put(l.slice(0, m))) lo = m;
    else hi = m - 1;
  }
  // 收紧末行后常能多放一两条
  for (; lo < l.length; lo++) {
    put(l.slice(0, lo + 1));
    tidy(bd);
    if (over(bd)) break;
  }
  let u = l.slice(0, lo);
  put(u);
  tidy(bd);
  // 还有空就往后找一条放得下的
  for (const x of l.slice(lo)) {
    if (free(bd) < 60) break;
    if ((t === "Q" || x.ym === u[u.length - 1]?.ym) && put([...u, x])) u = [...u, x];
  }
  put(u);
  tidy(bd);
  if (!LINE[a.sty]) spread(bd, 14);
  tidy(bd);
  return u.map((x) => x.n);
}

/* ---------- 笔迹 ---------- */
const smooth = (p: [number, number][]) =>
  p
    .map(([x, y], i) => {
      if (!i) return `M${x.toFixed(1)} ${y.toFixed(1)}`;
      const a = p[i - 2] || p[i - 1];
      const b = p[i - 1];
      const c = p[i];
      const d = p[i + 1] || c;
      return `C${[b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]].map((v) => v.toFixed(1)).join(" ")}`;
    })
    .join("");
/** 按字的位置画笔迹，粗细和弧度每一笔都略有不同 */
function ink(pg: HTMLElement, marks: Mark[]) {
  const sh = pg.querySelector<HTMLElement>(".sheet");
  if (!sh || !marks.length) return;
  let seed = 7;
  const rnd = (a = 1) => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * a;
  const O = sh.getBoundingClientRect();
  const lim = pg.querySelector(".bd")!.getBoundingClientRect().bottom;
  const lo: string[] = [];
  const up: string[] = [];
  for (const [q, kind, c] of marks)
    pg.querySelectorAll<HTMLElement>(q.split(",").map((x) => `.bd ${x}`).join(",")).forEach((e) => {
      const fs = parseFloat(getComputedStyle(e).fontSize);
      for (const r of [...e.getClientRects()].filter((r) => r.width > 8 && r.bottom < lim + 4)) {
        const x = r.left - O.left;
        const y = (r.top + r.bottom) / 2 - O.top;
        const W = r.width;
        if (kind === "h") lo.push(`<path d="${smooth([[x + 4, y + 2 + rnd(1.5)], [x + W / 2, y + 2 + rnd(1.5)], [x + W - 4, y + 2 + rnd(1.5)]])}" stroke="${c}" stroke-width="${fs * 0.92}" stroke-linecap="round" opacity=".8"/>`);
        else if (kind === "u") {
          const Y0 = y + fs * 0.58;
          const n = Math.max(2, Math.round(W / 130));
          up.push(`<path d="${smooth(Array.from({ length: n + 1 }, (_, i) => [x + 1 + ((W - 2) * i) / n, Y0 + rnd(1.6)]))}" stroke="${c}" stroke-width="2.8" stroke-linecap="round"/>`);
        } else {
          const sm = W < 48;
          const rx = W / 2 + (sm ? 4 : 5);
          const a0 = -2.2 + rnd(0.3);
          up.push(
            `<path d="${smooth(
              Array.from({ length: 15 }, (_, i) => {
                const a = a0 + (i / 14) * 6.75;
                const k = 1 + rnd(0.025) + i * 0.003;
                return [x + W / 2 - (sm ? 5 : 0) + Math.cos(a) * rx * k, y + 1 + Math.sin(a) * fs * 0.66 * k];
              }),
            )}" stroke="${c}" stroke-width="2.8" stroke-linecap="round"/>`,
          );
        }
      }
    });
  const box = (c: string, p: string[]) => (p.length ? `<svg class="ink ${c}" width="${O.width}" height="${O.height}" fill="none">${p.join("")}</svg>` : "");
  sh.insertAdjacentHTML("beforeend", box("lo", lo) + box("up", up));
}

const textOf = (a: Ask) => {
  const b = (a.blocks ?? []).slice(0, 110).map((x) => x.s + (x.lab ?? "") + (x.g?.flat().join("") ?? "") + (x.o?.map((o) => o.s).join("") ?? ""));
  const f = (a.facts ?? []).slice(0, 60).map((x) => x.ym + x.d + x.f + x.s + x.o.join("") + x.x);
  return a.title + a.ctx.ex + a.ctx.city + a.ctx.day + a.ctx.tabs.join("") + (a.ctx.chs?.list.join("") ?? "") + bare([...b, ...f].join(""));
};
/** 排一张。字体没到先等字体，量出来才准 */
export async function draw(a: Ask): Promise<Drawn> {
  await loadFonts(FAMS[a.sty], textOf(a));
  const [e, bd] = blank(a);
  const laid = a.mode === "F" ? layBlocks(a, bd) : undefined;
  const used = laid ? laid.used : layNews(a, bd);
  const marks = a.mode === "F" ? (INK[a.sty] ?? []) : inkNews(a.sty);
  ink(e, marks);
  const left = free(bd);
  const box = bd.clientHeight;
  const html = e.outerHTML;
  e.remove();
  return { html, used, left, box, ink: marks, ...(laid && { laid }) };
}

