/* ---------- 押题的另外两种版式：红字答案、正式考场 ----------
   都只用卷子里的原文，不要批注，也不用 AI。每种各 4 版，题目和手写批注卷是同一批 */
import { SERIF as SE, SANS as SA, KAI as KA, esc, fit, size } from "./engine.js";
import { canMeasure } from "./hand.js";
import { planPages } from "./pages.js";
import { isJudge, matHtml, noOpt, picsHtml, said, showMat } from "./paper.js";
const L = "ABCDE",
  CN = "一二三四五六七八九十",
  RED = "#D0191F",
  INK = "#1b1b1b";
/** ans：答案怎么写。below 题下写解析，mark 括号里写字母，side 右边一栏，end 每张图下半部分集中写，last 单独放在最后 */
const PL = {
  红字答案: [
    { n: "题下红字解析", ans: "below", pf: SE, fs: 20, lh: 30.5, x: 62, w: 956, top: 130, tc: RED, rule: RED },
    { n: "括号里写答案", ans: "mark", pf: SA, fs: 21, lh: 34.5, x: 70, w: 940, top: 138, tc: INK, hl: "#FFE36B" },
    { n: "左题右解析", ans: "side", pf: SE, fs: 19.5, lh: 30, x: 50, w: 980, qw: 566, top: 130, tc: INK, rule: INK },
    { n: "答案集中在下面", ans: "end", pf: KA, fs: 21, lh: 31.5, x: 64, w: 952, top: 130, tc: "#1F4E9A", rule: "#1F4E9A" },
  ],
  正式考场: [
    { n: "密封线试卷", ans: "last", pf: SE, fs: 21, lh: 34, x: 176, w: 838, top: 108, head: "seal" },
    { n: "双栏试卷", ans: "last", pf: SE, fs: 18.5, lh: 29, x: 54, w: 972, cols: 2, gap: 44, top: 108, head: "two" },
    { n: "右侧涂卡", ans: "last", pf: SA, fs: 20, lh: 33, x: 56, w: 968, qw: 800, top: 108, head: "card" },
    { n: "姓名考号栏", ans: "last", pf: SE, fs: 21, lh: 34, x: 66, w: 948, top: 108, head: "name" },
  ],
};
/** 编号接在手写批注后面，中间留空：红字答案从 20 开始，正式考场从 30 开始。存进数据库的就是这个编号，以后加新版只能往后加 */
const FROM = { 红字答案: 20, 正式考场: 30 };
export const PLAIN = Object.fromEntries(Object.entries(PL).flatMap(([k, l]) => l.map((v, i) => [FROM[k] + i, { ...v, look: k }])));
const BOT = 1382;
const wide = (t) => [...t].reduce((a, c) => a + (c.charCodeAt(0) < 256 ? 0.55 : 1), 0);
const optCols = (q, w, fs) => {
  const m = Math.max(...q.o.map((t) => (wide(t) + 2.4) * fs));
  return m < w / 4 - 10 ? 4 : m < w / 2 - 10 ? 2 : 1;
};
const blank = /（[\s　]*）/;
const stem = (q, src, no, v) => {
  /* 判断题、选项在图里的题没有选项可以标，题干里又没有括号的，答案接在题干最后 */
  const loose = v.ans === "mark" && noOpt(q.o) && !q.q.some((t) => blank.test(t));
  return q.q
    .map((t, i) => {
      let h = esc(t);
      if (v.ans === "mark")
        h = h.replace(blank, (m) => `（<b data-z="${m.slice(1, -1)}" contenteditable="false" style="color:${RED};font-size:1.12em;padding:0 .3em">${said(q)}</b>）`);
      if (loose && i === q.q.length - 1) h += `<b contenteditable="false" style="color:${RED};font-size:1.12em;padding:0 .3em">${said(q)}</b>`;
      return `<div data-l="${i || "q"}">${i ? "" : `${no}.`}<span data-p="1" data-f="h|${src}|q|${i}">${h}</span></div>`;
    })
    .join("");
};
const opts = (q, src, v, w) =>
  noOpt(q.o) ? "" : `<div style="display:grid;grid-template-columns:repeat(${optCols(q, w, v.fs)},1fr)">${q.o
    .map((t, i) => {
      const hit = v.ans === "mark" && q.a.includes(L[i]);
      return `<div data-l="${L[i]}"><span${hit ? ` style="color:${RED};font-weight:700;background:linear-gradient(transparent 55%,${v.hl} 55%,${v.hl} 92%,transparent 92%)"` : ""}>${L[i]}.<span data-p="1" data-f="h|${src}|o|${i}">${esc(t)}</span></span></div>`;
    })
    .join("")}</div>`;
