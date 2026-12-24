/* ---------- 手写批注卷：8 版，全部由代码排版和画笔迹 ----------
   一版 = 手写字 + 答案位置 + 笔色 + 印刷字 + 纸面，五样可以互相换着搭。
   批注数据 n：m 在印刷字上动笔 [位置,词,笔法,颜色,改正]，side 写在一行右边 [位置,文字,颜色]，block/card 占几行。
   位置：q 题干，1..n 题干里的小项，A-E 选项。笔法：o 圈，u 划线，s 划掉，x 打叉，h 荧光 */
import { SERIF as SE, SANS as SA, KAI as KA, esc, fit } from "./engine.js";
import { NEG, isJudge, matHtml, noOpt, picsHtml, said, showMat } from "./paper.js";
import { planPages } from "./pages.js";
const L = "ABCDE",
  CN = "一二三四五六七八九十";
export const POS = {
  left: { n: "题号左边", x0: 156, tw: 776, rb: 1064 },
  right: { n: "最右边", x0: 64, tw: 752, rb: 978 },
  circ: { n: "最右边，画圈", x0: 64, tw: 744, rb: 970 },
  br: { n: "题干括号里", x0: 74, tw: 800, rb: 1064 },
  opt: { n: "圈选项字母", x0: 80, tw: 790, rb: 1064 },
  tick: { n: "正确选项前打勾", x0: 126, tw: 770, rb: 1064 },
  foot: { n: "页面底部一条", x0: 80, tw: 790, rb: 1064, bot: 1312 },
  col: { n: "右侧批注栏", x0: 60, tw: 690, rb: 1064 },
};
export const INK = [
  { n: "蓝答案红批注", r: "#D0342C", b: "#23539F", ac: "#23539F", hl: "#FFE36B", cd: ["#D9762B", "#2F7F45", "#C6EDBB"] },
  { n: "红加黑", r: "#D0342C", b: "#2B2F36", ac: "#D0342C", hl: "#FFE36B", cd: ["#C0392B", "#3A3F47", "#FFE9A8"] },
  { n: "红加蓝，浅蓝荧光", r: "#D0342C", b: "#1D6FB8", ac: "#D0342C", hl: "#BFE8FF", cd: ["#C2447A", "#1D6FB8", "#FFD6E6"] },
  { n: "铅笔灰加红圈", r: "#4B4F57", b: "#4B4F57", ac: "#C4312B", hl: "", cd: ["#4B4F57", "#4B4F57", "#DDE0E4"] },
  { n: "全绿笔，粉荧光", r: "#187A4B", b: "#187A4B", ac: "#187A4B", hl: "#FFD0DC", cd: ["#D9762B", "#2F7F45", "#C6EDBB"] },
  { n: "红蓝，黄荧光", r: "#D0342C", b: "#23539F", ac: "#D0342C", hl: "#FFE36B", cd: ["#D0342C", "#23539F", "#FFE9A8"] },
  { n: "全紫笔，绿荧光", r: "#7A3FA8", b: "#7A3FA8", ac: "#7A3FA8", hl: "#D8F2B8", cd: ["#7A3FA8", "#5A5F69", "#E9D8F7"] },
  { n: "全红笔", r: "#D0342C", b: "#D0342C", ac: "#D0342C", hl: "", cd: ["#D0342C", "#23539F", "#FFE9A8"] },
];
export const VS = [
  { n: "左边大字母", font: "J7", ans: "left", ink: 0, pf: SE, fs: 21, title: "c" },
  { n: "右边大字母", font: "BQ", ans: "right", ink: 1, pf: SE, fs: 21, title: "l" },
  { n: "写在括号里", font: "PR", ans: "br", ink: 2, pf: SA, fs: 20.5, title: "c" },
  { n: "圈选项字母", font: "JN", ans: "opt", ink: 3, pf: KA, fs: 22, title: "l" },
  { n: "页脚答案条", font: "MY", ans: "foot", ink: 4, pf: SE, fs: 21, title: "c" },
  { n: "右侧批注栏", font: "HT", ans: "col", ink: 5, pf: SE, fs: 20.5, title: "l" },
  { n: "右边圈字母", font: "J8", ans: "circ", ink: 6, pf: KA, fs: 22, title: "c", paper: "line" },
  { n: "左边打勾", font: "BB", ans: "tick", ink: 7, pf: SA, fs: 20.5, title: "b" },
];
export const cfg = (d) => {
  const v = { ...VS[d.style], lh: 36.5, bot: 1388 };
  if (d.font) v.font = d.font;
  if (d.ans) v.ans = d.ans;
  if (d.ink != null) v.ink = d.ink;
  return { ...v, ...INK[v.ink], ...POS[v.ans], n: VS[d.style].n };
};
/* 笔迹 */
const seedOf = (s) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
};
function pen(pts, c, w, r) {
  const P = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)],
      b = pts[i],
      d = pts[i + 1],
      e = pts[Math.min(pts.length - 1, i + 2)],
      n = Math.max(4, Math.ceil(Math.hypot(d[0] - b[0], d[1] - b[1]) / 4));
    for (let k = 0; k < n; k++) {
      const t = k / n,
        f = (j) => 0.5 * (2 * b[j] + (d[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * d[j] - e[j]) * t * t + (3 * b[j] - a[j] - 3 * d[j] + e[j]) * t * t * t);
      P.push([f(0), f(1)]);
    }
  }
  P.push(pts.at(-1));
  const f1 = r() * 6,
    f2 = r() * 6,
    l = [],
    m = [];
  P.forEach((p, i) => {
    const q = P[Math.min(i + 1, P.length - 1)],
      o = P[Math.max(i - 1, 0)],
      dx = q[0] - o[0],
      dy = q[1] - o[1],
      d = Math.hypot(dx, dy) || 1,
      t = i / P.length,
      v = (w / 2) * (0.86 + 0.16 * Math.sin(t * 7 + f1) + 0.1 * Math.sin(t * 17 + f2)) * Math.min(1, 0.55 + t * 9) * Math.min(1, 0.3 + (1 - t) * 7);
    l.push([p[0] - (dy / d) * v, p[1] + (dx / d) * v]);
    m.push([p[0] + (dy / d) * v, p[1] - (dx / d) * v]);
  });
  return `<path d="M${l
    .concat(m.reverse())
    .map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1))
    .join("L")}Z" fill="${c}"/>`;
}
const j = (r, a) => (r() - 0.5) * 2 * a;
const ring = (b, c, r) => {
  const cx = b.x + b.w / 2 + j(r, 2),
    cy = b.y + b.h / 2 + j(r, 1.5),
    rx = b.w / 2 + 9 + r() * 5,
    /* 圈要把字整个包住：字越宽，椭圆两头越尖，上下就得鼓一点，不然两头会穿过字。最多鼓到碰不着上下两行 */
    ry = Math.min(b.h / 2 + 11, Math.max(b.h / 2 + 3 + r() * 3, b.h / 2 / Math.sqrt(1 - (b.w / 2 / rx) ** 2) + 1.5)),
    s = -2.2 + j(r, 0.35),
    n = 13,
    tot = 6.5 + r() * 0.5,
    p = [];
  for (let i = 0; i <= n; i++) {
    const a = s + (tot * i) / n,
      g = 1 + (i / n - 0.4) * 0.09;
    p.push([cx + Math.cos(a) * rx * g + j(r, 1), cy + Math.sin(a) * ry * g + j(r, 0.7)]);
  }
  return pen(p, c, 2.6, r);
};
const under = (b, c, r) => {
  const y = b.y + b.h + 2.5,
    n = Math.max(3, Math.round(b.w / 60)),
    p = [];
  for (let i = 0; i <= n; i++) p.push([b.x - 3 + ((b.w + 7) * i) / n, y + j(r, 1) + (i / n) * j(r, 1.4)]);
  return pen(p, c, 2.4, r);
};
const strike = (b, c, r) =>
  pen(
    [
      [b.x - 3, b.y + b.h * 0.62 + j(r, 2)],
      [b.x + b.w * 0.45, b.y + b.h * 0.5 + j(r, 1.5)],
      [b.x + b.w + 4, b.y + b.h * 0.4 + j(r, 2)],
    ],
    c,
    2.6,
    r,
  );
