/* 考情、范文、笔记、经验：同一份内容排成不同样式。
   可编辑的字用私有字符包起来，转成 HTML 时变成 <span data-f="字段">，点图上的字就知道改的是哪一处 */
import { W, H, SERIF, SANS, KAI, fit as fitLine, size } from "./engine.js";
const TG = (k, t) => "\uE000" + k + "\uE001" + cl(t) + "\uE002",
  bare = (t) => t.replace(/\uE000.*?\uE001|\uE002/g, "");
const esc = (s) =>
  String(s)
    .replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c])
    .replace(/\uE000(.*?)\uE001/g, '<span data-f="$1">')
    .replace(/\uE002/g, "</span>");
const fit = (t, css, max, s, min) => fitLine(bare(t), css, max, s, min);
/* ---------- 样式 × 内容块 ----------
   内容块：h 小标题 | p 段落 | li 编号条目 | pt 知识点 | row 两列的行 | tl 时间轴 | tb 三列的表
   文字里的 **词** 是重点词。每种样式只管这几种块长什么样，内容形式随便组合 */
export const TH = [
  { k: "红", a: "#CF1737", s: "#FCE7EB", l: "#FFB9C0", bd: "#2B2F2D" },
  { k: "蓝", a: "#1F5FA8", s: "#E4EEF9", l: "#A9D4FF", bd: "#1F2F45" },
  { k: "绿", a: "#24724A", s: "#E3F2E9", l: "#BDF0C2", bd: "#21392E" },
  { k: "紫", a: "#6B3FA0", s: "#EFE7F8", l: "#D9BFFF", bd: "#32264A" },
  { k: "橙", a: "#C4500C", s: "#FDEBDD", l: "#FFC69A", bd: "#43301F" },
];
const rich = (t, css) => esc(t).replace(/\*\*(.+?)\*\*/g, `<b data-r="1" style="${css}">$1</b>`);
const wrap = (font, bg, inner, ink = "#111") =>
  `<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:${W}px;height:${H}px;overflow:hidden;color:${ink};font-family:${font};${bg}">${inner}</div>`;
export const at = (x, y, w, css, inner) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;${css}">${inner}</div>`;
export const D = (css, inner) => `<div style="${css}">${inner}</div>`;
const ttl = (m, s, x, y, w, fs, min, wt, lh, css = "", html) =>
  at(
    x,
    y,
    w,
    `font-weight:${wt};line-height:${lh}px;white-space:nowrap;${css};font-size:${fit(m.title, `font-weight:${wt};font-family:${s.font}`, w - 16, fs, min)}px`,
    html || esc(m.title),
  );
const two = (k, v, kw, css1, css2, css) =>
  D(`display:flex;${css}`, D(`flex:0 0 ${kw}px;box-sizing:border-box;${css1}`, k) + D(`flex:1;min-width:0;box-sizing:border-box;${css2}`, v));
