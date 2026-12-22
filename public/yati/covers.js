import { W, H, SERIF, SANS, KAI, KL, HY, esc, elHtml, fit, size } from "./engine.js";
import { at, D } from "./blocks.js";
/* 首图：每个版式是一个函数，吃进文案和颜色，吐出一组可以拖、可以改的元素
   k: t 文字 | r 色块 | s 图形 | i 图片 | d 底图装饰（不能选中） */
export const PAL = [
  { n: "粉", bg: "#FFE3EC", ink: "#43282F", a: "#E8487F", s: "#FFBFD3", d: "#5A2A3C" },
  { n: "蓝", bg: "#D3ECFF", ink: "#17304D", a: "#1F6FC4", s: "#9CCDF5", d: "#1B3554" },
  { n: "黄", bg: "#FFE27A", ink: "#33260A", a: "#D9432B", s: "#FFF6CF", d: "#4A3510" },
  { n: "绿", bg: "#D5EFD9", ink: "#17402A", a: "#1F8049", s: "#A6DBB3", d: "#1F3B2D" },
  { n: "白", bg: "#FFFFFF", ink: "#161616", a: "#D91F38", s: "#FFE36B", d: "#2B2F2D" },
  { n: "黑", bg: "#17181C", ink: "#FFFFFF", a: "#FFD84D", s: "#474A56", d: "#111214" },
];
const hi = (p) => (/[黄白黑]/.test(p.n) ? "#FFE36B" : p.s);
export const plainT = (t) => t.replace(/\*\*/g, "");
const maxFs = (L, ff, w, fs, min = 60) => Math.min(...L.map((t) => fit(plainT(t) || "一", `font-weight:800;font-family:${ff}`, w, fs, min)));
// 大字：按最长的一行定字号，按行数再限一次高度
const big = (x, X, Y, w, maxH, o) => {
  const lh = o.lh || 1.3,
    ff = o.ff || SANS,
    fs = Math.min(maxFs(x.L, ff, w - 10, o.fs || 190), Math.floor(maxH / (x.L.length * lh)));
  return {
    k: "t",
    role: "big",
    text: x.big,
    x: X,
    y: Y + (o.mid ? Math.round((maxH - fs * lh * x.L.length) / 2) : 0),
    w,
    fs,
    ff,
    fw: o.fw || 800,
    lh,
    color: o.color,
    al: o.al || "left",
    hl: o.hl,
    hc: o.hc,
    rot: o.rot || 0,
    ...o.more,
  };
};
const small = (x, X, Y, w, o) =>
  x.small
    ? [
        {
          k: "t",
          role: "small",
          text: x.small,
          x: X,
          y: Y,
          w,
          fs: Math.min(o.fs || 46, maxFs([x.small], o.ff || SANS, w - (o.pad || 0) * 2 - 4, o.fs || 46, 26)),
          ff: o.ff || SANS,
          fw: o.fw || 500,
          lh: 1.4,
          color: o.color,
          al: o.al || "left",
          rot: o.rot || 0,
          bg: o.bg,
          pad: o.pad,
          rad: o.rad,
          ...o.more,
        },
      ]
    : [];
const R = (x, y, w, h, bg, o = {}) => ({ k: "r", x, y, w, h, bg, rot: 0, ...o });
const deco = (html) => ({ k: "d", html });
const svg = (x, y, w, h, s, color, o = {}) => ({ k: "s", x, y, w, h, s, color, rot: 0, ...o });
const RING = 0,
  TICK = 2,
  WAVE = 3,
  STAR = 4,
  QUOTE = 6;