const cross = (b, c, r) => {
  const cx = b.x + b.w / 2,
    cy = b.y + b.h / 2,
    s = 13;
  return (
    pen(
      [
        [cx - s, cy - s * 0.8 + j(r, 2)],
        [cx + j(r, 1), cy],
        [cx + s * 0.9, cy + s],
      ],
      c,
      2.6,
      r,
    ) +
    pen(
      [
        [cx + s, cy - s + j(r, 2)],
        [cx, cy + j(r, 1)],
        [cx - s * 0.9, cy + s * 0.9],
      ],
      c,
      2.6,
      r,
    )
  );
};
const hi = (b, r, c) => {
  if (!c) return "";
  const y = b.y - 1,
    h = b.h + 2;
  return `<path d="M${b.x - 3} ${y + j(r, 1)}L${b.x + b.w * 0.5} ${y + j(r, 0.8)}L${b.x + b.w + 3} ${y + j(r, 1)}Q${b.x + b.w + 6} ${y + h / 2} ${b.x + b.w + 2} ${y + h + j(r, 1)}L${b.x + b.w * 0.4} ${y + h + j(r, 0.8)}L${b.x - 4} ${y + h + j(r, 1)}Q${b.x - 6} ${y + h / 2} ${b.x - 3} ${y}Z" fill="${c}" opacity=".78"/>`;
};
const LT = {
  "√": [
    [
      [2, 22],
      [9, 25],
      [13, 37],
      [20, 15],
      [31, 1],
    ],
  ],
  "×": [
    [
      [4, 7],
      [15, 21],
      [27, 36],
    ],
    [
      [27, 6],
      [15, 20],
      [3, 37],
    ],
  ],
  A: [
    [
      [14, 0],
      [9, 16],
      [1, 40],
    ],
    [
      [14, 0],
      [20, 17],
      [29, 39],
    ],
    [
      [4, 25],
      [14, 24],
      [27, 22],
    ],
  ],
  B: [
    [
      [5, 2],
      [4, 20],
      [3, 40],
    ],
    [
      [4, 3],
      [20, 0],
      [22, 10],
      [7, 18],
    ],
    [
      [7, 18],
      [27, 18],
      [26, 35],
      [2, 40],
    ],
  ],
  C: [
    [
      [27, 5],
      [17, 0],
      [4, 12],
      [3, 29],
      [14, 39],
      [29, 33],
    ],
  ],
  D: [
    [
      [5, 2],
      [5, 20],
      [3, 39],
    ],
    [
      [0, 4],
      [17, 1],
      [31, 15],
      [23, 34],
      [2, 40],
    ],
  ],
  E: [
    [
      [27, 2],
      [14, 2],
      [5, 3],
    ],
    [
      [5, 3],
      [4, 21],
      [4, 39],
    ],
    [
      [5, 20],
      [14, 19],
      [23, 18],
    ],
    [
      [4, 39],
      [16, 39],
      [28, 37],
    ],
  ],
};
const letter = (a, x, y, s, c, r) =>
  [...a]
    .map((l, i) =>
      (LT[l] || [])
        .map((k) =>
          pen(
            k.map((p) => [x + (p[0] + i * 36) * s + j(r, 1.3), y + p[1] * s + j(r, 1.3)]),
            c,
            3.2,
            r,
          ),
        )
        .join(""),
    )
    .join("");