/** 卷子自己的解析，原文照放；分行写的接成一段 */
export const flat = (q) => (q.e || "").split("\n").join("");
const why = (q, src) => `<span data-p="1" data-f="h|${src}|e|0">${esc(flat(q))}</span>`;
const answer = (q, src, no) => `<div style="color:${RED}"><b>${no ? no + "." : ""}【答案】${said(q)}</b>${q.e ? `　<b>【解析】</b>${why(q, src)}` : ""}</div>`;
const bubbles = (n, judge) =>
  Array.from(
    { length: n },
    (_, i) =>
      `<span style="display:inline-block;width:30px;height:20px;border:1.6px solid #555;border-radius:10px;font:600 13px/17px ${SA};text-align:center;margin-left:7px;color:#444">${judge ? "√×"[i] : L[i]}</span>`,
  ).join("");
const block = (q, src, no, v) => {
  const w = v.cols ? (v.w - v.gap) / 2 : v.qw || v.w,
    body = stem(q, src, no, v) + picsHtml(q, w) + opts(q, src, v, w);
  if (v.ans === "side")
    return `<div class="q" data-b="${src}" style="display:grid;grid-template-columns:${v.qw}px 1fr;gap:30px"><div>${body}</div><div style="font-size:18px;line-height:27px">${answer(q, src)}</div></div>`;
  if (v.head === "card")
    return `<div class="q" data-b="${src}" style="display:grid;grid-template-columns:${v.qw}px 1fr;gap:20px"><div>${body}</div><div style="white-space:nowrap;text-align:right;line-height:${v.lh}px">${bubbles(q.o.length, isJudge(q.o))}</div></div>`;
  return `<div class="q" data-b="${src}">${body}${v.ans === "below" ? answer(q, src) : ""}</div>`;
};
const secHead = (name, secs, v) =>
  `<div class="sec" style="font:700 ${v.cols ? 20 : 23}px/${v.cols ? 34 : 42}px ${v.pf === KA ? KA : SA};color:${v.ans === "last" ? INK : v.tc}">${CN[Math.max(0, secs.indexOf(name))] || ""}、${esc(name)}</div>`;