const BAR = ["#FCF6E3", "#DDF2D9", "#EBD6EC", "#D5E0F0", "#F9D5DE", "#CBF2F2"];
// gap：每种块上面的最小和最大间距
const G = { h: [30, 50], p: [14, 24], li: [16, 42], pt: [14, 30], row: [0, 0], tl: [20, 40], tb: [20, 40] };
export const S = [
  {
    name: "密封线卷",
    k: { ink: "#111", line: "#333", dark: 0 },
    font: SERIF,
    w: 900,
    fs: 36,
    cols: [144],
    top: [244, 64],
    bot: 1400,
    gap: G,
    r: {
      h: (b, c) => D(`font-size:40px;line-height:56px;font-weight:700;border-bottom:3px solid ${c.a}`, esc(b.t)),
      p: (b, c) => D(`font-size:36px;line-height:58px;text-align:justify;${b.cont ? "" : "text-indent:2em"}`, rich(b.t, `color:${c.a}`)),
      li: (b, c) =>
        D(
          "font-size:38px;line-height:56px;display:flex;border-bottom:2px dotted #999;padding-bottom:10px",
          D("flex:0 0 74px;font-weight:700", b.n + ".") + D("flex:1", rich(b.t, `color:${c.a}`)),
        ),
      pt: (b, c) => D("font-size:36px;line-height:54px;padding-left:44px;text-indent:-44px", `${b.n}. ` + rich(b.t, `color:${c.a}`)),
      row: (b, c) =>
        two(
          esc(b.k),
          rich(b.v, `color:${c.a}`),
          220,
          "padding:14px 12px;font-weight:700;border-right:2px solid #333;text-align:center",
          "padding:14px 18px",
          `font-size:35px;line-height:50px;border:2px solid #333;${b.i ? "border-top:0" : ""}`,
        ),
    },
    page(b, m, c, first) {
      const v = (y, t) =>
        at(82, y, 3, "height:235px;background:#999", "") +
        at(22, y + 278, 100, "text-align:center;transform:rotate(-90deg);line-height:28px;font-size:24px;color:#777;white-space:nowrap", t);
      return wrap(
        SERIF,
        "background:#fff",
        at(116, 0, 0, "height:1440px;border-left:3px dotted #aaa", "") +
          v(265, "准考证号") +
          v(980, "姓名") +
          (first
            ? ttl(
                m,
                this,
                120,
                34,
                960,
                58,
                34,
                700,
                84,
                "text-align:center",
                m.exam && m.title.includes(m.exam) ? esc(m.title).replace(esc(m.exam), `<span style="color:${c.a}">${esc(m.exam)}</span>`) : undefined,
              ) +
              at(120, 126, 960, "text-align:center;font-weight:600;font-size:42px;line-height:70px;white-space:nowrap", `（${esc(m.sub)}）`) +
              at(120, 211, 960, "border-top:5px solid #000", "")
            : "") +
          b,
      );
    },
  },
  {
    name: "双栏试卷",
    k: { ink: "#111", line: "#888", dark: 0 },
    font: SERIF,
    w: 462,
    fs: 29,
    cols: [56, 562],
    top: [262, 72],
    bot: 1376,
    gap: { ...G, li: [14, 34], h: [24, 40] },
    r: {
      h: (b, c) => D(`font-size:33px;line-height:52px;font-weight:900;text-align:center;border-top:3px solid ${c.a};border-bottom:3px solid ${c.a}`, esc(b.t)),
      p: (b, c) => D(`font-size:29px;line-height:46px;text-align:justify;${b.cont ? "" : "text-indent:2em"}`, rich(b.t, `border-bottom:3px solid ${c.a}`)),
      li: (b, c) => D("font-size:31px;line-height:46px;padding-left:52px;text-indent:-52px", `<b style="color:${c.a}">${b.n}.</b> ` + rich(b.t, "")),
      pt: (b, c) => D("font-size:29px;line-height:44px", `<b>${b.n}.</b> ` + rich(b.t, `border-bottom:3px solid ${c.a}`)),
      row: (b, c) => D(`font-size:29px;line-height:44px;padding:8px 0;border-bottom:1px solid #999`, `<b style="color:${c.a}">${esc(b.k)}　</b>` + rich(b.v, "")),
    },
    page(b, m, c, first, i, n) {
      const y = first ? 262 : 72;
      return wrap(
        SERIF,
        "background:#fff",
        (first
          ? ttl(m, this, 56, 40, 968, 56, 32, 900, 78, "text-align:center") +
            at(56, 124, 968, "text-align:center;font-size:32px;line-height:50px", esc(m.sub)) +
            at(
              56,
              190,
              968,
              `display:flex;justify-content:space-between;box-sizing:border-box;border-top:5px solid ${c.a};border-bottom:2px solid ${c.a};padding:0 20px;font-size:27px;line-height:46px`,
              m.info.map((t) => `<span>${esc(t)}</span>`).join(""),
            )
          : at(56, 48, 968, `border-top:5px solid ${c.a}`, "")) +
          at(539, y, 0, `height:${1376 - y}px;border-left:2px solid #bbb`, "") +
          at(0, 1388, 1080, "text-align:center;font-size:24px;line-height:34px;color:#555", `第 ${i + 1} 页　共 ${n} 页`) +
          b,
      );
    },
  },
  {
    name: "方格笔记",
    k: { ink: "#111", line: "#9BAAB8", dark: 0 },
    font: KAI,
    w: 912,
    fs: 38,
    cols: [84],
    top: [262, 96],
    bot: 1384,
    gap: G,
    r: {
      h: (b, c) => D(`font-size:44px;line-height:60px;font-weight:700;color:${c.a}`, "◆ " + esc(b.t)),
      p: (b) => D(`font-size:38px;line-height:62px;text-align:justify;${b.cont ? "" : "text-indent:2em"}`, rich(b.t, "background:linear-gradient(transparent 58%,#FFE45C 58%)")),
      li: (b, c) =>
        D(
          "font-size:41px;line-height:58px;display:flex;align-items:flex-start;gap:20px",
          D(
            `flex:0 0 58px;height:54px;line-height:52px;box-sizing:border-box;border:3px solid ${c.a};border-radius:50%;text-align:center;font-size:32px;font-weight:700;color:${c.a}`,
            b.n,
          ) + D("flex:1", rich(b.t, "background:linear-gradient(transparent 58%,#FFE45C 58%)")),
        ),
      pt: (b, c) =>
        D(
          "font-size:38px;line-height:56px;padding-left:50px;text-indent:-50px",
          `<span style="color:${c.a}">✓ </span>` + rich(b.t, "background:linear-gradient(transparent 58%,#FFE45C 58%)"),
        ),
      row: (b, c) =>
        two(
          esc(b.k),
          rich(b.v, "background:linear-gradient(transparent 58%,#FFE45C 58%)"),
          230,
          `font-weight:700;color:${c.a}`,
          "",
          `font-size:38px;line-height:56px;padding:12px 6px;border-bottom:3px dashed ${c.a}`,
        ),
    },
    page(b, m, c, first) {
      return wrap(
        KAI,
        "background-color:#FFFEFA;background-image:linear-gradient(#DDE6EE 2px,transparent 2px),linear-gradient(90deg,#DDE6EE 2px,transparent 2px);background-size:54px 54px",
        (first
          ? ttl(m, this, 84, 54, 912, 64, 36, 700, 88, "", `<span style="background:linear-gradient(transparent 62%,${c.s} 62%)">${esc(m.title)}</span>`) +
            at(84, 150, 912, `font-size:38px;line-height:60px;color:${c.a}`, esc(m.sub)) +
            `<svg style="position:absolute;left:84px;top:216px" width="912" height="20"><path d="M0 10${" q12 -12 24 0 t24 0".repeat(19)}" fill="none" stroke="${c.a}" stroke-width="4"></path></svg>`
          : "") + b,
      );
    },
  },
  {
    name: "题卡",
    k: { ink: "#111", line: "#D5DAE0", dark: 0, card: 1 },
    font: SANS,
    w: 984,
    fs: 34,
    cols: [48],
    top: [254, 56],
    bot: 1392,
    gap: { ...G, p: [0, 0], li: [16, 30], pt: [14, 26], h: [26, 40] },
    r: {
      h: (b, c) =>
        D(
          "",
          `<div style="display:inline-block;background:${c.a};color:#fff;border-radius:14px;padding:4px 26px;font-size:38px;line-height:58px;font-weight:800">${esc(b.t)}</div>`,
        ),
      p: (b, c) =>
        D(
          `box-sizing:border-box;background:#fff;padding:10px 40px;font-size:35px;line-height:60px;text-align:justify;${b.cont ? "" : "text-indent:2em"}`,
          rich(b.t, `color:${c.a}`),
        ),
      li: (b, c) =>
        D(
          "box-sizing:border-box;background:#fff;border-radius:18px;padding:16px 24px;font-size:38px;line-height:54px;font-weight:600;display:flex;gap:20px",
          D(`flex:0 0 54px;height:54px;border-radius:12px;background:${c.a};color:#fff;font-size:30px;line-height:54px;text-align:center`, b.n) +
            D("flex:1", rich(b.t, `color:${c.a}`)),
        ),
      pt: (b, c) => D("box-sizing:border-box;background:#fff;border-radius:18px;padding:18px 28px;font-size:35px;line-height:52px", rich(b.t, `color:${c.a}`)),
      row: (b, c) =>
        two(
          esc(b.k),
          rich(b.v, `color:${c.a}`),
          230,
          `padding:18px 26px;font-weight:800;color:${c.a}`,
          "padding:18px 24px 18px 0",
          `background:#fff;font-size:35px;line-height:50px;border-bottom:3px solid ${c.s}`,
        ),
    },
    page(b, m, c, first) {
      return wrap(
        SANS,
        `background:${c.s}`,
        (first
          ? at(0, 0, 1080, `height:226px;background:${c.a}`, "") +
            ttl(m, this, 56, 36, 968, 60, 34, 800, 84, "color:#fff") +
            at(56, 128, 968, "color:#fff;font-size:36px;line-height:56px;font-weight:500", esc(m.sub))
          : "") + b,
      );
    },
  },
  {
    name: "荧光重点",
    k: { ink: "#111", line: "#111", dark: 0, yel: 1 },
    font: SANS,
    w: 952,
    fs: 37,
    cols: [64],
    top: [300, 80],
    bot: 1390,
    gap: { ...G, li: [22, 50] },
    r: {
      h: (b) => D("", `<span style="display:inline-block;background:#111;color:#FFE94A;font-size:42px;line-height:66px;font-weight:900;padding:0 20px">${esc(b.t)}</span>`),
      p: (b) => D(`font-size:37px;line-height:64px;text-align:justify;${b.cont ? "" : "text-indent:2em"}`, rich(b.t, "background:#FFE94A;padding:2px 4px")),
      li: (b, c) =>
        D(
          "font-size:43px;line-height:66px;font-weight:800",
          `<span style="background:${b.n % 2 ? "#FFE94A" : "transparent"};-webkit-box-decoration-break:clone;box-decoration-break:clone;padding:3px 8px">${b.n}. ${rich(b.t, `color:${c.a}`)}</span>`,
        ),
      pt: (b) => D("font-size:38px;line-height:58px;padding-left:44px;text-indent:-44px", `<b>${b.n}.</b> ` + rich(b.t, "background:#FFE94A;padding:2px 4px")),
      row: (b, c) =>
        two(
          esc(b.k),
          rich(b.v, `color:${c.a}`),
          230,
          "font-weight:900",
          "font-weight:500",
          `font-size:38px;line-height:54px;padding:14px 12px;background:${b.i % 2 ? "#fff" : "#FFF6B8"}`,
        ),
    },
    page(b, m, c, first) {
      return wrap(
        SANS,
        "background:#fff",
        (first
          ? ttl(m, this, 64, 52, 952, 76, 38, 900, 98) +
            at(
              64,
              166,
              952,
              "",
              `<div style="display:inline-block;background:#111;color:#FFE94A;font-weight:800;font-size:42px;line-height:70px;padding:0 24px;white-space:nowrap">${esc(m.sub)}</div>`,
            ) +
            at(64, 266, 952, "border-top:6px solid #111", "")
          : "") + b,
      );
    },
  },
  {
    name: "错题本",
    k: { ink: "#111", line: "#A9BDB2", dark: 0 },
    font: KAI,
    w: 850,
    fs: 37,
    cols: [170],
    top: [280, 112],
    bot: 1400,
    unit: 56,
    gap: { h: [56, 56], p: [0, 0], li: [56, 56], pt: [0, 0], row: [0, 0], tl: [56, 56], tb: [56, 56] },
    r: (() => {
      const n = (t, c) => `<div style="position:absolute;left:-130px;top:0;width:86px;text-align:right;font-weight:700;color:${c.a};font-size:42px">${t}</div>`,
        B = "position:relative;font-size:37px;line-height:56px;";
      return {
        h: (b, c) => D(B + `font-size:43px;font-weight:700;color:${c.a}`, n("★", c) + esc(b.t)),
        p: (b, c) => D(B + `text-align:justify;${b.cont ? "" : "text-indent:2em"}`, rich(b.t, `color:${c.a}`)),
        li: (b, c) => D(B + "font-size:41px", n(b.n, c) + rich(b.t, `color:${c.a}`)),
        pt: (b, c) => D(B, n(b.n, c) + rich(b.t, `color:${c.a}`)),
        row: (b, c) => two(esc(b.k), rich(b.v, `color:${c.a}`), 210, `font-weight:700;color:${c.a}`, "", B),
      };
    })(),
    page(b, m, c, first) {
      return wrap(
        KAI,
        "background-color:#FFFDF5;background-image:linear-gradient(transparent 54px,#CFE0D6 54px);background-size:100% 56px",
        at(138, 0, 0, `height:1440px;border-left:3px solid ${c.a}`, "") +
          (first ? ttl(m, this, 170, 56, 850, 62, 34, 700, 112) + at(170, 168, 850, `line-height:56px;font-size:38px;color:${c.a}`, esc(m.sub)) : "") +
          b,
      );
    },
  },
  {
    name: "备忘录",
    k: { ink: "#111", line: "#C9B26A", dark: 0 },
    font: SERIF,
    w: 902,
    fs: 36,
    cols: [89],
    top: [440, 150],
    bot: 1396,
    gap: { ...G, li: [22, 44] },
    r: {
      h: (b, c) => D(`font-size:42px;line-height:60px;font-weight:700;color:${c.a}`, esc(b.t)),
      p: (b, c) => D(`font-size:36px;line-height:60px;text-align:justify;${b.cont ? "" : "text-indent:2em"}`, rich(b.t, `background:${BAR[0]};color:${c.a}`)),
      li: (b, c) => D(`font-size:42px;line-height:58px;padding:5px 10px;background:${BAR[(b.n - 1) % 6]}`, b.n + "." + rich(b.t, `color:${c.a}`)),
      pt: (b, c) => D(`font-size:36px;line-height:54px;padding:4px 10px`, b.n + "." + rich(b.t, `background:${BAR[(b.n - 1) % 6]};color:${c.a}`)),
      row: (b, c) =>
        two(
          esc(b.k),
          rich(b.v, `color:${c.a}`),
          220,
          "font-weight:700",
          "",
          `font-size:36px;line-height:52px;padding:12px 12px;background:${BAR[b.i % 6]};border-bottom:6px solid #fff`,
        ),
    },
    page(b, m, c, first) {
      return wrap(
        SERIF,
        "background:#fff",
        at(
          24,
          46,
          1002,
          `display:flex;align-items:center;color:#B98A00;font-family:${SERIF};font-size:42px;font-weight:700`,
          `<svg width="30" height="52" viewBox="0 0 30 52"><path d="M26 4 5 26l21 22" fill="none" stroke="#D9B02F" stroke-width="7"></path></svg><span style="margin-left:22px;flex:1">备忘录</span><span>完成</span>`,
        ) +
          (first
            ? ttl(m, this, 60, 172, 960, 70, 38, 600, 104, "text-align:center") +
              at(60, 282, 960, `text-align:center;font-weight:600;font-size:46px;line-height:70px;color:${c.a}`, esc(m.sub)) +
              at(60, 374, 960, `border-top:4px solid ${c.a}`, "") +
              at(60, 397, 960, `border-top:4px dashed ${c.a}`, "")
            : "") +
          b,
      );
    },
  },
  {
    name: "黑板",
    k: { ink: "#F4F4EC", line: "rgba(255,255,255,.55)", dark: 1 },
    font: KAI,
    w: 900,
    fs: 38,
    cols: [90],
    top: [276, 90],
    bot: 1356,
    ink: "#F4F4EC",
    gap: { ...G, li: [20, 46] },
    r: {
      h: (b) => D("font-size:44px;line-height:62px;font-weight:700;color:#FFE066", `【${esc(b.t)}】`),
      p: (b, c) => D(`font-size:38px;line-height:62px;text-align:justify;${b.cont ? "" : "text-indent:2em"}`, rich(b.t, `color:${c.l}`)),
      li: (b, c) => D("font-size:42px;line-height:60px;padding-left:66px;text-indent:-66px", `<b style="color:#FFE066">${b.n}. </b>` + rich(b.t, `color:${c.l}`)),
      pt: (b, c) =>
        D(
          "font-size:38px;line-height:56px;padding-left:44px;text-indent:-44px",
          `<b style="color:#FFE066">${b.n}. </b>` + rich(b.t, `color:${c.l};border-bottom:3px solid ${c.l}`),
        ),
      row: (b, c) =>
        two(
          esc(b.k),
          rich(b.v, `color:${c.l}`),
          230,
          "font-weight:700;color:#FFE066",
          "",
          `font-size:38px;line-height:54px;padding:13px 6px;border-bottom:2px dashed rgba(255,255,255,.45)`,
        ),
    },
    page(b, m, c, first) {
      return wrap(
        KAI,
        `background:${c.bd};box-sizing:border-box;border:26px solid #9A6A3A`,
        D(
          "position:absolute;left:-26px;top:-26px;width:1080px;height:1440px",
          (first
            ? ttl(m, this, 90, 70, 900, 68, 36, 700, 92, "text-align:center") +
              at(90, 168, 900, `text-align:center;font-size:40px;line-height:60px;color:${c.l}`, esc(m.sub)) +
              at(90, 244, 900, "border-top:4px solid #F4F4EC", "")
            : "") + b,
        ),
        "#F4F4EC",
      );
    },
  },
];

