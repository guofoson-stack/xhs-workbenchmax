"use client";
import { bare, isShortFact, isShortQuiz, type Block, type Fact } from "./blocks";
import { B, R, Y, banner, esc, memoFoot, memoHead, topOf, type Ctx } from "./chrome";
import { FORM, isAnswer, margin, news, type News } from "./forms";
import type { Lay, Mode, Sty, Top } from "./meta";
import { FAMS, loadFonts, stage } from "./stage";

/** 把内容排进一张 1242 × 1656 的图。从头往下连着排，放满为止，不跳也不改字 */

export interface Drawn {
  html: string;
  /** 用到了内容库里哪几段 */
  used: number[];
  /** 底下还空多少 */
  left: number;
  /** 哪些字用荧光笔、画线、画圈，拆成能改的元素时要用 */
  ink: Mark[];
}
export interface Ask {
  sty: Sty;
  lay: Lay;
  top: Top;
  mode: Mode;
  title: string;
  ctx: Ctx;
  blocks?: Block[];
  facts?: Fact[];
}

/** 横线纸和方格纸：每一行都要落在线上 */
const LINE: Partial<Record<Sty, number>> = { H1: 37, H5: 36 };
export type Mark = [string, "h" | "u" | "o", string];
/** 哪些字用荧光笔、画线、画圈 */
const INK: Partial<Record<Sty, Mark[]>> = {
  H1: [[".a", "u", R], [".w", "u", R]],
  H2: [[".h1 span", "u", R], [".a", "h", Y], [".w", "u", R]],
  H4: [[".h1 span", "h", Y], [".a", "u", R], [".w", "u", R]],
  H5: [[".h1 span", "u", B], [".a", "h", "#ffe98f"], [".w", "h", "#ffe98f"]],
  H6: [[".h1 span", "h", "#bfe0ff"], [".a", "h", Y], [".w", "u", R]],
};
const inkNews = (s: Sty): Mark[] => (s.startsWith("M") ? [] : s === "H2" ? [[".op .ok i", "o", R]] : [[".op .ok", "o", s === "T3" ? "#b3382c" : R]]);

const over = (b: HTMLElement) => b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 2;
const free = (b: HTMLElement) => Math.max(0, b.getBoundingClientRect().bottom - Math.max(0, ...[...b.children].map((e) => e.getBoundingClientRect().bottom)));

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
  e.className = `p ${sty} ${memo ? "mm" : sty.startsWith("H") ? "hh" : "tt1"} v11 m${a.top || "C"} ${a.mode === "F" ? `F F${a.lay}` : "Z"}`;
  e.innerHTML = memo
    ? `<div class="in">${memoHead(sty, ctx, title, "知识点整理")}<div class="bd"></div>${memoFoot(sty)}</div>`
    : `${sty.startsWith("H") ? topOf(sty, a.top, ctx) : banner(sty, ctx, title)}<div class="sheet"><div class="in"><div class="tt"><span><span data-k="X">${esc(ctx.ex)}</span><b data-k="T">${esc(title)}</b></span></div><div class="bd"></div></div></div>`;
  stage().replaceChildren(e);
  fitTitle(e, sty);
  return [e, e.querySelector<HTMLElement>(".bd")!] as const;
}

/* ---------- 知识点 ---------- */
function layBlocks(a: Ask, bd: HTMLElement) {
  const l = a.blocks!;
  const line = LINE[a.sty];
  const put = (u: Block[]) => {
    bd.innerHTML = a.sty === "H2" && (a.lay === "A" || a.lay === "B") ? margin(u, a.lay) : FORM[a.lay](u);
    if (line)
      bd.querySelectorAll<HTMLElement>(".im, :is(p, .ops, .tp):has(.fi)").forEach((e) => {
        e.style.height = `${Math.ceil(e.offsetHeight / line - 0.05) * line}px`;
      });
    return !over(bd);
  };
  let [lo, hi] = [0, Math.min(l.length, 110)];
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (put(l.slice(0, m))) lo = m;
    else hi = m - 1;
  }
  let u = l.slice(0, lo);
  put(u);
  // 下一块是表格，剩的地方又大，就先放前几行
  const b = l[lo];
  if (b?.t === "tb" && (!u.length || free(bd) > 260))
    for (let n = b.g!.length - 1; n > 3; n--)
      if (put([...u, { ...b, g: b.g!.slice(0, n) }])) {
        u = [...u, { ...b, g: b.g!.slice(0, n) }];
        break;
      }
  // 下一块是图，原样大小放不下、剩的地方还不小：缩一点放进去，最多缩到一半，再小就看不清了
  if (b?.t === "img" && b.im?.[0] && u.length && free(bd) > 300) {
    const room = Math.floor(free(bd)) - 24;
    put([...u, b]);
    const full = [...bd.querySelectorAll<HTMLElement>(".im img")].pop()?.offsetHeight ?? 0;
    for (let h = Math.min(room, full); full && h >= full * 0.5; h -= 30)
      if (put([...u, { ...b, mh: h }])) {
        u = [...u, { ...b, mh: h }];
        break;
      }
    put(u);
  }
  // 下一块是一大段字，放不下、剩的地方又大（或者这一页就它一段）：先放前几句，停在句号上，不留大片空白，也不让字从纸底下露出半行
  if (b?.t === "p" && !b.q && u.length === lo && (!u.length || free(bd) > 300)) {
    const parts = b.s.split(/(?<=[。！？；])/);
    let [m0, m1] = [0, parts.length - 1];
    while (m0 < m1) {
      const m = (m0 + m1 + 1) >> 1;
      if (put([...u, { ...b, s: parts.slice(0, m).join("") }])) m0 = m;
      else m1 = m - 1;
    }
    if (m0 >= (u.length ? 2 : 1)) u = [...u, { ...b, s: parts.slice(0, m0).join("") }];
    put(u);
  }
  // 标题不留在最底下；练习的题干和解析不拆开
  const cut = [...u];
  const last = () => cut[cut.length - 1];
  while (cut.length && (/^h|ex/.test(last().t) || (last().q && lo < l.length && !isAnswer(last()) && !cut.slice(-1).some((x) => /解析|答案/.test(x.s))))) cut.pop();
  if (cut.length && cut.length > u.length * 0.6) u = cut;
  else while (u.length > 1 && /^h|ex/.test(u[u.length - 1].t)) u = u.slice(0, -1);
  if (!u.length && l.length) u = [l[0]];
  put(u);
  // 后面那块放不下、空得多的，拉开得多一点
  if (!line) spread(bd, free(bd) > 150 ? 34 : 18);
  return u.flatMap((x) => (x.o ? x.o.map((o) => o.n) : [x.n]));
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
  const put = (u: Fact[]) => ((bd.innerHTML = news(list(u))), !over(bd));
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
  return a.title + a.ctx.ex + a.ctx.city + a.ctx.day + a.ctx.tabs.join("") + bare([...b, ...f].join(""));
};
/** 排一张。字体没到先等字体，量出来才准 */
export async function draw(a: Ask): Promise<Drawn> {
  await loadFonts(FAMS[a.sty], textOf(a));
  const [e, bd] = blank(a);
  const used = a.mode === "F" ? layBlocks(a, bd) : layNews(a, bd);
  const marks = a.mode === "F" ? (INK[a.sty] ?? []) : inkNews(a.sty);
  ink(e, marks);
  const left = free(bd);
  const html = e.outerHTML;
  e.remove();
  return { html, used, left, ink: marks };
}