const tick = (x, y, s, c, r) =>
  pen(
    [
      [x, y + 14 * s + j(r, 1.5)],
      [x + 5 * s, y + 20 * s],
      [x + 9 * s, y + 26 * s + j(r, 1)],
      [x + 17 * s, y + 12 * s],
      [x + 31 * s + j(r, 2), y - 2 * s + j(r, 2)],
    ],
    c,
    3.3,
    r,
  );
const brace = (x, y1, y2, c, r) => {
  const m = (y1 + y2) / 2;
  return pen(
    [
      [x, y1],
      [x + 7, y1 + 5],
      [x + 7, m - 8],
      [x + 14, m],
      [x + 7, m + 8],
      [x + 7, y2 - 5],
      [x, y2],
    ],
    c,
    2.3,
    r,
  );
};
/* 手写字：字号倍数、字距、笔画加粗、估宽倍数；没有的符号用楷体补 */
const FT = {
    J8: [1, -0.09, 0.45, 1],
    J7: [1, -0.075, 0.45, 1],
    BQ: [1.08, -0.02, 0.5, 1.14],
    PR: [1.08, -0.06, 0.3, 1.06],
    MY: [1, -0.07, 0, 1],
    JN: [1.02, -0.09, 0.5, 1],
    HT: [1.02, -0.05, 0.2, 1.04],
    BB: [0.98, 0, 0, 1],
  },
  DOT = { MY: ";font-family:'WB Hand J7';margin:0 .12em 0 .06em", JN: ";font-family:'WB Hand J7';margin:0 .1em 0 0", J7: ";margin:0 .13em 0 .06em", J8: ";margin:0 .13em 0 .06em" };
const MISS = /[≥≤→＋－×÷＝≈％①-⑨]/;
const wd = (t, k = 1) => [...t].reduce((a, c) => a + (c.charCodeAt(0) < 256 ? 0.55 : 0.97), 0) * k;
const show = (t, f) =>
  t
    .replace(/，/g, "  ")
    .replace(/：/g, ": ")
    .replace(/！/g, "! ")
    .replace(/、/g, f[0] === "J" ? " " : "、")
    .replace(/＋/g, "+")
    .replace(/－/g, "-")
    .replace(/＝/g, "=");
const wr = (v, key, src, t, x, y, s, c, r) => {
  const f = v.font,
    cs = [...show(t, f)]
      .map(
        (ch) =>
          `<span style="display:inline-block;transform:translateY(${j(r, 0.9).toFixed(1)}px) scale(${(1 + j(r, 0.03)).toFixed(3)})${ch === "." ? DOT[f] || "" : MISS.test(ch) ? ";font-family:'WB Kai';letter-spacing:0" : ""}">${ch === "　" ? "\u2003" : ch === " " ? "\u00a0" : esc(ch)}</span>`,
      )
      .join("");
  return `<div class="hw"${key ? ` data-f="${key}" data-b="${src}"` : ""} style="position:absolute;left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;white-space:nowrap;font-family:'WB Hand ${f}','WB Kai';font-size:${s * FT[f][0]}px;line-height:${Math.round(s * 1.25)}px;letter-spacing:${FT[f][1]}em;color:${c};-webkit-text-stroke:${FT[f][2]}px ${c};transform:rotate(${j(r, 0.55).toFixed(2)}deg);transform-origin:left center">${cs}</div>`;
};
/* 没有批注时的基本标记：题干关键词、正确选项 */
/* 只圈反着问的和问“最”的。“正确、符合、属于”这种正着问的不圈：圈了等于没圈，判断题里还会圈到陈述句中间的词 */
const KEY = /不正确|不相符|不符合|不属于|不恰当|不准确|不合适|不包括|不能[^（，。]{2,4}|错误|有误|最恰当|最准确|最能[^（，。]{2,4}|最适合|最为[^（，。]{2}/g;
/** 右侧批注栏还没写批注时，先放卷子自己的解析（印刷体，原文照放）。一行 14 个字，最多 9 行：太长就只放前面几句，断在句子结尾 */
const WHY = 14 * 9;
const why = (q) => {
  const t = (q.e || "").split("\n").join("").trim();
  if (t.length <= WHY) return t;
  const cut = Math.max(t.lastIndexOf("。", WHY - 1), t.lastIndexOf("；", WHY - 1));
  return cut > 20 ? t.slice(0, cut + 1) : "";
};
export const base = (q) => {
  const m = [],
    t = q.q.find((t) => /（　　）|？/.test(t)) ?? q.q[0],
    k = [...t.matchAll(KEY)].at(-1),
    at = q.q.indexOf(t);
  /* 判断题的题干是一句陈述，不是提问，里面的“错误”“不能”不是提问的词 */
  if (k && !isJudge(q.o)) m.push([at ? String(at) : "q", k[0], "o", "b"]);
  const o = q.o[L.indexOf(q.a)];
  if (q.a.length === 1 && o && o.length <= 26 && !NEG.test(t)) m.push([q.a, o, "h"]);
  return { m, side: [], why: why(q) };
};
/* 印刷部分 */
const grid = (q, v) => {
  const w = Math.max(...q.o.map((t) => [...t].reduce((a, c) => a + (c.charCodeAt(0) < 256 ? 0.55 : 1), 2.4) * v.fs));
  return w < v.tw / 4 - 10 ? 4 : w < v.tw / 2 - 10 ? 2 : 1;
};
const colRows = (n) => {
  let k = 0;
  const f = (t) => (k += wd(t) > 12.2 ? 2 : 1);
  (n.block || []).forEach((b) => (b[4] ? f("AB " + b[2].join("")) : b[2].forEach((t) => f("A " + t))));
  (n.side || []).forEach((s) => f("A " + s[1]));
  return k * 30 + (n.card ? (n.card[2].length - 1) * 25.5 : 0) + (n.why ? Math.ceil(n.why.length / 14) * 25 : 0);
};
const qHtml = (q, src, no, v, n, lh = v.lh) => {
  const g = grid(q, v),
    mh = v.ans === "col" ? 58 + colRows(n) : 0;
  return (
    `<div class="q" data-b="${src}" data-g="${g}" style="min-height:${mh}px">` +
    q.q.map((t, i) => `<div class="l" data-l="${i || "q"}">${i ? "" : `<span>${no}.</span>`}<span data-p="1" data-f="h|${src}|q|${i}">${esc(t)}</span></div>`).join("") +
    picsHtml(q, v.tw, { lh, lh0: v.lh, blend: !!v.paper }) +
    `<div style="display:grid;grid-template-columns:repeat(${g},1fr)">` +
    (noOpt(q.o) ? [] : q.o).map((t, i) => `<div class="l" data-l="${L[i]}"><span data-k="1">${L[i]}.</span><span data-p="1" data-f="h|${src}|o|${i}">${esc(t)}</span></div>`).join("") +
    "</div></div>"
  );
};
const secHtml = (name, secs, v, first, lh) =>
  `<div class="sec" style="font:700 24px/${first ? 50 : v.paper ? lh : 44}px ${v.pf === KA ? KA : SA}">${secs.length > 1 || CN[secs.indexOf(name)] ? CN[Math.max(0, secs.indexOf(name))] + "、" : ""}${esc(name)}</div>`;