const box = (v, w, html) => `<div style="width:${w}px;font-family:${v.pf};font-size:${v.fs}px;line-height:${v.lh}px">${html}</div>`;
/** 第一张图上面的卷头，返回占到哪一行 */
const heads = {
  seal: (one) => [
    `<div style="position:absolute;left:176px;top:150px;width:838px"><table style="width:100%;border-collapse:collapse;font:19px/36px ${SE};text-align:center">${[
      ["题　号", "第一部分", "第二部分", "总　分", "核分人"],
      ["得　分", "", "", "", ""],
    ]
      .map((r) => `<tr>${r.map((c) => `<td style="border:1.5px solid #222;width:20%;height:37px;padding:0">${c}</td>`).join("")}</tr>`)
      .join(
        "",
      )}</table><div style="font:18px/30px ${SE};margin-top:12px"><b>注意事项：</b>1. ${one ? "本卷均为单项选择题，每题只有一个正确答案。" : "答题前先看清每个部分的题型和作答要求。"}2. 请将答案填涂在答题卡上，写在试卷上无效。</div></div>`,
    312,
  ],
  two: (one) => [
    `<div style="position:absolute;left:54px;top:112px;width:972px;font:18px/32px ${SE};text-align:center;border-bottom:1.6px solid #222;padding-bottom:12px">（${one ? "单项选择题。每题只有一个正确答案，多选、错选、不选均不得分" : "请先看清题型再作答，错选、不选均不得分"}）</div>`,
    176,
  ],
  card: () => [
    `<div style="position:absolute;left:56px;top:120px;width:968px;display:grid;grid-template-columns:1fr auto;border:1.6px solid #333;padding:9px 18px;font:18px/30px ${SA}"><span>请在每题右侧把所选字母涂黑，修改时用橡皮擦干净。</span><span>正确填涂 <span style="display:inline-block;width:30px;height:18px;border-radius:9px;background:#222;vertical-align:-3px"></span></span></div>`,
    196,
  ],
  name: () => [
    `<div style="position:absolute;left:66px;top:122px;width:948px;font:20px/40px ${SE};display:flex;justify-content:space-between;border-top:3px double #222;border-bottom:1.5px solid #222;padding:4px 6px">${[
      ["姓名", 150],
      ["准考证号", 250],
      ["报考岗位", 180],
    ]
      .map(([k, w]) => `<span>${k}：<span style="display:inline-block;width:${w}px;border-bottom:1.4px solid #222;height:28px"></span></span>`)
      .join("")}</div>`,
    198,
  ],
};
const seal = () => {
  const one = (t, y) =>
    `<div style="position:absolute;left:-87px;top:${y}px;width:300px;height:34px;transform:rotate(-90deg);font:20px/34px ${SE};display:flex;gap:8px;white-space:nowrap">${t}<span style="flex:1;height:26px;border-bottom:1.5px solid #333"></span></div>`;
  return (
    one("报考岗位", 1120) +
    one("准考证号", 710) +
    one("姓　　名", 300) +
    `<div style="position:absolute;left:122px;top:40px;height:1360px;border-left:2px dashed #444"></div>` +
    ["密", "封", "线"]
      .map((c, i) => `<div style="position:absolute;left:107px;top:${340 + i * 350}px;width:32px;background:#fff;font:22px/44px ${SE};text-align:center">${c}</div>`)
      .join("")
  );
};
/** 排出每一张图。正式考场的 pages 比 used 多一两张，多出来的是答案页 */
export function layoutPlain(d) {
  if (!canMeasure()) return { pages: [], warn: [], iss: [], used: [], hidden: true };
  const v = PLAIN[d.style],
    pages = [],
    warn = [],
    cw = v.cols ? (v.w - v.gap) / 2 : v.w,
    all = [...new Set([...(d.fix || []).flat(), ...d.order])].filter((s) => d.qs[s]),
    exam = v.ans === "last",
    title = d.title || " ",
    /* 全是单选才能写“均为单项选择题” */ one = all.every((s) => d.qs[s].a.length === 1 && d.qs[s].o.length > 2);
  const hOf = (html, w = cw) => size(box(v, w, html)).h;
  const qh = Object.fromEntries(all.map((s) => [s, hOf(block(d.qs[s], s, d.qs[s].no, v))])),
    /* 带材料的题：材料的高度单算，一张图里同一组题只印一次 */ MG = 10,
    /* 左题右解析：材料只占左边题目那一栏，不压中间的竖线 */ mat = (q) => matHtml(q, esc, MG, v.ans === "side" ? v.qw : 0, false, cw, { fs: v.fs }),
    mh = Object.fromEntries(all.filter((s) => d.qs[s].m?.length).map((s) => [s, hOf(mat(d.qs[s]))])),
    sh = d.bare ? 0 : v.cols ? 34 : 42,
    GAP = v.cols ? 9 : 11;
  /** 密封线只印在题目页，答案页不印 */
  const sl = (ans) => v.head === "seal" && !ans;
  const T = (first, ans) => {
    const tf = fit(title, `font-weight:700;font-family:${v.pf === KA ? KA : SA}`, sl(ans) ? 820 : 940, first ? 32 : 26, 18);
    return `<div style="position:absolute;left:${sl(ans) ? 176 : 0}px;width:${sl(ans) ? 838 : 1080}px;top:${first ? 58 : 56}px;text-align:center;font:700 ${tf}px/46px ${v.pf === KA ? KA : SA};color:${v.tc || INK};white-space:nowrap"><span data-f="h|title">${esc(title)}</span></div>${v.rule ? `<div style="position:absolute;left:${v.x}px;width:${v.w}px;top:114px;border-top:2px solid ${v.rule}"></div>` : ""}`;
  };
  const wrap = (first, ans, body, foot) =>
    `<div style="position:relative;width:1080px;height:1440px;overflow:hidden;background:#fff;color:${INK};font-family:${v.pf}">${sl(ans) ? seal() : ""}${T(first, ans)}${body}<div style="position:absolute;left:${sl(ans) ? 176 : 0}px;width:${sl(ans) ? 838 : 1080}px;top:1394px;text-align:center;font:17px/26px ${v.pf}">${foot}</div></div>`;
  /* 这一栏第 i 道前面印不印材料。双栏时右边一栏接着左边那组题的，材料在左边印过了，不再印（before 是左边最后一道） */
  const matAt = (on, i, before) => showMat(d.qs, on, i) && !(!i && before != null && d.qs[before].mg === d.qs[on[0]].mg);
  const stack = (on, before) => {
    let h = 0,
      sc = null;
    for (const [i, s] of on.entries()) {
      if (d.qs[s].sec !== sc) {
        h += sh;
        sc = d.qs[s].sec;
      }
      h += qh[s] + GAP + (matAt(on, i, before) ? mh[s] : 0);
    }
    return h - (on.length ? GAP : 0);
  };
  const seen = {},
    ends = (on) => (v.ans === "end" && on.length ? (seen[on] ??= 62 + hOf(on.map((s) => answer(d.qs[s], s, d.qs[s].no)).join(""), v.w - 44)) : 0);
  const split = (on, room) => {
    if (!v.cols) return stack(on) + ends(on) <= room ? [on] : null;
    for (let k = on.length; k >= 0; k--)
      if (stack(on.slice(0, k)) <= room && stack(on.slice(k), on[k - 1]) <= room) {
        // 两栏尽量一样高
        let b = k;
        for (let j = k; j >= 0 && stack(on.slice(j), on[j - 1]) <= room; j--)
          if (Math.abs(stack(on.slice(0, j)) - stack(on.slice(j), on[j - 1])) < Math.abs(stack(on.slice(0, b)) - stack(on.slice(b), on[b - 1]))) b = j;
        return [on.slice(0, b), on.slice(b)];
      }
    return null;
  };
  const topOf = (p) => (!p && v.head ? heads[v.head](one)[1] : v.top + (v.head ? 12 : 0)),
    { plan: used, lost } = planPages(d, (l, p) => !!split(l, BOT - topOf(p))),
    got = used.flat(),
    no = (s) => (d.num === "seq" ? got.indexOf(s) + 1 : d.qs[s].no),
    // 正式考场是一份完整的卷子，模块从“一”开始编
    secs = exam ? d.secs.filter((k) => got.some((s) => d.qs[s].sec === k)) : d.secs;
  lost.forEach((s) => warn.push(`第 ${d.qs[s].no} 题这一版放不下，先拿掉了`));
  let last = null;
  for (const [p, on] of used.entries()) {
    const hd = !p && v.head ? heads[v.head](one)[0] : "",
      y0 = topOf(p),
      room = BOT - y0;
    let cols = split(on, room);
    if (!cols) {
      cols = v.cols ? [on, []] : [on];
      warn.push(`第 ${p + 1} 张排不下，换一道短点的题`);
    }
    let sc = exam ? last : null;
    const body = cols
      .map((c, k) => {
        const n = c.filter((s, i) => i).length,
          before = k ? cols[k - 1].at(-1) : undefined,
          free = room - stack(c, before) - (k ? 0 : ends(on)),
          gap = GAP + (n ? Math.min(26, Math.max(0, free) / n) : 0);
        const html = c
          .map((s, i) => {
            const q = d.qs[s],
              h = q.sec !== sc && !d.bare ? secHead(q.sec, secs, v) : "";
            sc = q.sec;
            return `<div style="margin-top:${i ? gap : 0}px">${h}${matAt(c, i, before) ? mat(q) : ""}${block(q, s, no(s), v)}</div>`;
          })
          .join("");
        return `<div data-s="bd" style="position:absolute;left:${v.x + k * (cw + (v.gap || 0))}px;top:${y0}px">${box(v, cw, html)}</div>`;
      })
      .join("");
    last = sc;
    const line = v.cols
      ? `<div style="position:absolute;left:540px;top:${y0 + 4}px;height:${BOT - y0 - 8}px;border-left:1.4px solid #777"></div>`
      : v.ans === "side"
        ? `<div style="position:absolute;left:${v.x + v.qw + 14}px;top:${y0}px;height:${BOT - y0}px;border-left:1.6px solid #bbb"></div>`
        : "";
    const eh = ends(on),
      end = eh
        ? `<div style="position:absolute;left:${v.x}px;width:${v.w}px;bottom:${1440 - BOT}px;box-sizing:border-box;border:1.8px solid ${RED};border-radius:6px;padding:26px 20px 12px"><span style="position:absolute;left:22px;top:-19px;background:#fff;padding:0 12px;font:700 22px/38px ${KA};color:${RED}">本页答案与解析</span>${box(v, v.w - 44, on.map((s) => answer(d.qs[s], s, no(s))).join(""))}</div>`
        : "";
    pages.push([!p, 0, hd + line + body + end]);
  }
  // 正式考场：题目上不标答案，答案和解析放在最后
  if (exam) {
    const l = used.flat();
    const aw = 960;
    let long = false;
    /** 用这个字号要几张，每张的内容 */
    const lay = (fs) => {
      const out = [];
      let at = 0,
        first = true;
      long = false;
      while (at < l.length) {
        const top = first ? 112 : 120;
        const tb = first
          ? `<table style="width:${aw}px;border-collapse:collapse;font:600 19px/34px ${SA};text-align:center;margin:6px 0 16px">${Array.from(
              { length: Math.ceil(l.length / 10) },
              (_, r) => {
                const c = l.slice(r * 10, r * 10 + 10);
                const row = (f, s) =>
                  `<tr>${Array.from({ length: 10 }, (_, i) => `<td style="border:1.4px solid #333;width:10%;padding:0;${s}">${c[i] ? f(c[i]) : ""}</td>`).join("")}</tr>`;
                return row(no, "background:#F1F1EF") + row((s) => d.qs[s].a, "");
              },
            ).join("")}</table>`
          : "";
        const w = { ...v, fs, lh: fs * 1.52 },
          item = (s) => `<div style="margin-bottom:8px"><b>${no(s)}.【答案】${d.qs[s].a}</b>　${why(d.qs[s], s)}</div>`;
        let html = (first ? `<div style="font:700 23px/42px ${SA};text-align:center">参考答案与解析</div>` : "") + tb,
          n = 0;
        while (at < l.length && (size(box(w, aw, html + item(l[at]))).h <= BOT - top || !n)) {
          html += item(l[at++]);
          n++;
        }
        long ||= n === 1 && size(box(w, aw, html)).h > BOT + 8 - top;
        out.push([false, 1, `<div data-s="bd" style="position:absolute;left:60px;top:${top}px">${box(w, aw, html)}</div>`]);
        first = false;
      }
      return out;
    };
    // 张数不变的前提下，字尽量大，免得最后一张空一大半
    let best = lay(17.5);
    for (let fs = 18; fs <= 21; fs += 0.5) {
      const t = lay(fs);
      if (t.length > best.length) break;
      best = t;
    }
    if (long) warn.push("有一道题的解析太长，答案页放不下，点进去删短一点");
    pages.push(...best);
  }
  return { pages: pages.map(([f, a, b], i) => wrap(f, a, b, exam ? `第 ${i + 1} 页　共 ${pages.length} 页` : i + 1)), used, warn, iss: [] };
}