export const COV = [
  {
    n: "大字留白",
    f: (x, p) => ({
      bg: p.bg,
      els: [
        svg(110, 120, 150, 110, QUOTE, p.s),
        big(x, 110, 330, 860, 760, { color: p.ink, mid: 1, hl: "line", hc: p.s, lh: 1.38 }),
        R(110, 1236, 90, 14, p.a),
        ...small(x, 230, 1206, 740, { color: p.ink }),
      ],
    }),
  },
  {
    n: "便利贴",
    f: (x, p) => ({
      bg: p.n === "白" ? "#EDEDE8" : p.bg,
      els: [
        R(120, 190, 840, 960, p.n === "黄" ? "#FFFDF2" : "#FFF3A8", { rot: -2, sh: 1 }),
        R(420, 140, 240, 86, p.s, { rot: 3, op: 0.85 }),
        big(x, 200, 290, 680, 640, { ff: KAI, fw: 700, color: "#2B2413", rot: -2, mid: 1, hl: "color", hc: p.a === "#FFD84D" ? "#C4500C" : p.a, lh: 1.35 }),
        ...small(x, 200, 980, 680, { ff: KAI, color: "#6B5B2E", rot: -2, fs: 50 }),
      ],
    }),
  },
  {
    n: "红笔批卷",
    f: (x, p) => ({
      bg: "#FFFFFF",
      els: [
        deco(
          at(0, 0, 150, "height:1440px;border-right:3px dotted #A8A8A8", "") +
            at(20, 690, 120, "text-align:center;transform:rotate(-90deg);font-size:30px;color:#8A8A8A;white-space:nowrap;font-family:" + SERIF, "密　封　线") +
            at(210, 1330, 800, "border-top:3px solid #222", ""),
        ),
        ...small(x, 210, 110, 800, { ff: SERIF, color: "#333", al: "center", fw: 600 }),
        R(210, 200, 800, 6, "#111"),
        big(x, 210, 270, 800, 780, { ff: SERIF, fw: 900, color: "#111", mid: 1, hl: "line", hc: hi(p) }),
        svg(640, 1090, 360, 144, RING, "#D91F38", { rot: -6 }),
        { k: "t", text: "必看", x: 700, y: 1108, w: 240, fs: 78, ff: KAI, fw: 700, lh: 1.3, color: "#D91F38", al: "center", rot: -6 },
      ],
    }),
  },
  {
    n: "横格本",
    f: (x, p) => ({
      bg: "#FFFEF8",
      els: [
        deco(
          `<div style="position:absolute;inset:0;background-image:linear-gradient(transparent 87px,${p.n === "黑" ? "#D8D8D8" : p.s} 87px);background-size:100% 90px;opacity:.7"></div>` +
            at(150, 0, 0, `height:1440px;border-left:4px solid ${p.a}`, "") +
            [150, 430, 710, 990, 1270].map((y) => at(50, y, 54, "height:54px;border-radius:50%;background:#E4E2DA;box-shadow:inset 0 5px 8px rgba(0,0,0,.25)", "")).join(""),
        ),
        big(x, 210, 240, 800, 800, { ff: KAI, fw: 700, color: "#1E2A3A", mid: 1, hl: "line", hc: hi(p) }),
        svg(210, 1090, 480, 66, WAVE, p.n === "黑" ? "#D91F38" : p.a),
        ...small(x, 210, 1180, 800, { ff: KAI, color: "#4A5666", fs: 52 }),
      ],
    }),
  },
  {
    n: "夜间备忘录",
    f: (x, p) => {
      const c = p.n === "白" || p.n === "黑" ? "#FFD25A" : p.s;
      return {
        bg: "#060606",
        els: [
          deco(
            at(
              50,
              60,
              980,
              `display:flex;align-items:center;color:${c};font-family:${SANS};font-size:46px;line-height:64px`,
              `<svg width="32" height="56" viewBox="0 0 30 52"><path d="M26 4 5 26l21 22" fill="none" stroke="${c}" stroke-width="6"></path></svg><span style="margin-left:20px;flex:1">备忘录</span><span>完成</span>`,
            ),
          ),
          big(x, 64, 240, 950, 820, { ff: SERIF, fw: 900, color: c, hl: "color", hc: "#FFFFFF", lh: 1.36 }),
          ...small(x, 64, 1160, 950, { ff: SERIF, color: "#BDB59C", fs: 50 }),
        ],
      };
    },
  },
  {
    n: "撞色对半",
    f: (x, p) => ({
      bg: p.bg,
      els: [
        R(0, 0, 1080, 430, p.d),
        ...small(x, 90, 170, 900, { color: "#FFFFFF", fs: 64, fw: 700, al: "center" }),
        R(490, 390, 100, 80, p.d, { rot: 45 }),
        big(x, 90, 520, 900, 780, { color: p.ink, al: "center", mid: 1, fw: 900, hl: "color", hc: p.a }),
      ],
    }),
  },
  {
    n: "大数字",
    f: (x, p) => {
      const m = plainT(x.big).match(/\d+(?:[.:：]\d+)?\s*[天篇道页个分题月招条]?/),
        n = m ? m[0] : x.L.length ? plainT(x.L.at(-1)).slice(0, 2) : "必看";
      const fs = maxFs([n], HY, 900, 520, 160);
      return {
        bg: p.bg,
        els: [
          { k: "t", text: n, x: 90, y: 100, w: 900, fs, ff: HY, fw: 400, lh: 1.1, color: p.a, al: "left", rot: 0 },
          R(90, 760, 900, 8, p.ink),
          big(x, 90, 810, 900, 430, { color: p.ink, mid: 0, fs: 130, hl: "color", hc: p.a }),
          ...small(x, 90, 1290, 900, { color: p.ink }),
        ],
      };
    },
  },
  {
    n: "日历页",
    f: (x, p) => {
      const d = (x.small + x.big).match(/(\d+)\s*[月.]\s*(\d+)/);
      return {
        bg: p.bg,
        els: [
          R(150, 150, 780, 560, "#FFFFFF", { rad: 28, sh: 1 }),
          R(150, 150, 780, 150, p.n === "黑" ? "#D91F38" : p.a, { rad: 28 }),
          R(150, 250, 780, 60, p.n === "黑" ? "#D91F38" : p.a),
          deco([330, 710].map((X) => at(X, 110, 36, "height:110px;border-radius:18px;background:#33373D", "")).join("")),
          { k: "t", text: d ? d[1] + "月" : "考前", x: 150, y: 196, w: 780, fs: 72, ff: SANS, fw: 700, lh: 1.2, color: "#FFFFFF", al: "center", rot: 0 },
          { k: "t", text: d ? d[2] : "必看", x: 150, y: 320, w: 780, fs: d ? 320 : 250, ff: SANS, fw: 900, lh: 1.16, color: "#1B1B1B", al: "center", rot: 0 },
          big(x, 90, 770, 900, 470, { color: p.ink, al: "center", mid: 1, fs: 150, hl: "color", hc: p.a }),
          ...small(x, 90, 1290, 900, { color: p.ink, al: "center" }),
        ],
      };
    },
  },
  {
    n: "聊天气泡",
    f: (x, p) => {
      const fs = Math.min(136, maxFs(x.L, SANS, 760, 136)),
        h = Math.min(Math.round(fs * 2.2), Math.floor(1040 / x.L.length)),
        g = [];
      let y = Math.round(110 + (1080 - h * x.L.length) / 2);
      x.L.forEach((t, i) => {
        const r = i % 2,
          w = Math.min(900, size(`<div style="display:inline-block;white-space:nowrap;font-weight:800;font-family:${SANS};font-size:${fs}px">${esc(plainT(t))}</div>`).w + 110);
        g.push({
          k: "t",
          role: "big" + i,
          text: t,
          x: r ? 1000 - w : 80,
          y,
          w,
          fs,
          ff: SANS,
          fw: 800,
          lh: 1.3,
          color: r ? "#FFFFFF" : "#1B1B1B",
          al: "center",
          rot: 0,
          bg: r ? (p.n === "黑" || p.n === "黄" ? "#1F6FC4" : p.a) : "#FFFFFF",
          pad: 28,
          rad: 44,
          hl: "color",
          hc: r ? "#FFE36B" : "#D91F38",
        });
        y += h;
      });
      return { bg: p.n === "白" ? "#ECEDF0" : p.bg, els: [...g, ...small(x, 90, 1270, 900, { color: p.ink, al: "center" })] };
    },
  },
  {
    n: "荧光条",
    f: (x, p) => {
      const L = x.L,
        fs = Math.min(maxFs(L, SANS, 860, 170), Math.floor(860 / (L.length * 1.5))),
        c = hi(p),
        st = (1000 - L.length * fs * 1.5) / 2 + 150;
      return {
        bg: "#FFFFFF",
        els: [
          ...L.map((t, i) =>
            R(
              90,
              Math.round(st + i * fs * 1.5 + fs * 0.62),
              Math.min(
                900,
                Math.round(size(`<div style="display:inline-block;white-space:nowrap;font-weight:900;font-family:${SANS};font-size:${fs}px">${esc(plainT(t))}</div>`).w + 40),
              ),
              Math.round(fs * 0.62),
              c,
            ),
          ),
          { k: "t", role: "big", text: x.big, x: 105, y: Math.round(st), w: 900, fs, ff: SANS, fw: 900, lh: 1.5, color: "#141414", al: "left", rot: 0, hl: "color", hc: "#D91F38" },
          R(90, 100, 900, 10, "#141414"),
          ...small(x, 90, 1230, 900, { color: "#FFFFFF", bg: "#141414", pad: 20, fw: 700 }),
        ],
      };
    },
  },
  {
    n: "黑板",
    f: (x, p) => ({
      bg: p.d,
      els: [
        deco(
          '<div style="position:absolute;inset:0;border:34px solid #9A6A3A;box-sizing:border-box"></div>' +
            at(34, 1370, 1012, "height:36px;background:#7C5229", "") +
            at(760, 1352, 130, "height:22px;border-radius:8px;background:#F4F4EC", ""),
        ),
        ...small(x, 110, 140, 860, { ff: KAI, color: "#FFE066", al: "center", fs: 56 }),
        big(x, 110, 280, 860, 820, { ff: KAI, fw: 700, color: "#F7F7EF", al: "center", mid: 1, hl: "color", hc: "#FFE066" }),
        svg(300, 1150, 480, 66, WAVE, p.s === "#474A56" ? "#FFE066" : p.s),
      ],
    }),
  },
  {
    n: "文件夹",
    f: (x, p) => {
      const c = p.n === "白" ? "#FFE36B" : p.n === "黑" ? "#FFD84D" : p.s,
        ink = p.n === "黑" ? "#17181C" : p.ink;
      return {
        bg: p.n === "黄" ? "#FFF6CF" : p.n === "白" ? "#F1F1EC" : p.bg,
        els: [
          R(80, 250, 440, 140, c, { rad: 36 }),
          R(120, 200, 840, 300, "#FFFFFF", { rad: 14, rot: 1.5, sh: 1 }),
          R(80, 330, 920, 860, p.n === "黄" ? "#FFD23D" : c, { rad: 36, sh: 1 }),
          big(x, 150, 400, 780, 640, { color: ink, mid: 1, fw: 900, hl: "color", hc: p.n === "黑" ? "#B3201F" : p.a }),
          ...small(x, 150, 1080, 780, { color: ink }),
        ],
      };
    },
  },
  {
    n: "头条",
    f: (x, p) => ({
      bg: p.n === "白" ? "#F5F2EA" : p.n === "黑" ? "#EDEDED" : p.bg,
      els: [
        { k: "t", text: "备考头条", x: 80, y: 90, w: 920, fs: 104, ff: SERIF, fw: 900, lh: 1.2, color: "#151515", al: "center", rot: 0 },
        R(80, 240, 920, 5, "#151515"),
        ...small(x, 80, 258, 920, { ff: SERIF, color: "#151515", al: "center", fs: 40 }),
        R(80, 328, 920, 3, "#151515"),
        big(x, 80, 370, 920, 600, { ff: SERIF, fw: 900, color: "#151515", al: "center", mid: 1, hl: "color", hc: p.n === "黑" || p.n === "黄" ? "#C01D30" : p.a }),
        deco(
          [80, 400, 720]
            .map((X, j) =>
              at(
                X,
                1010,
                280,
                "",
                [...Array(9)].map((_, i) => D(`height:14px;margin-bottom:22px;background:#151515;opacity:.2;width:${i === 8 ? 50 + j * 12 : 100}%`, "")).join(""),
              ),
            )
            .join(""),
        ),
      ],
    }),
  },
  {
    n: "打勾清单",
    f: (x, p) => {
      const L = x.L,
        h = Math.min(230, Math.floor(900 / L.length)),
        fs = Math.min(maxFs(L, SANS, 700, 140), Math.floor(h / 1.35)),
        y = 190;
      return {
        bg: p.bg,
        els: L.flatMap((t, i) => [
          R(90, y + i * h + (h - 120) / 2, 120, 120, "#FFFFFF", { rad: 26, bd: p.n === "黑" ? "#17181C" : p.ink }),
          svg(108, y + i * h + (h - 120) / 2 + 18, 86, 76, TICK, p.n === "黑" ? "#D91F38" : p.a),
          {
            k: "t",
            role: "big" + i,
            text: t,
            x: 250,
            y: Math.round(y + i * h + (h - fs * 1.35) / 2),
            w: 760,
            fs,
            ff: SANS,
            fw: 900,
            lh: 1.35,
            color: p.ink,
            al: "left",
            rot: 0,
            hl: "color",
            hc: p.a,
          },
        ]).concat(small(x, 90, 1230, 900, { color: p.n === "黑" ? "#17181C" : "#FFFFFF", bg: p.n === "黑" ? p.a : p.ink, pad: 24, rad: 20, al: "center", fw: 700 })),
      };
    },
  },
  {
    n: "快乐手帐",
    f: (x, p) => ({
      bg: p.bg,
      els: [
        deco(
          `<div style="position:absolute;inset:50px;border-radius:46px;background-color:#FFFEFA;background-image:radial-gradient(#D9D6CC 4px,transparent 4.5px);background-size:48px 48px"></div>`,
        ),
        R(370, 20, 340, 80, p.a === "#FFD84D" ? "#FFD84D" : p.s, { rot: -2, op: 0.92 }),
        big(x, 120, 230, 840, 800, { ff: KL, fw: 400, color: "#2A2A2A", al: "center", mid: 1, hl: "color", hc: p.n === "黑" ? "#D9432B" : p.a }),
        svg(820, 1040, 130, 125, STAR, hi(p), { rot: 12 }),
        ...small(x, 120, 1160, 840, { ff: KL, color: "#4A4A4A", al: "center", fs: 54, fw: 400 }),
      ],
    }),
  },
];