const host = document.createElement("div");
host.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden";
host.innerHTML = "<div></div><span>字</span>";
document.body.append(host);
const H0 = host.firstChild;
/** 页面被藏起来时（切到别的菜单），浏览器不排版，量不到字的位置。这时不能排图，要等它重新显示 */
export const canMeasure = () => host.lastChild.getClientRects().length > 0;
const rects = (g, fs) => {
  const o = [];
  for (const r of g.getClientRects()) {
    if (r.width < 1) continue;
    const p = o.at(-1),
      h = fs * 1.08,
      y = r.y + (r.height - h) / 2;
    if (p && Math.abs(p.y - y) < 4) p.w = r.right - p.x;
    else o.push({ x: r.x, y, w: r.width, h });
  }
  return o;
};
/* 批注落到纸上 */
function annotate(root, d, v, warn) {
  let back = "",
    ink = "",
    txt = "";
  const RED = v.r,
    BLU = v.b,
    A = v.ans,
    FS = v.fs,
    K = FT[v.font][3],
    boxes = [];
  const print = [...root.querySelectorAll(".l")].flatMap((l) => {
    const g = document.createRange();
    g.selectNodeContents(l);
    return rects(g, FS);
  });
  /* 题里的图也算印刷的东西：批注不能压在图上 */
  for (const m of root.querySelectorAll(".pic img")) {
    const b = m.getBoundingClientRect();
    print.push({ x: b.x, y: b.y, w: b.width, h: b.height });
  }
  const hit = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 3 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 5;
  const one = (q) => {
    const s = q.dataset.b,
      Q = d.qs[s],
      a = (d.marks && d.notes[s]) || base(Q),
      r = seedOf("n" + s + v.font + A),
      b0 = q.getBoundingClientRect(),
      gc = +q.dataset.g,
      no = q.querySelector(".l span").textContent.slice(0, -1);
    const line = (l) => q.querySelector(`[data-l="${l}"]`),
      find = (l, t) => {
        const n = line(l)?.querySelector("[data-p]")?.firstChild,
          i = n ? n.data.indexOf(t) : -1;
        if (i < 0 || !t) return [];
        const g = document.createRange();
        g.setStart(n, i);
        g.setEnd(n, i + t.length);
        return rects(g, FS);
      };
    // 一行字的结尾。整行被删空时，用这一行原来的位置
    const end = (l) => {
        const n = line(l) || q,
          g = document.createRange();
        g.selectNodeContents(n);
        const b = n.getBoundingClientRect();
        return rects(g, FS).at(-1) || { x: b.x, y: b.y + (v.lh - FS * 1.08) / 2, w: 0, h: FS * 1.08 };
      },
      lastStem = String(Q.q.length - 1).replace(/^0$/, "q"),
      ay = b0.y + 8 + j(r, 4);
    /* 判断题不印选项：答案写 √ 或 ×；本来圈选项、在选项前打勾的版式，改写在括号里。选项在图里的题也是 */
    const JG = isJudge(Q.o),
      NO = noOpt(Q.o),
      AN = said(Q),
      /* 判断题常常只有一行：写在页边的 √ × 按这道题的高度缩一点，不然上下两题的记号叠在一起 */
      fit = (k) => (JG ? Math.min(k, Math.max(0.55, (b0.height - 6) / 40)) : k);
    if (A === "left") ink += letter(AN, v.x0 - 74 + j(r, 5) - (Q.a.length - 1) * 20, ay, fit(Q.a.length > 1 ? 0.8 : 1.12), v.ac, r);
    if (A === "right") ink += letter(AN, 1010 + j(r, 4) - (Q.a.length - 1) * 14, ay, fit(Q.a.length > 1 ? 0.7 : 1.2), v.ac, r);
    if (A === "circ") {
      const cx = 1000 + j(r, 4);
      /* 圈比字母还要大一圈，一行高的题再收一点 */
      const k = (fit(0.9) / 0.9) * (JG && b0.height < 50 ? 0.8 : 1);
      ink += letter(AN, cx, ay + 4 * k, (Q.a.length > 1 ? 0.6 : 0.9) * k, v.ac, r) + ring({ x: cx - 3 * k, y: ay - 2 * k, w: (Q.a.length > 1 ? 46 : 32) * k, h: 46 * k }, v.ac, r);
    }
    if (A === "col") ink += letter(AN, 800 + j(r, 4), ay - 3, 1, v.ac, r);
    if (A === "br" || (NO && (A === "opt" || A === "tick"))) {
      let h = null;
      for (const l of ["q", ...Q.q.slice(1).map((_, i) => String(i + 1))]) h = h || find(l, "　　")[0];
      if (h) ink += letter(AN, h.x + h.w / 2 - 10 - (Q.a.length - 1) * 12, h.y - 4 + j(r, 1.5), Q.a.length > 1 ? 0.6 : 0.76, v.ac, r);
      else {
        const e = end(lastStem);
        ink += letter(AN, e.x + e.w + 14, e.y - 6, 0.9, v.ac, r);
      }
    }
    if (A === "opt" || A === "tick")
      for (const l of Q.a) {
        const e = line(l)?.querySelector("[data-k]");
        if (!e) continue;
        const g = document.createRange();
        g.setStart(e.firstChild, 0);
        g.setEnd(e.firstChild, 1);
        const h = rects(g, FS)[0] || end(l);
        if (A === "tick") ink += tick(gc > 1 && l !== "A" ? h.x - 30 : v.x0 - 58 + j(r, 3), h.y - (gc > 1 && l !== "A" ? 6 : 10), gc > 1 && l !== "A" ? 0.85 : 1.35, v.ac, r);
        else ink += ring({ x: h.x + 1, y: h.y - 1, w: h.w - 2, h: h.h + 2 }, v.ac, r) + ring({ x: h.x, y: h.y - 2, w: h.w + 1, h: h.h + 4 }, v.ac, r);
      }
    const ovs = [];
    (a.m || []).forEach(([l, t, k, c, ov], mi) => {
      const bs = find(l, t),
        col = c === "r" ? RED : BLU;
      if (!bs.length) return;
      /* 折了行的、一长串的不画圈，改成下面画线：圈太扁会穿过字 */
      if (k === "o" && (bs.length > 1 || bs[0].w > 170)) k = "u";
      bs.forEach((b) => {
        if (k === "h") back += hi(b, r, v.hl);
        else ink += (k === "o" ? ring : k === "u" ? under : k === "x" ? cross : strike)(b, col, r);
      });
      if (ov != null && ov !== "") {
        const b = { ...bs[0] };
        if (k === "x") {
          b.x += 44;
          b.y -= 3;
        }
        if (k === "o") b.y -= 5;
        if (k === "o" && A === "br" && l === "A") {
          b.x += 58;
          b.y += 3;
        }
        const w = wd(show(ov, v.font), K) * 18.5,
          x = Math.max(v.x0, Math.min(b.x + b.w / 2 - w / 2 + 4, v.rb - 2 - w));
        ovs.push({ x, y: b.y - 18, w, h: 18 });
        txt += wr(v, `n|${s}|m|${mi}`, s, ov, x, b.y - 18.5, 19, col, r);
      }
    });
    boxes.push(...ovs);
    if (A === "col") {
      let y = ay + 45;
      const put = (key, t, pre) => {
        const f = pre + t;
        let ls = [f];
        if (wd(f) > 12.2) {
          const cs = [...f],
            m = f.indexOf("，");
          if (m > 3 && wd(f.slice(0, m)) <= 12.2 && wd(f.slice(m + 1)) <= 12.2) ls = [f.slice(0, m), f.slice(m + 1)];
          else {
            const half = Math.max(wd(f) / 2, Math.min(12.2, wd(f) - 12.2));
            let k = 0,
              w = 0;
            while (w < half && k < cs.length) {
              w += cs[k].charCodeAt(0) < 256 ? 0.55 : 0.97;
              k++;
            }
            ls = [cs.slice(0, k).join(""), cs.slice(k).join("")];
          }
        }
        ls.forEach((x, i) => {
          txt += wr(v, key, s, x, 800 + (i ? 22 : 0) + j(r, 2), y, Math.min(22, 262 / wd(x, K)), BLU, r);
          y += 30;
        });
      };
      const lab = (l) => (l === "q" ? "" : (/\d/.test(l) ? "①②③④⑤⑥⑦⑧⑨"[l - 1] : l) + " "),
        it = [
          ...(a.block || []).map(([f, g, ls, , br], bi) => [
            f,
            () => (br ? put(null, ls.join(""), f + g + " ") : ls.forEach((t, ti) => put(`n|${s}|block|${bi}|${ti}`, t, f === g ? lab(f) : ""))),
          ]),
          ...(a.side || []).map(([l, t], si) => [l, () => put(`n|${s}|side|${si}`, t, lab(l))]),
        ].sort((p, q) => (p[0] === "q" ? -1 : q[0] === "q" ? 1 : p[0] < q[0] ? -1 : 1));
      it.forEach((x) => x[1]());
      if (a.card)
        a.card[2].forEach((t, i) => {
          if (i) {
            txt += wr(v, null, s, t.replace(/\*\*/g, ""), 802 + j(r, 2), y + 2, 19, RED, r);
            y += 25.5;
          }
        });
      if (a.why) txt += `<div style="position:absolute;left:800px;top:${y.toFixed(1)}px;width:246px;font:17px/25px ${KA};color:${BLU};text-align:justify">${esc(a.why)}</div>`;
      ink += under({ x: 800, y: b0.bottom - 12, w: 244, h: 0 }, "#C9CED6", r);
      return;
    }
    // 短批注：选项单独一行就写在它右边；几个选项排在一行，就写在这一行最右边或题干末尾
    const busy = {},
      room0 = (l) => {
        const e = end(l);
        return v.rb - e.x - e.w - 16;
      };
    (a.side || []).forEach(([l0, t0, c, from], si) => {
      let l = l0,
        t = t0;
      if (l === "q" || !line(l)) {
        l = lastStem;
      }
      if (gc > 1 && /[A-E]/.test(l)) {
        t = l + (t.startsWith(l) ? "" : " ") + t.replace(new RegExp("^" + l + "\\s*"), "");
        const i = L.indexOf(l),
          row = Math.floor(i / gc),
          e = L[Math.min(Q.o.length, (row + 1) * gc) - 1];
        const S = [
          e,
          ...L.slice(0, Q.o.length)
            .split("")
            .filter((_, k) => (k + 1) % gc === 0),
          lastStem,
        ].filter((x, k, z) => z.indexOf(x) === k && !busy[x]);
        l = S.find((x) => room0(x) >= wd(t, K) * 18) || S.find((x) => room0(x) >= wd(t, K) * 9.5);
        if (!l) {
          warn.push(`第 ${no} 题的批注“${t0}”放不下，可以改短`);
          return;
        }
      }
      if (busy[l]) {
        warn.push(`第 ${no} 题的批注“${t0}”放不下，可以改短`);
        return;
      }
      busy[l] = 1;
      const col = c === "b" ? BLU : RED,
        key = `n|${s}|side|${si}`,
        e = { ...end(l) },
        w = wd(show(t, v.font), K);
      const hv = ovs.find((o) => o.y > e.y + 6 && o.y < e.y + 30 && o.x + o.w > e.x + e.w + 8 && o.x < e.x + e.w + 20 + w * 22);
      if (hv && !from && v.rb - hv.x - hv.w - 24 > w * 18) e.w = hv.x + hv.w - e.x - 4;
      const room = v.rb - e.x - e.w - 16,
        sz = Math.min(24, Math.floor(room / w));
      if (sz < 19) {
        const cs = [...t],
          m = t.indexOf("，"),
          k = m > 1 && m < cs.length - 2 ? m + 1 : Math.ceil(cs.length / 2),
          two = [t.slice(0, k).replace(/，$/, ""), t.slice(k)],
          s2 = Math.min(18, Math.floor(room / Math.max(...two.map((x) => wd(show(x, v.font), K)))));
        if (s2 < 15) {
          warn.push(`第 ${no} 题的批注“${t0}”放不下，可以改短`);
          return;
        }
        two.forEach((x, i) => (txt += wr(v, key, s, x, e.x + e.w + 14 + i * 5, e.y - 10 + i * 18.5, s2, col, r)));
        return;
      }
      const nx = e.x + e.w + 14 + r() * 6 + (from ? 16 : 0);
      if (from) {
        const b = find(l, from)[0];
        if (b) {
          const x1 = b.x + b.w * 0.6,
            y1 = b.y + b.h + 5,
            x2 = nx - 6,
            y2 = e.y + 16;
          ink +=
            pen(
              [
                [x1, y1],
                [x1 + (x2 - x1) * 0.3, y1 + 7],
                [x1 + (x2 - x1) * 0.75, y1 + 6],
                [x2, y2],
              ],
              col,
              2.1,
              r,
            ) +
            (() => {
              const g = Math.atan2(y2 - y1 - 6, (x2 - x1) * 0.25),
                h = (d) => [x2 - 12 * Math.cos(g + d), y2 - 12 * Math.sin(g + d)];
              return pen([h(0.5), [x2, y2], h(-0.5)], col, 2.1, r);
            })();
        }
      }
      txt += wr(v, key, s, t, nx, e.y - 3 + j(r, 2), sz, col, r);
      boxes.push({ x: nx, y: e.y, w: w * sz, h: 20, t });
    });
    /* 这几行中间夹着图的，批注写到图的右边去 */
    const picRight = (y1, y2) => [...q.querySelectorAll(".pic img")].map((m) => m.getBoundingClientRect()).filter((b) => b.bottom > y1 && b.top < y2).map((b) => b.right);
    const all = "q123456789ABCDE",
      span = (f, g) =>
        [...q.querySelectorAll(".l")]
          .filter((e) => {
            const i = all.indexOf(e.dataset.l);
            return i >= all.indexOf(f) && i <= all.indexOf(g);
          })
          .map((e) => end(e.dataset.l));
    (a.block || []).forEach(([f, g, ls, c, br], bi) => {
      const es = span(f, g);
      if (!es.length) return;
      const y1 = es[0].y,
        y2 = es.at(-1).y + FS,
        x = Math.max(...es.map((e) => e.x + e.w), ...picRight(y1, y2)) + 16,
        col = c === "r" ? RED : BLU;
      let xx = x;
      if (br) {
        ink += brace(x, y1 + 2, y2, col, r);
        xx = x + 22;
      }
      const w = Math.max(...ls.map((t) => wd(show(t, v.font), K))),
        sz = Math.min(23, Math.floor((v.rb - xx) / w)),
        lh = Math.min(33, Math.max(sz * 1.22, (y2 - y1) / ls.length));
      if (sz < 14) {
        warn.push(`第 ${no} 题的批注放不下，可以改短`);
        return;
      }
      const top = (y1 + y2) / 2 - (lh * ls.length) / 2;
      ls.forEach((t, i) => (txt += wr(v, `n|${s}|block|${bi}|${i}`, s, t, xx + j(r, 2), top + i * lh, sz, col, r)));
    });
    if (a.card && (a.cx || 0) + 240 < v.rb && span(a.card[0], a.card[1]).length) {
      const [f, g, ls] = a.card,
        es = [...q.querySelectorAll(".l")].filter((e) => {
          const i = all.indexOf(e.dataset.l);
          return i >= all.indexOf(f) && i <= all.indexOf(g);
        }),
        y = es[0].getBoundingClientRect().y + 3,
        x =
          Math.max(
            a.cx || 0,
            ...es.map((e) => {
              const b = end(e.dataset.l);
              return b.x + b.w;
            }),
            ...picRight(y, y + ls.length * 28),
          ) + 22;
      if (x + 225 < v.rb + 8)
        txt +=
          `<div style="position:absolute;left:${x}px;top:${y}px;font:500 16.5px/28px ${SA};color:${v.cd[1]};white-space:nowrap">` +
          ls
            .map(
              (t, i) =>
                `<div style="${i ? "" : `color:${v.cd[0]}`}">${esc(t).replace(/\*\*(.+?)\*\*/g, `<span style="background:linear-gradient(transparent 12%,${v.cd[2]} 12%,${v.cd[2]} 88%,transparent 88%)">$1</span>`)}</div>`,
            )
            .join("") +
          "</div>";
    }
  };
  // 一道题的批注画不出来，只去掉这一道的，不影响整张图
  root.querySelectorAll(".q").forEach((q) => {
    const was = [back, ink, txt, boxes.length];
    try {
      one(q);
    } catch (e) {
      console.error(e);
      [back, ink, txt] = was;
      boxes.length = was[3];
      warn.push(`第 ${q.querySelector(".l span")?.textContent.slice(0, -1)} 题的批注没画出来，可以点“AI 重写”或者换一道`);
    }
  });
  // 只给检查用：批注压到印刷字、批注互相碰到
  const iss = [];
  boxes.forEach((h, i) => {
    if (h.t && print.some((b) => hit(h, b))) iss.push("压字 " + h.t);
    boxes.slice(i + 1).forEach((k) => {
      if ((h.t || k.t) && hit(h, k)) iss.push("相碰 " + (h.t || "") + "×" + (k.t || ""));
    });
    if (h.x + h.w > v.rb + 10) iss.push("出边 " + (h.t || ""));
  });
  return { back, ink, txt, iss };
}
/* 装页：每张放哪几道由 pages.js 定，这里只管排版和画笔迹。d.bare 为 true 时不写模块名 */
export function layout(d) {
  if (!canMeasure()) return { pages: [], warn: [], iss: [], used: [], hidden: true };
  const v = cfg(d),
    warn = [],
    iss = [],
    pages = [],
    used = [],
    top = 128,
    avail = v.bot - 2 - top;
  const note = (s) => (d.marks && d.notes[s]) || base(d.qs[s]),
    all = [...new Set([...(d.fix || []).flat(), ...d.order])].filter((s) => d.qs[s]);
  H0.innerHTML = `<div style="width:${v.tw}px;font-family:${v.pf};font-size:${v.fs}px;line-height:${v.lh}px">${all.map((s) => qHtml(d.qs[s], s, d.qs[s].no, v, note(s))).join("")}</div>`;
  const hh = {},
    ln = {};
  [...H0.firstChild.children].forEach((e) => {
    const mh = e.style.minHeight;
    hh[e.dataset.b] = e.offsetHeight;
    e.style.minHeight = "0";
    ln[e.dataset.b] = Math.round(e.offsetHeight / v.lh);
    e.style.minHeight = mh;
  });
  /* 带材料的题：材料的高度单算，一张图里同一组题只印一次。不加上下的空，横线纸上每行才落在线上 */
  const mats = all.filter((s) => d.qs[s].m?.length),
    mh = {};
  H0.innerHTML = `<div style="width:${v.tw}px;font-family:${v.pf};font-size:${v.fs}px;line-height:${v.lh}px">${mats.map((s) => matHtml(d.qs[s], esc, 0, 0, v.paper === "line", v.tw, { lh: v.lh, fs: v.fs })).join("")}</div>`;
  [...H0.firstChild.children].forEach((e, i) => (mh[mats[i]] = e.offsetHeight));
  const need = (l) => {
    const sc = new Set(l.map((s) => d.qs[s].sec));
    return l.reduce((t, s, i) => t + hh[s] + (showMat(d.qs, l, i) ? mh[s] : 0), 0) + (d.bare ? 6 : 50 + (sc.size - 1) * 44);
  };
  let seq = 0;
  const { plan, lost } = planPages(d, (l) => need(l) <= avail && (d.starts || l.filter((s) => ln[s] > 9).length < 2));
  lost.forEach((s) => warn.push(`第 ${d.qs[s].no} 题这一版放不下，先拿掉了`));
  for (const [p, on] of plan.entries()) {
    used.push(on);
    /* 行高略微拉开一点把这张图铺满。材料也跟着拉开，所以它的行数要一起算 */
    const lines = on.reduce((t, s, i) => t + ln[s] + (showMat(d.qs, on, i) ? Math.ceil(mh[s] / v.lh) : 0), 0),
      lh = Math.min(v.lh + 2.5, v.lh + Math.max(0, avail - need(on)) / lines);
    let html = "",
      sc = null;
    for (const [i, s] of on.entries()) {
      const q = d.qs[s];
      if (q.sec !== sc && !d.bare) {
        html += secHtml(q.sec, d.secs, v, !sc, lh);
        sc = q.sec;
      }
      seq++;
      html += (showMat(d.qs, on, i) ? matHtml(q, esc, 0, 0, v.paper === "line", v.tw, { lh, lh0: v.lh, blend: !!v.paper, fs: v.fs }) : "") + qHtml(q, s, d.num === "seq" ? seq : q.no, v, note(s), lh);
    }
    const paper = `background:${v.paper === "line" ? "#FFFDF6" : "#fff"}`,
      rule =
        v.paper === "line"
          ? `<path d="${Array.from({ length: Math.ceil(1440 / lh) + 1 }, (_, i) => `M0 ${(177 + (i - Math.floor(177 / lh)) * lh).toFixed(1)}H1080`).join("")}" stroke="#DCD5C2" stroke-width="1.6" fill="none"/>`
          : "",
      TF = v.pf === KA ? KA : SA,
      T = `<span data-f="h|title"${v.title === "b" ? ' style="border:2.5px solid #1b1b1b;padding:4px 18px"' : ""}>${esc(d.title || " ")}</span>`,
      tf = fit(d.title || "一", `font-weight:700;font-family:${TF}`, v.title === "c" ? 980 : 900, 31, 18);
    H0.innerHTML = `<div style="position:relative;width:1080px;height:1440px;overflow:hidden;${paper};color:#1b1b1b;font-family:${v.pf}"><svg data-s="bk" style="position:absolute;left:0;top:0" width="1080" height="1440"></svg><div style="position:absolute;${v.title === "c" ? "left:0;width:1080px;text-align:center" : `left:${v.x0}px`};top:62px;font:700 ${tf}px/46px ${TF};white-space:nowrap">${T}</div>${v.ans === "col" ? `<div style="position:absolute;left:778px;top:170px;width:1.5px;height:1222px;background:#AEB4BD"></div>` : ""}<div data-s="bd" style="position:absolute;left:${v.x0}px;top:${top}px;width:${v.tw}px;font-size:${v.fs}px;line-height:${lh}px">${html}</div><svg data-s="ik" style="position:absolute;left:0;top:0;pointer-events:none" width="1080" height="1440"></svg><div data-s="tx"></div><div style="position:absolute;left:0;top:1392px;width:1080px;text-align:center;font-size:18px;line-height:27px">${p + 1}</div></div>`;
    const g = (k) => H0.querySelector(`[data-s=${k}]`),
      a = annotate(g("bd"), d, v, warn);
    if (v.ans === "foot") {
      const r = seedOf("foot" + p),
        st = 765 / on.length,
        q = [...g("bd").querySelectorAll(".q")];
      a.txt += wr(v, null, 0, "本页答案", 92, 1330, 29, v.ac, r);
      let x = 214;
      q.forEach((e) => {
        const no = e.querySelector(".l span").textContent.slice(0, -1),
          A = said(d.qs[e.dataset.b]),
          /* 一页题多的时候每道题分到的地方窄，题号和答案一起缩小，不叠在一起 */
          k = Math.min(1, st / 64);
        a.txt += wr(v, null, 0, no + ".", x + 20 * k, 1332 + (1 - k) * 10, 26 * k, v.ac, r);
        a.ink += letter(A, x + (no.length > 1 ? 56 : 46) * k, 1330 + (1 - k) * 14, (A.length > 1 ? 0.6 : 0.82) * k, v.ac, r);
        x += st;
      });
      [
        [
          [72, 1322],
          [400, 1319],
          [1006, 1322],
        ],
        [
          [1005, 1319],
          [1008, 1350],
          [1004, 1380],
        ],
        [
          [1007, 1378],
          [500, 1381],
          [73, 1378],
        ],
        [
          [74, 1381],
          [71, 1350],
          [75, 1319],
        ],
      ].forEach((l) => (a.ink += pen(l, v.ac, 2.6, r)));
    }
    if (top + g("bd").offsetHeight > v.bot + 6) warn.push(`第 ${p + 1} 张排不下，换一道短点的题`);
    iss.push(...a.iss.map((t) => `${p + 1} ${t}`));
    g("bk").innerHTML = rule + a.back;
    g("ik").innerHTML = a.ink;
    g("tx").innerHTML = a.txt;
    pages.push(H0.innerHTML);
  }
  H0.innerHTML = "";
  return { pages, warn, iss, used };
}