/* 时间轴和合并单元格的表格：各样式共用，颜色跟着样式走 */
const skin = (s, c) => {
  const k = s.k,
    a = k.dark ? k.fix || c.l : c.a;
  return { ink: k.ink, line: k.line, a, soft: k.dark ? "rgba(255,255,255,.09)" : k.yel ? "#FFF3A6" : c.s, cell: k.card ? "#fff" : "transparent", dot: k.dark ? "#FFE066" : a };
};
const TL = (s) => (b, c) => {
  const q = skin(s, c),
    n = b.items.length,
    f = Math.min(34, Math.floor(s.w / n / 5.6)),
    sf = s.unit ? "line-height:56px" : `line-height:${Math.round(f * 1.5)}px`;
  return D(
    `box-sizing:border-box;background:${q.soft};color:${q.ink};border-radius:14px;padding:${s.unit ? 0 : 22}px 6px;font-size:${f}px;${sf};position:relative;display:flex;text-align:center`,
    b.items
      .map((x, i) =>
        D(
          "flex:1;min-width:0",
          D("font-weight:700;white-space:nowrap", esc(x.d)) +
            D(
              "position:relative;height:28px",
              D(`position:absolute;left:${i ? 0 : 50}%;right:${i < n - 1 ? 0 : 50}%;top:12px;height:4px;background:${q.line}`, "") +
                D(`position:absolute;left:50%;top:2px;width:24px;height:24px;margin-left:-12px;border-radius:50%;background:${q.dot}`, ""),
            ) +
            D(`color:${k0(s) ? q.ink : q.a};white-space:nowrap`, esc(x.t)),
        ),
      )
      .join("") + (s.unit ? D("position:absolute;left:0;bottom:-28px;height:28px;width:1px", "") : ""),
  );
};
const k0 = (s) => s.k.dark;
const TB = (s) => (b, c) => {
  const q = skin(s, c),
    f = s.w < 600 ? 25 : Math.min(s.fs, 35),
    bd = `border:2px solid ${q.line};padding:9px 12px;`;
  let h = "";
  b.rows.forEach((r, i) => {
    const first = !i || b.rows[i - 1].g !== r.g;
    let span = 0;
    if (first) for (let j = i; j < b.rows.length && b.rows[j].g === r.g; j++) span++;
    h +=
      "<tr>" +
      (first ? `<td rowspan="${span}" style="${bd}width:22%;text-align:center;font-weight:700;background:${q.soft};color:${q.ink}">${rich(r.gg || r.g, "")}</td>` : "") +
      `<td style="${bd}background:${q.cell}">${rich(r.c, `color:${q.a}`)}</td><td style="${bd}width:24%;text-align:center;background:${q.cell}">${rich(r.n, `color:${q.a}`)}</td></tr>`;
  });
  return `<table style="width:100%;border-collapse:collapse;color:${q.ink};font-size:${f}px;line-height:${Math.round(f * 1.42)}px"><tbody>${h}</tbody></table>`;
};
/* 三种后加的样式：活页、夜间备忘录、代码夜。按参数生成八种块 */
const gen = (o) => ({
  h: (b, c) => D(`font-size:${o.fs + 5}px;line-height:${o.lh + 8}px;font-weight:800;color:${o.h(c)}`, esc(b.t)),
  p: (b, c) => D(`font-size:${o.fs}px;line-height:${o.lh + 10}px;text-align:justify`, rich(b.t, o.m(c))),
  li: (b, c) => D(`font-size:${o.fs + 3}px;line-height:${o.lh + 4}px;padding-left:66px;text-indent:-66px`, `<b style="color:${o.a(c)}">${b.n}. </b>` + rich(b.t, o.m(c))),
  pt: (b, c) => D(`font-size:${o.fs}px;line-height:${o.lh + 2}px;padding-left:50px;text-indent:-50px`, `<b style="color:${o.a(c)}">${b.n}. </b>` + rich(b.t, o.m(c))),
  row: (b, c) =>
    two(esc(b.k), rich(b.v, o.m(c)), 220, `font-weight:700;color:${o.a(c)}`, "", `font-size:${o.fs}px;line-height:${o.lh}px;padding:13px 6px;border-bottom:2px solid ${o.ln}`),
});
const NG = { ...G, p: [18, 34], pt: [16, 34] };
S.push(
  {
    name: "活页",
    k: { ink: "#111", line: "#222", dark: 0 },
    font: SANS,
    w: 984,
    fs: 37,
    cols: [48],
    top: [318, 170],
    bot: 1396,
    gap: NG,
    r: gen({ w: 984, fs: 37, lh: 54, ln: "#C9CED6", a: (c) => c.a, h: () => "#111", m: (c) => `color:${c.a}` }),
    page(b, m, c, first) {
      return wrap(
        SANS,
        "background:#fff",
        at(0, 0, 1080, `height:112px;background:${c.s};border-bottom:3px solid ${c.a}`, "") +
          [...Array(10)].map((_, i) => at(40 + i * 106, 30, 50, "height:50px;border-radius:50%;background:#fff;box-shadow:inset 0 5px 8px rgba(0,0,0,.28)", "")).join("") +
          (first ? ttl(m, this, 40, 142, 1000, 60, 34, 900, 84) + at(48, 232, 984, `font-size:36px;line-height:54px;color:${c.a};font-weight:700`, esc(m.sub)) : "") +
          b,
      );
    },
  },
  {
    name: "夜间备忘录",
    k: { ink: "#F0D99A", line: "#7A6A3A", dark: 1, fix: "#FFD25A" },
    font: SERIF,
    w: 984,
    fs: 39,
    cols: [48],
    top: [336, 160],
    bot: 1392,
    gap: NG,
    ink: "#F0D99A",
    r: gen({ w: 984, fs: 39, lh: 58, ln: "#4A4128", a: () => "#FFD25A", h: () => "#FFD25A", m: () => "color:#FFF;font-weight:700" }),
    page(b, m, c, first) {
      return wrap(
        SERIF,
        "background:#050505",
        at(
          40,
          40,
          1000,
          `display:flex;align-items:center;color:#D9B02F;font-family:${SANS};font-size:42px;line-height:60px`,
          `<svg width="30" height="52" viewBox="0 0 30 52"><path d="M26 4 5 26l21 22" fill="none" stroke="#D9B02F" stroke-width="6"></path></svg><span style="margin-left:18px;flex:1">备忘录</span><span>完成</span>`,
        ) +
          (first ? ttl(m, this, 48, 134, 984, 74, 38, 900, 104, "color:#FFD25A") + at(48, 246, 984, "font-size:38px;line-height:58px;color:#C9A94E", esc(m.sub)) : "") +
          b,
        "#F0D99A",
      );
    },
  },
  {
    name: "深色网格",
    k: { ink: "#F2F4F8", line: "#4A5570", dark: 1 },
    font: SANS,
    w: 984,
    fs: 38,
    cols: [48],
    top: [356, 90],
    bot: 1392,
    gap: NG,
    ink: "#F2F4F8",
    r: gen({ w: 984, fs: 38, lh: 58, ln: "#38415A", a: (c) => c.l, h: (c) => c.l, m: (c) => `color:${c.l};font-weight:700` }),
    page(b, m, c, first) {
      return wrap(
        SANS,
        "background-color:#141824;background-image:linear-gradient(#232A3D 2px,transparent 2px),linear-gradient(90deg,#232A3D 2px,transparent 2px);background-size:72px 72px",
        (first
          ? at(48, 64, 984, `display:flex;gap:16px`, ["#FF6B6B", "#FFD25A", "#5BD28A"].map((x) => D(`width:26px;height:26px;border-radius:50%;background:${x}`, "")).join("")) +
            ttl(m, this, 48, 122, 984, 76, 38, 900, 110) +
            at(48, 246, 984, `font-size:38px;line-height:60px;color:${c.l}`, esc(m.sub))
          : "") + b,
        "#F2F4F8",
      );
    },
  },
);
S.forEach((s) => {
  s.r.tl = TL(s);
  s.r.tb = TB(s);
});
/* 每类内容能用哪些样式 */
export const FOR = Object.fromEntries(
  Object.entries({
    考情: ["活页", "方格笔记", "题卡", "荧光重点", "备忘录", "黑板", "密封线卷", "深色网格"],
    范文: ["备忘录", "密封线卷", "方格笔记", "题卡", "荧光重点", "错题本", "黑板", "活页"],
    笔记: ["方格笔记", "荧光重点", "错题本", "题卡", "备忘录", "黑板", "活页", "双栏试卷"],
    经验: ["夜间备忘录", "深色网格", "备忘录", "错题本", "荧光重点", "黑板", "活页", "方格笔记"],
  }).map(([k, l]) => [k, l.map((n) => S.findIndex((s) => s.name === n))]),
);
const cl = (t) => String(t ?? "").replace(/[\uE000-\uE002]/g, "");
const tagB = (b) => {
  const o = { ...b },
    i = b.id;
  if (b.t != null) o.t = b.type === "p" && (b.cont || b.cut) ? TG(`b.${i}.part.${b.from || 0}.${b.t.length}`, b.t) : TG(`b.${i}.t`, b.t);
  if (b.k != null) o.k = TG(`b.${i}.k`, b.k);
  if (b.v != null) o.v = TG(`b.${i}.v`, b.v);
  if (b.items) o.items = b.items.map((x, j) => ({ d: TG(`b.${i}.items.${j}.d`, x.d), t: TG(`b.${i}.items.${j}.t`, x.t) }));
  if (b.rows) o.rows = b.rows.map((x, j) => ({ g: x.g, gg: TG(`b.${i}.rows.${j}.g`, x.g), c: TG(`b.${i}.rows.${j}.c`, x.c), n: TG(`b.${i}.rows.${j}.n`, x.n) }));
  return o;
};
const tagM = (m) => ({ ...m, title: TG("m.title", m.title), sub: TG("m.sub", m.sub), info: m.info.map((t, i) => TG("m.info." + i, t)) });