/** 按版式和颜色出一张首图。src 记着当时的文案，换颜色时照它重排一遍再对颜色 */
export const mkCover = (tpl, pal, inp) => {
  let b = inp.big.trim() || "写上大字";
  if (inp.key && b.includes(inp.key) && !b.includes("**")) b = b.replace(inp.key, () => `**${inp.key}**`);
  const L = b.split("\n").filter(Boolean),
    r = COV[tpl].f({ big: L.join("\n"), L, small: inp.small.trim() }, PAL[pal]);
  let n = 0;
  return {
    kind: "cover",
    tpl,
    pal,
    src: { big: inp.big, small: inp.small, key: inp.key },
    bg: r.bg,
    els: r.els.map((e, i) => (e.k === "d" ? { k: "d", d: n++, id: "e" + i } : { rot: 0, ...e, id: "e" + i })),
  };
};
/* 底图上的线、孔、边框只记第几个，画的时候再从版式里取，存下来的图里不带网页代码 */
const DECO = new Map(),
  decos = (t, p) => {
    const k = t + "|" + p;
    if (!DECO.has(k))
      DECO.set(
        k,
        COV[t]
          .f({ big: "一", L: ["一"], small: "一" }, PAL[p])
          .els.filter((e) => e.k === "d")
          .map((e) => e.html),
      );
    return DECO.get(k);
  };
