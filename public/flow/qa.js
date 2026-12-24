/* 问答速记定稿样例：照 Guo 发的中国银行那几张做。白底，一行一题，红字标考了几次。一题存成 [问题, 答案, 标签, 近几年]，只有一项的是小标题 */
const Wenda = (() => {
  /* 名字、配色（没用）、画法编号。三种字体各三种 */
  const LIST = [["黑体，红字次数", 0, 3], ["黑体，手写几年考几次", 0, 2], ["黑体，备忘录打字", 0, 12], ["宋体，不放抬头", 0, 1], ["宋体加粗，红字答案", 0, 0], ["宋体，斜角标题条", 0, 11], ["楷体，只列问题", 0, 4], ["楷体，蓝色划线答案", 0, 10], ["楷体，粉色划线答案", 0, 13]];
  const times = (x) => +((String(x[2] || "").match(/(\d+)\s*次/) || [])[1] || 0);
  /** 抬头的单位标志：自己传的，没传就留虚线框 */
  const logo = (d) => (d.nologo ? "" : d.pic || "");

  /** 参考图里银行的标志自带名字，就不再写标题；别的单位标志和标题一起放。能自己换 */
  const alone = (d) => (d.lt ? d.lt === "solo" : false);

  const draw = ({ fin, i: at, d, t, box, u, S, Q, long, top, ic, I, im }) => {
    const i = LIST[at][2];
    const F = (n) => `font-family:${Q(n)}`, song = F("宋体"), hei = F("黑体"), kai = F("楷体"), xing = F("行楷"), RED = "#e60012", rm = im.e("logo").del, src = rm ? "" : logo(d);
    /* 单位标志：没放的时候留一个虚线框，只在挑版式和改字时看得到，成品里自动收起来。solo 是只放标志、不放标题 */
    const hold = !src && !rm && !d.nologo && !fin, solo = !!src && alone(d);
    const spot = (w, h) => im.fl("logo", `<span class="lph" style="width:${u(w)};height:${u(h)};font-size:${u(26)}">＋ 单位标志</span>`), mark = (h, w) => im.fl("logo", `<img src="${Tu.url(src)}" alt="" style="height:${u(h)};max-width:${u(w)};object-fit:contain">`, "mix-blend-mode:multiply;flex:none");
    let no = 0; const all = d.items.map((x, j) => ({ x, j, g: x.length === 1, n: times(x), no: x.length === 1 ? 0 : ++no })), its = all.filter((o) => !o.g);
    const cell = (o, k, txt, fs, css, pre = "") => (txt ? t(`items.${o.j}.${k}`, txt, fs, `display:inline;line-height:inherit;${css}`, { inl: 1, pre }) : "");
    const q = (o, fs, pre) => cell(o, 0, o.x[0], fs, "", pre), a = (o, fs, pre) => cell(o, 1, o.x[1], fs, "", pre);
    const tag = (o, fs, css, wrap = 0) => (o.x[2] ? `<span style="${wrap ? "" : "white-space:nowrap;"}font-size:${S(fs)};${css}">${cell(o, 2, `【${o.x[2]}】`, fs, `${wrap ? "white-space:normal;" : "white-space:nowrap;"}${css}`)}</span>` : "");
    const row = (fs, lh, css, inner) => `<span style="display:block;font-size:${S(fs)};line-height:${lh};color:#111;${css}">${inner}</span>`;
    /* 数字后面的缩进，折行时和上一行的字对齐 */
    const num = (o, fs, lh, css, tail, w) => `<span style="display:block;padding-left:${S(w)};font-size:${S(fs)};line-height:${lh};color:#111;${css}">${q(o, fs, `<span class="hg" style="display:inline-block;white-space:nowrap;width:${w / fs}em;margin-left:${-w / fs}em">${o.no}.</span>`)}${tail}</span>`;
    const rows = (fs, lh, css, f) => all.map((o) => (o.g ? row(fs, lh, css, t(`items.${o.j}.0`, o.x[0], fs, `font-weight:800;line-height:inherit;${css}`)) : f(o))).join("");
    const body = (x, y, h, inner, g = 1.25) => box(x, y, 1080 - x - 24, h, "", inner, "fb grow nw", g);
    const ttl = (fs, max, css) => t("title", d.title, Math.min(fs, max / long(d.title)), `--s:1;line-height:1.3;white-space:nowrap;color:#111;${css}`);
    const head = (y, h, img, fs, css) => {
      const flex = `display:flex;align-items:center;justify-content:center;gap:${u(26)}`; if (solo) return box(0, y, 1080, h, flex, mark(img, 900)); if (src) return box(0, y, 1080, h, flex, mark(Math.min(img, 124), 330) + ttl(fs, 640, css));
      const T = ttl(fs, y < 80 ? 640 : 940, css), w = Math.min(fs, (y < 80 ? 640 : 940) / long(d.title)) * long(d.title); if (!hold) return box(0, y, 1080, h, flex, T);
      /* 虚线框不占标题的地方：旁边放得下就放左边，标题太长就放上面 */
      return box(0, y, 1080, h, flex, T) + (w < 690 ? box(540 - w / 2 - 188, y + (h - 88) / 2, 170, 88, "", spot(170, 88)) : box(430, y - 66, 220, 62, "", spot(220, 62)));
    };
    /* 标题靠左的几版，标志在右上角 */
    const right = (y, h) => (src || hold ? box(760, y, 290, h, "display:flex;align-items:center;justify-content:flex-end", src ? mark(h, 290) : spot(170, h - 8)) : "");
    /* 不写标题的几版，标志单独占一行；没有标志就不留空 */
    const line = src || hold ? 104 : 0, strip = line ? box(0, 26, 1080, 96, "display:flex;align-items:center;justify-content:center", src ? mark(96, 760) : spot(250, 76)) : "";
    const big = (f = hei) => head(84, 150, 134, 80, `${f};font-weight:700`);

    if (i === 0) return ["#fff", head(12, 118, 100, 66, `${song};font-weight:900`) + box(0, 137, 1080, 5, "background:#9b9b9b", "")
      + body(52, 158, 1262, rows(36, 1.72, song, (o) => row(36, 1.72, `${song};font-weight:900`, `${q(o, 36, `${o.no}. `)}${tag(o, 36, `${hei};color:${RED};font-weight:800`)}`) + (o.x[1] ? row(35, 1.72, `${hei};color:#cf2347`, a(o, 35, "答：")) : "")))];

    if (i === 1) return ["#fff", strip + body(28, 40 + line, 1370 - line, rows(46, 2, song, (o) => row(46, 2, song, `${q(o, 46, o.no + ".")}${tag(o, 46, `color:${RED}`, 1)}`)))];

    if (i === 2) return ["#fff", big() + body(52, 286, 1124, rows(42, 2.2, hei, (o) => { const y = o.x[2] && !/年/.test(o.x[2]) && o.n ? o.x[3] : ""; return row(42, 2.2, `${hei};display:flex;align-items:center;white-space:nowrap`, `<span style="display:block">${q(o, 42, `${o.no}. `)}</span>` + (o.x[2] ? `<span style="display:block;position:relative;top:${S([2, -3, 6, 10, 4, -12, -6, -2, -9, 9, 3, -5][o.no % 12])};margin-left:${S([48, 34, 62, 52, 70, 78, 66, 44, 26, 64, 30, 38][o.no % 12])};font-size:${S(54)};line-height:1;${xing};color:#c4161c">${y ? cell(o, 3, y, 54, "white-space:nowrap") + `<span style="padding-left:${S(12)}"></span>` : ""}${cell(o, 2, o.x[2].replace("了", ""), 54, "white-space:nowrap")}</span>` : "")); }))];

    if (i === 3) return ["#fff", big() + body(52, 282, 1126, rows(40, 2.12, hei, (o) => num(o, 40, 2.12, hei, tag(o, 40, "color:#c8202f;font-weight:700"), o.no > 9 || its.length < 10 ? 66 : 52)))];

    if (i === 4) return ["#fff", big(kai) + body(52, 282, 1126, rows(43, 2, kai, (o) => row(43, 2, kai, `${q(o, 43, o.no + ".")}${tag(o, 43, "color:#a3141c")}`)))];

    if (i === 10) return ["#fff", strip + body(30, 36 + line, 1376 - line, rows(38, 1.7, kai, (o) => `<span style="display:block;margin-bottom:${S(8)}">${row(38, 1.6, kai, `${q(o, 38, o.no + ".")}${tag(o, 38, "color:#a3141c")}`)}${o.x[1] ? row(38, 1.6, `${kai};color:#2b1a8f`, `<span style="text-decoration:underline;text-decoration-thickness:.05em;text-underline-offset:.2em">${a(o, 38, "答案：")}</span>`) : ""}</span>`))];

    const sky = (c, w, css) => `<svg viewBox="0 0 480 62" fill="none" stroke="${c}" stroke-width="1.200" stroke-linejoin="round" style="width:${u(w)};${css}"><path d="M0 61h480M10 61V38h70v23M10 34h70v4H10zM18 44h8v9h-8zM32 44h8v9h-8zM46 44h8v9h-8zM60 44h8v9h-8zM80 61V28h84v33M80 24h84v4H80zM90 34v27M102 34v27M114 34v27M126 34v27M138 34v27M150 34v27M164 61V16h152v45M160 10h160v6H160zM168 10V5h144v5M178 22v39M194 22v39M210 22v39M226 22v39M254 22v39M270 22v39M286 22v39M302 22v39M240 61V32a5 5 0 0 1 0 0M234 40h12v21h-12zM316 61V28h84v33M316 24h84v4h-84zM330 34v27M342 34v27M354 34v27M366 34v27M378 34v27M390 34v27M400 61V38h70v23M400 34h70v4h-70zM410 44h8v9h-8zM424 44h8v9h-8zM438 44h8v9h-8zM452 44h8v9h-8z"/></svg>`;
    const desk = (c, w, css) => `<svg viewBox="0 0 480 62" fill="none" stroke="${c}" stroke-width="1.200" stroke-linejoin="round" stroke-linecap="round" style="width:${u(w)};${css}"><path d="M0 61h480M180 61V50h96v11M184 50V40h86v10M178 40V30h90v10M188 50v11M192 40v10M186 30v10M200 55.500h60M204 45h54M198 35h56M300 61V8h40v53zM305 13h30v11h-30zM332 21v-5M305 29h7v6h-7zM316.500 29h7v6h-7zM328 29h7v6h-7zM305 39h7v6h-7zM316.500 39h7v6h-7zM328 39h7v16h-7zM305 49h18.500v6H305zM362 61V14h84v47M404 14v47M369 22h28M369 29h28M369 36h28M369 43h28M369 50h28M411 22h28M411 29h28M411 36h28M411 43h28M411 50h28M383 18v36M425 18v36M452 61l12-48 5 1.300L457 61M464 13l3.500-6 1.500 7.300"/></svg>`;

    if (i === 12) return ["#fff", top("#e2b34a", "备忘录", ic("#e2b34a", I.share) + ic("#e2b34a", I.more)) + box(48, 112, 984, 90, "display:flex;align-items:center", t("title", d.title, Math.min(62, 690 / long(d.title)), `--s:1;line-height:1.3;white-space:nowrap;${hei};color:#111;font-weight:700`)) + right(110, 92)
      + body(48, 212, 1206, rows(36, 1.56, hei, (o) => `<span style="display:block;margin-bottom:${S(8)}">${row(36, 1.5, `${hei};color:#1c1c1e`, `${q(o, 36, `${o.no}. `)}${tag(o, 36, "color:#d4141c")}`)}${o.x[1] ? row(36, 1.5, `${hei};color:#1c1c1e;font-weight:700`, a(o, 36)) : ""}</span>`))];

    if (i === 13) return ["#fff", box(0, 0, 1080, 128, `background:linear-gradient(90deg,#fff 30%,#fdeef4);border-bottom:${u(4)} solid #c94f7c88`, (solo ? "" : (/会计/.test(d.title) ? desk : sky)("#c94f7c99", src || hold ? 360 : 560, `position:absolute;right:${u(src || hold ? 310 : 10)};bottom:0`))) + (solo ? head(10, 108, 96, 60, "") : box(34, 0, 1000, 126, "display:flex;align-items:center;pointer-events:none", `<span style="pointer-events:auto">${t("title", d.title, Math.min(60, 560 / long(d.title)), `--s:1;line-height:1.3;white-space:nowrap;${kai};color:#7d1f45;font-weight:700`)}</span>`)) + (solo ? "" : right(14, 98))
      + body(32, 146, 1276, rows(37, 1.6, kai, (o) => `<span style="display:block;margin-bottom:${S(9)}">${row(37, 1.5, kai, `${q(o, 37, o.no + ".")}${tag(o, 37, "color:#a3141c;font-weight:700")}`)}${o.x[1] ? row(37, 1.5, `${kai};color:#d9628f;font-weight:700`, `<span style="text-decoration:underline;text-decoration-thickness:.05em;text-underline-offset:.2em">${a(o, 37, "答案：")}</span>`) : ""}</span>`))];

    const w = Math.min(730, 210 + long(d.title) * 62);
    return ["#fff", box(0, 24, w, 96, `background:#8ecdf0;clip-path:polygon(0 0,calc(100% - ${u(80)}) 0,100% 100%,0 100%);display:flex;align-items:center;padding-left:${u(40)}`, t("title", d.title, Math.min(66, (w - 160) / long(d.title)), `--s:1;line-height:1.3;white-space:nowrap;${F("标题黑")};color:#ef7d1a;letter-spacing:.05em`)) + right(24, 96)
      + body(28, 138, 1284, rows(37, 1.6, song, (o) => `<span style="display:block;margin-bottom:${S(8)}">${row(37, 1.6, song, `${q(o, 37, `Q${o.no}：`)}${tag(o, 37, "color:#a3141c")}`)}${o.x[1] ? row(37, 1.6, song, a(o, 37, "A：")) : ""}</span>`))];
  };
  /** 左边表单里的文字和数据互相转 */
  const text = (items) => items.map((x) => (x.length === 1 ? "#" + x[0] : [x[0] + (x[2] ? `【${x[2]}】` : ""), x[1], x[3]].filter((y, j) => j < 2 || y).join("\n"))).join("\n\n");
  const parse = (v) => v.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).slice(0, 26).map((x) => { if (/^[#＃]/.test(x)) return [x.replace(/^[#＃]\s*/, "").split("\n")[0]]; const l = x.split("\n"), m = l[0].match(/【([^】]*)】\s*$/); return [m ? l[0].slice(0, m.index).trim() : l[0].trim(), (l[1] || "").trim(), m ? m[1].trim() : "", l.slice(2).join(" ").trim()]; });
  return { LIST, draw, text, parse, logo, alone };
})();