const SCALES = [1.36, 1.24, 1.14, 1.06, 1, 0.96, 0.92, 0.88];
const split = (b, free, h) => {
  // 放不下时怎么拆：段落按字拆
  if (b.type === "p") {
    let lo = 0,
      hi = b.t.length;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (h({ ...b, t: b.t.slice(0, m) }) <= free) lo = m;
      else hi = m - 1;
    }
    while (lo > 0 && (/[，。、；：？！”）》]/.test(b.t[lo] || "") || b.t.slice(0, lo).split("**").length % 2 === 0)) lo--;
    return lo >= 40 && b.t.length - lo >= 20
      ? [
          { ...b, t: b.t.slice(0, lo), cut: true },
          { ...b, t: b.t.slice(lo), cont: true, from: (b.from || 0) + lo },
        ]
      : null;
  }
  return null;
};
function fill(s, c, bs, z) {
  const warn = [],
    C = s.cols;
  const html = (b0) => {
      const b = tagB(b0);
      return z === 1 ? s.r[b.type](b, c) : D(`zoom:${z}`, s.r[b.type](b, c));
    },
    h = (b) => Math.ceil(size(`<div style="width:${s.w}px;font-family:${s.font}">${html(b)}</div>`).h);
  const gap = (b, i) => (i ? s.gap[b.type][0] : 0),
    slots = [];
  let cur,
    pg = 0,
    ci = 0;
  const open = () => {
    cur = { pg, items: [], used: 0, room: s.bot - s.top[pg ? 1 : 0], ci };
    slots.push(cur);
    if (++ci === C.length) {
      ci = 0;
      pg++;
    }
  };
  open();
  const put = (b, x) => {
    cur.used += x + gap(b, cur.items.length);
    cur.items.push({ b, h: x });
  };
  const todo = bs.slice();
  while (todo.length) {
    const b = todo.shift(),
      x = h(b),
      free = cur.room - cur.used - gap(b, cur.items.length);
    const nx = b.type === "h" && todo[0] ? Math.min(h(todo[0]), 160) + s.gap[todo[0].type][0] : 0; // 小标题不单独留在页底
    if (x + nx <= free) {
      put(b, x);
      continue;
    }
    if (b.type === "p" || free > cur.room * 0.16 || !cur.items.length) {
      const sp = split(b, free, h);
      if (sp) {
        put(sp[0], h(sp[0]));
        todo.unshift(sp[1]);
        open();
        continue;
      }
    }
    if (!cur.items.length) {
      warn.push("有一块内容太长，一页放不下");
      put(b, x);
      continue;
    }
    open();
    todo.unshift(b);
  }
  if (C.length === 1 && slots.length > 1) {
    const L = slots.at(-1),
      P = slots.at(-2),
      ok = () => {
        const a = P.items.at(-1),
          v = P.items.at(-2);
        return a && v && a.b.type !== "p" && v.b.type !== "h" && P.items.length > 3 && L.used < P.used - a.h && L.used < L.room * 0.4 && L.used + a.h + 60 < L.room;
      };
    while (ok()) {
      const a = P.items.pop();
      P.used -= a.h + s.gap[a.b.type][0];
      L.used += a.h + s.gap[L.items[0].b.type][0];
      L.items.unshift(a);
    }
  }
  const blank =
    slots.slice(0, -1).reduce((t, l) => t + Math.max(0, 1 - l.used / l.room - 0.1), 0) +
    slots.length * 0.02 +
    (slots.length > 1 && slots.at(-1).used < slots.at(-1).room * 0.3 ? 0.15 : 0);
  return { slots, warn, blank, html };
}
const KIND = ["h", "p", "li", "pt", "row", "tl", "tb"];
/** 排成一页一页。d 里有样式 style、颜色 th、字号 dz、标题 m、内容块 bs */
export function layoutInner(d) {
  const s = S[d.style] || S[0],
    c = TH[d.th] || TH[0],
    m = tagM(d.m),
    dz = Number(d.dz) || 0,
    bs = d.bs.map((b, id) => ({ ...b, id, n: Number(b.n) || 0, i: Number(b.i) || 0 })).filter((b) => KIND.includes(b.type));
  if (!bs.length) return { pages: [s.page("", m, c, true, 0, 1)], warn: ["还没有内容"], used: [] };
  let best = null;
  for (const k0 of s.unit ? [1] : SCALES) {
    const k = k0 * (1 + dz * 0.08),
      f = fill(s, c, bs, k);
    if (k0 > 1.06 && f.slots.length > 1) continue;
    if (f.slots.length === 1) f.blank += (1 - f.slots[0].used / f.slots[0].room) * 0.4;
    if (!best || f.blank < best.blank - 0.03) best = f;
  }
  const { slots, warn, html } = best,
    n = slots.at(-1).pg + 1,
    pages = [];
  for (let i = 0; i < n; i++) {
    let out = "";
    for (const l of slots.filter((x) => x.pg === i)) {
      const it = l.items,
        lo = it.reduce((t, a, j) => t + (j ? s.gap[a.b.type][0] : 0), 0),
        hi = it.reduce((t, a, j) => t + (j ? s.gap[a.b.type][1] : 0), 0),
        free = l.room - it.reduce((t, a) => t + a.h, 0) - lo,
        t = hi > lo ? Math.max(0, Math.min(1, free / (hi - lo))) : 0;
      let y = s.top[i ? 1 : 0];
      it.forEach((a, j) => {
        const g = s.gap[a.b.type];
        if (j) y += g[0] + (g[1] - g[0]) * t;
        out += `<div data-b="${a.b.id}" style="position:absolute;left:${s.cols[l.ci]}px;top:${Math.round(y)}px;width:${s.w}px">${html(a.b)}</div>`;
        y += a.h;
      });
      if (y > s.bot + 2) warn.push(`第 ${i + 1} 页超出`);
    }
    pages.push(s.page(out, m, c, i === 0, i, n));
  }
  return { pages, warn: [...new Set(warn)], used: [] };
}
/** 粘贴的文字分成内容块 */
export function toBlocks(type, text) {
  const L = text
      .split(/\r?\n/)
      .map((t) => t.trim())
      .filter(Boolean),
    out = [];
  let n = 0;
  for (const t of L) {
    const last = out.at(-1);
    let m;
    if ((m = t.match(/^(\S*\d+月\d+[日号]?|待通知|待定)[\s:：]+(\S{1,8})$/))) {
      if (last?.type !== "tl") out.push({ type: "tl", items: [] });
      out.at(-1).items.push({ d: m[1], t: m[2] });
      continue;
    }
    const c = t.split(/\s*[｜|\t]\s*/);
    if (c.length === 3) {
      if (last?.type !== "tb") out.push({ type: "tb", rows: [] });
      out.at(-1).rows.push({ g: c[0], c: c[1], n: c[2] });
      continue;
    }
    if (c.length === 2) {
      out.push({ type: "row", i: last?.type === "row" ? last.i + 1 : 0, k: c[0], v: c[1] });
      continue;
    }
    if (t.length < 28 && (/^[一二三四五六七八九十]+、/.test(t) || /^[【（].+[】）]$/.test(t) || /[：:]$/.test(t))) {
      out.push({ type: "h", t: t.replace(/^[【（](.+)[】）]$/, "$1").replace(/[:：]$/, "") });
      continue;
    }
    if ((m = t.match(/^\d{1,3}\s*[.．、]\s*(.+)$/))) {
      n++;
      out.push({ type: type === "范文" ? "li" : "pt", n, t: m[1] });
      continue;
    }
    out.push({ type: "p", t });
  }
  return out;
}