export const coverHtml = (c) =>
  `<div style="position:relative;width:${W}px;height:${H}px;overflow:hidden;background:${esc(c.bg)};font-family:${SANS}">${c.bgi ? `<img src="${esc(c.bgi)}" alt="" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;object-fit:cover"/>` : ""}${c.els.map((e) => (e.k === "d" ? (c.bgi ? "" : decos(c.tpl, c.pal)[e.d] || "") : elHtml(e))).join("")}</div>`;
/** 把现在的文案填进存过的模板 */
export const refill = (d, inp) => {
  const x = JSON.parse(JSON.stringify(d)),
    big = inp.big.trim() || "写上大字",
    b = inp.key && !big.includes("**") ? big.replace(inp.key, () => `**${inp.key}**`) : big,
    L = b.split("\n").filter(Boolean),
    one = x.els.filter((e) => /^big\d/.test(e.role || ""));
  const set = (e, t) => {
    e.text = t;
    e.fs = Math.min(e.fs, maxFs(t.split("\n"), e.ff, e.w - (e.pad || 0) * 2 - 8, Math.ceil(e.fs), 40));
  };
  one.forEach((e, i) => set(e, i === one.length - 1 ? L.slice(i).join(" ") || " " : L[i] || " "));
  for (const e of x.els) {
    if (e.role === "big") set(e, L.join("\n"));
    if (e.role === "small") set(e, inp.small.trim() || " ");
  }
  return { ...x, src: { big: inp.big, small: inp.small, key: inp.key } };
};