export const TYPES = ["押题", "考情", "范文", "笔记", "经验"];
/** 内容块变回文字，在图上改过以后，左边的文案跟着变 */
export const toText = (bs) =>
  bs
    .filter((b) => b.t !== "")
    .map((b) =>
      b.type === "h"
        ? /^[一二三四五六七八九十]+、/.test(b.t)
          ? b.t
          : b.t + "："
        : b.type === "li" || b.type === "pt"
          ? `${b.n}. ${b.t}`
          : b.type === "row"
            ? `${b.k}｜${b.v}`
            : b.type === "tl"
              ? b.items.map((x) => `${x.d} ${x.t}`).join("\n")
              : b.type === "tb"
                ? b.rows.map((r) => `${r.g}｜${r.c}｜${r.n}`).join("\n")
                : b.t,
    )
    .join("\n");
/** PDF 里一段话会按版面断成好几行，接回去 */
export function joinLines(L) {
  const max = Math.max(...L.map((t) => t.length)),
    out = [];
  let full = false;
  for (const t of L) {
    const start = /^([一二三四五六七八九十]+、|\d{1,3}\s*[.．、]|[（(][一二三四五六七八九十\d]+[)）]|[①-⑨●■◆【])/.test(t);
    if (full && !start && !/[。！？：:；;]$/.test(out.at(-1))) out[out.length - 1] += t;
    else out.push(t);
    full = t.length >= max * 0.82;
  }
  return out;
}
