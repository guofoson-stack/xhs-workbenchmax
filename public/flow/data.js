/* 把真实的资料和卷子排成画面。知识点用工作台原来的排版引擎（__flow.draw），卷子用 yati/ 里的，
   排好以后拆成一样样能改的元素（scene.js）。排好的画面记在 Dt.pic 里，不存到主机，随时能重新排 */
/* 省和市，用来认考试是哪里的 */
const PROV = { 广东: "广州 深圳 揭阳 汕头 潮州 汕尾 佛山 东莞 中山 珠海 惠州 江门 湛江 茂名 肇庆 清远 韶关 梅州 河源 阳江 云浮", 湖北: "武汉 宜昌 襄阳 荆州 黄冈 孝感 十堰", 湖南: "长沙 株洲 湘潭 衡阳 岳阳 常德 郴州", 江西: "南昌 赣州 九江 上饶 宜春 吉安", 福建: "福州 厦门 泉州 漳州 莆田 龙岩", 浙江: "杭州 宁波 温州 嘉兴 绍兴 金华", 江苏: "南京 苏州 无锡 常州 徐州 南通", 山东: "济南 青岛 烟台 潍坊 临沂", 河南: "郑州 洛阳 开封 南阳", 河北: "石家庄 唐山 保定 邯郸", 四川: "成都 绵阳 宜宾 泸州", 广西: "南宁 柳州 桂林", 安徽: "合肥 芜湖 阜阳", 云南: "昆明 大理", 贵州: "贵阳 遵义", 陕西: "西安 咸阳", 山西: "太原 大同", 辽宁: "沈阳 大连", 吉林: "长春", 黑龙江: "哈尔滨", 海南: "海口 三亚", 甘肃: "兰州", 北京: "北京", 上海: "上海", 天津: "天津", 重庆: "重庆" };
const areaOf = (s) => { if (/国家|全国|国考|中央/.test(s)) return "全国"; for (const [p, c] of Object.entries(PROV)) for (const x of c.split(" ")) if (s.includes(x)) return x; return Object.keys(PROV).find((p) => s.includes(p)) || ""; };
const provOf = (a) => Object.keys(PROV).find((p) => p === a || PROV[p].split(" ").includes(a)) || "";

const Dt = (() => {
  const B = window.frameElement?.__flow, BASE = new Map(), ERR = new Map(), busy = new Set();
  let done = () => {}, rootP = null, line = Promise.resolve();
  const sleep = (n) => new Promise((r) => setTimeout(r, n)), nap = (p, n) => Promise.race([p, sleep(n)]);
  const hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };

  /* ---------- 编号：知识点 F~资料~从第几段；卷子 Y~卷子~从哪道题起，答案页是 Y~卷子~A0 ---------- */
  const isY = (k) => k[0] === "Y", parts = (k) => k.split("~");
  /* 文字稿的图：D~资料~第几张。内容和排法都在 man.js 里，这里只问它要 */
  const isD = (k) => k[0] === "D"; let MAN = null;
  const rowOf = (k) => { const [m, s] = parts(k); if (m === "D") return MAN?.row(s); return B.kit().rows.find((r) => r.src === s && r.mode === m); };
  const segOf = (k) => rowOf(k)?.segs?.find((s) => s.a === +parts(k)[2]);
  const paperOf = (k) => B.kit().papers.find((p) => p.id === parts(k)[1]);
  /* 资料只有两种：通用的 c:名字；这个考试自己的、或者从别的考试拿过来的 o:名字。卷子是 yt、zt，都算考试自己的 */
  const lent = (id, x) => B.kit().lends.some((l) => l.exam_id === x.id && l.ref === id);
  /* 类目通用的资料：一个类目都没勾的所有考试都带；勾了类目的，只有那几个类目下的考试带。别的类目的考试想用，可以“借用” */
  const inCat = (r, x) => !r.cats?.length || (!!x.cat && r.cats.includes(x.cat));
  const srcType = (r, x) => (!r.exam_id ? (inCat(r, x) ? "c:" + r.label : lent(r.src || r.id, x) ? "o:" + r.label : "") : r.exam_id === x.id || lent(r.src || r.id, x) ? "o:" + r.label : "");
  const mineP = (p, x) => (p.exam_id ? p.exam_id === x.id : p.exam === x.n) || lent(p.id, x);
  const catOf = (k, x) => { if (isY(k)) { const p = paperOf(k); return p && mineP(p, x) ? p.kind : ""; } const r = rowOf(k); return r ? srcType(r, x) : ""; };
  /** 图顶上那排页签：自己起的名字顶掉最像的那一个 */
  const TABS = ["公基", "行测", "时政", "真题"], tabsOf = (lb) => { let at = TABS.indexOf(lb); if (at >= 0) return [TABS, at]; at = lb.includes("时政") ? 2 : /行测|职测/.test(lb) ? 1 : 0; return [TABS.map((t, i) => (i === at ? lb.slice(0, 8) : t)), at]; };

  /** 看不见的台子：样式关在里面，不影响页面 */
  const stage = () => (rootP ||= (async () => {
    const css = await fetch("/draw/draw.css").then((r) => { if (!r.ok) throw Error("样式没有载入，刷新一下"); return r.text(); }), h = document.createElement("div");
    h.setAttribute("aria-hidden", "true"); h.style.cssText = "position:fixed;left:-9000px;top:0;width:1242px;height:1656px;pointer-events:none"; document.body.append(h);
    /* 卷子（.yp）不要“最后一行别太短”的折行法：卷子的手写批注是照普通折行量的位置，这里折得不一样，圈和括号里的答案就对不上字了 */
    const r = h.attachShadow({ mode: "open" }), s = document.createElement("style"); s.textContent = css + ".yp,.yp *{text-wrap:wrap}"; const b = document.createElement("div"); r.append(s, b); return b;
  })().catch((e) => { rootP = null; throw e; }));
  /* 字体到齐了才排：没到齐就排，量出来的行和下载的那一版对不上。只看自己带的字体（WB 开头）。等一分钟还不齐、或者有下不下来的，这张报错，页面顶上给重新下载的按钮 */
  const FONT = "字体没下载全，先不排。检查网络后点页面顶上的“重新下载字体”"; let fontTell = () => {};
  const faces = () => { const o = { on: 0, wait: 0, bad: 0, idle: 0 }; for (const f of document.fonts) if (/^["']?WB /.test(f.family)) o[f.status === "loading" ? "wait" : f.status === "error" ? "bad" : f.status === "loaded" ? "on" : "idle"]++; return o; };
  const refont = () => { for (const l of document.querySelectorAll('link[href*="fonts.css"]')) { const n = l.cloneNode(); n.href = l.href.replace(/[?#].*$/, "") + "?r=" + Date.now(); l.replaceWith(n); } for (const [id, m] of ERR) if (m === FONT) ERR.delete(id); };
  const ready = async (b) => {
    await sleep(0); await nap(document.fonts.ready, 6000);
    for (let i = 0; faces().wait && i < 108; i++) { fontTell(faces()); await sleep(500); }
    const f = faces(); if (f.wait || f.bad) { fontTell({ ...f, stop: 1 }); throw Error(FONT); } fontTell(null);
    await nap(Promise.all([...b.querySelectorAll("img")].map((m) => m.decode().catch(() => {}))), 6000); };

  /* ---------- 知识点 ---------- */
  /** 这一篇里同一份资料、同一种图，排在它前面的那几张（按原文顺序）。它从哪起，要看前面的排到了哪 */
  const before = (k, l) => { const [m, s, a] = parts(k); return [...new Set(l.filter((o) => o[0] === m && parts(o)[1] === s && +parts(o)[2] < +a))].sort((p, q) => +parts(p)[2] - +parts(q)[2]); };
  /** 时政的速记和题目是同一批内容：这一篇里同一份资料另一种图的起点。排到那里要停，也不接着它排 */
  const others = (k, l) => { const [m, s] = parts(k); return m === "F" ? [] : l.filter((o) => !isY(o) && o[0] !== "F" && o[0] !== m && parts(o)[1] === s).map((o) => +parts(o)[2]); };
  /* 顶上的图：先用这个考试自己的（标志、实景照片），没有就用它那个城市的地标照片 */ const photoOf = (x, i) => { const all = B.kit().photos, mine = all.filter((p) => p.exam_id === x.id), l = mine.length ? mine : all.filter((p) => !p.exam_id && p.city && p.city === x.a); return l.length ? l[Math.max(0, i) % l.length] : null; };
  /* 平板样式的顶部：只有平1、平2、平5、平6 能换 */ const topOf = (n) => (/^H[1256]$/.test(n.sty) ? n.top || "" : "");
  /* 知识点的排版：这一篇里给这份资料单独定过的，没定过用主机按内容挑的那种（rows 里的 lay），都没有就是紧凑。横线纸、方格纸要对齐格线，别的排版容易空一截，自动挑时只用紧凑 */ const autoLay = (r, sty) => (/^H[15]$/.test(sty) ? "" : r.lay || ""), layOf = (k, n) => { if (isD(k)) return "N" + (n.man?.den || ""); const r = rowOf(k), own = r && (n.lays?.[r.src] || n.lay0); return (r?.mode === "F" ? own || autoLay(r, n.sty) : own === "E" ? "E" : "") || ""; };
  /* 这张图用的排版，加上整篇一起改的：标题后面跟的字（ts，不写就是“重点”）、重点字的颜色（k） */ /* 还有题目的序号（no：keep 是沿用原序号）、这份资料用哪一种内容（kind：q 选择题、k 考点、a 原文） */ const fmOf = (k, n) => { const t = n.tune || {}, r = rowOf(k), kind = (r && n.kinds?.[r.src]) || n.kind0 || ""; return { lay: layOf(k, n), ...(t.ts != null && { ts: t.ts }), ...(t.k && { k: t.k }), ...(n.num === "keep" && { no: "keep" }), ...(kind && { kind }) }; };
  const kKey = (k, l, sty, x, top = "", fm = {}) => { const lay = fm.lay; const r = rowOf(k), p = sty[0] === "T" ? photoOf(x, l.indexOf(k)) : null; return JSON.stringify([k, r?.rev, before(k, l).map((o) => parts(o)[2]), others(k, l).sort(), sty, x.ex, x.a, p && [p.path, p.y, p.kind], ...(top ? [top] : []), ...(lay && lay !== "B" ? ["L" + lay] : []), ...(fm.ts != null ? ["t" + fm.ts] : []), ...(fm.k ? ["c" + fm.k] : []), ...(fm.no ? ["n" + fm.no] : []), ...(fm.kind ? ["K" + fm.kind] : [])]); };
  /** 排一张：从 pos 起排满为止。i 是这一篇里的第几张，考试特色的照片轮着用 */
  const layK = async (row, pos, i, sty, x, top = "", stop, fm = {}) => {
    const lay = fm.lay;
    const title = titleOf(row, x, fm), ctx = ctxOf(row, x, i, sty);
    const d = await B.draw(row, { ...pos, stop, sty, top, ...(lay && (row.mode === "F" || lay === "E") && { lay }), ...(fm.no && { num: fm.no }), ...(fm.kind && row.mode === "F" && { kind: fm.kind }), ...(fm.k && { tune: { k: fm.k } }), mode: row.mode, title, ctx });
    const s = await sceneOf(d, lay); s.next = d.next; s.from = d.from; if (d.kind) { s.kind = d.kind; s.has = d.has; } return s;
  };
  /** 图上的标题：资料名去掉和考试名重复的字，加上整篇统一的后缀 */
  const titleOf = (row, x, fm = {}) => {
    /* 标题前面已经印了考试名，资料名里再带一遍就去掉 */ const cut = [x.n, x.ex].reduce((t, p) => (p && t.startsWith(p) && t.length - p.length >= 2 ? t.slice(p.length) : t), row.short);
    /* 去掉以后读不通的（“五粮液酒的酿酒工艺”去掉“五粮液”剩“酒的酿酒工艺”）就不去 */ const tt = /^.{0,2}[的之]|^[和与及、，·—-]/.test(cut) ? row.short : cut;
    /* 资料名后面跟的“重点”两个字，整篇可以一起换成别的，或者不要 */ const title = fm.ts != null && /重点$/.test(tt) && tt.length - 2 + fm.ts.length >= 2 ? tt.slice(0, -2) + fm.ts : tt;
    return title;
  };
  const ctxOf = (row, x, i, sty) => {
    const p = sty[0] === "T" ? photoOf(x, i) : null, [tabs, at] = tabsOf(row.label), day = new Date().toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "short" });
    return { ex: x.ex, city: x.a && x.a !== "全国" ? x.a : "这个城市", tabs, at, day, ...(p ? { photo: { src: B.url(p.path), y: p.y, logo: p.kind === "logo" } } : {}) };
  };
  /** 排好的网页拆成一样样能改的元素 */
  const sceneOf = async (d, lay) => {
    const b = await stage(); b.innerHTML = d.html; const e = b.firstElementChild; e.querySelectorAll("svg.ink").forEach((s) => s.remove());
    const lim = () => e.querySelector(".bd").getBoundingClientRect().bottom; await ready(b);
    for (const [q, w, c] of d.ink) e.querySelectorAll(q.split(",").map((s) => ".bd " + s).join(",")).forEach((n) => { if ([...n.getClientRects()].some((r) => r.width > 8 && r.bottom < lim() + 4)) n.dataset.ink = JSON.stringify({ k: w, c }); });
    /* 体检要看的：底下空了百分之几，这张管的那一截有多少字没放上图，有没有拆开一道题，是不是这份资料的最后一张 */
    const bdh = e.querySelector(".bd").getBoundingClientRect().height, chk = { gap: bdh ? Math.round((d.left / bdh) * 100) : 0, ...d.lost, ...(d.torn ? { torn: 1 } : {}), ...(d.half ? { half: 1 } : {}), ...(d.next ? {} : { end: 1 }) };
    /* 画面是按 1080 宽记的，排版的纸是 1242 宽 */ const bd = e.querySelector(".bd").getBoundingClientRect(), pg = e.getBoundingClientRect(), kx = 1080 / pg.width, box = { x: (bd.left - pg.left) * kx, y: (bd.top - pg.top) * kx, w: bd.width * kx, h: bd.height * kx };
    const s = absorb(Sc.flat(e, { group: ".top,.tool,.gn,.pill,.nb", gn: () => "b", src: (v) => v })); b.innerHTML = "";
    if (lay === "E") oneBox(s, box);
    s.used = d.used; s.chk = chk; return s;
  };
  /** 文字稿的一张。排在前面的几张不用先排：从哪里接，man.js 已经算好了 */
  const makeD = async (k, n) => { const d = await MAN.page(k, n); if (!d) throw Error("这张图的文字已经变了，稍等重新排版"); return sceneOf({ ...d, lost: { all: 0, gone: 0, first: "" } }, "N"); };
  const DONE = "这份资料前面几张已经把内容排完了，这张可以删掉，或者换一段内容";
  /** 一张知识点或时政。同一份资料前面还有图的，接着它停的地方排：中间不丢字，也不重 */
  const makeK = async (k, l, sty, x, top = "", fm = {}) => {
    const row = rowOf(k); if (!row) throw Error("这份资料被删掉了，换一段内容");
    const a = +parts(k)[2], i = l.indexOf(k), oth = others(k, l), lay = (pos) => layK(row, pos, i, sty, x, top, Math.min(Infinity, ...oth.filter((o) => o > pos.a)), fm);
    const pre = before(k, l).pop(); if (!pre) return lay({ a });
    const id = "k" + kKey(pre, l, sty, x, top, fm); let s = BASE.get(id); if (!s) { if (ERR.has(id)) throw Error(ERR.get(id)); s = await makeK(pre, l, sty, x, top, fm); BASE.set(id, s); }
    const e = s.next; if (!e) throw Error(DONE);
    /* 前面那张停的地方，到这张原定的起点之间没有别的段了，就接着排；隔着没选的段，就从自己的起点排 */
    const gap = row.segs.some((g) => (e.ch ? g.a > e.a : g.a >= e.a) && g.a < a) || oth.some((o) => o >= e.a && o < a);
    return lay(gap ? { a } : { ...e, cont: true });
  };
  /** 体检用：从任意位置起排一张，不管这一篇里有什么 */
  const flow = (row, pos, sty, x, top = "", lay = autoLay(row, sty), more = {}) => { const p = line.then(() => layK(row, pos, 0, sty, x, top, undefined, { lay, ...more })); line = p.catch(() => {}); return p; };

  /* ---------- 卷子 ---------- */
  const PAP = new Map(); let mods = null;
  const load = (id) => { const o = PAP.get(id); if (o) return o; const p = B.api("/api/wb/papers/" + id).then((j) => j.paper); PAP.set(id, p); p.catch(() => PAP.delete(id)); return p; };
  const yati = () => (mods ||= Promise.all(["engine", "hand", "plain"].map((f) => import(`/flow/yati/${f}.js`))).catch((e) => { mods = null; throw e; }));
  const NUM = (pap) => ({ a: 0, b: 20, c: 30 })[pap[0]] + +pap[1] - 1;
  /** 这一版里同一份卷子的几张一起排，题号才能从 1 连着往下 */
  const group = (k, l) => l.filter((q) => isY(q) && parts(q)[1] === parts(k)[1]), starts = (g) => g.map((q) => parts(q)[2]).filter((s) => s[0] !== "A").map(Number);
  const NREV = {}; const yKey = (k, l, pap, x) => JSON.stringify([parts(k)[1], starts(group(k, l)), pap, x.ex, pap[0] === "a" ? NREV[parts(k)[1]] || 0 : 0]);
  /** 考场版几张题要配几张答案。没排过先按 3 张题配 1 张 */
  const ANS = {}, ansN = (id, st, pap) => ANS[JSON.stringify([id, st, pap])] ?? Math.ceil(st.length / 3);
  const makeY = async (k, l, pap, x) => {
    const id = parts(k)[1], [E, H, L] = await yati(), P = await load(id), qs = Object.fromEntries(P.qs.filter((q) => !q.skip && (q.o.length >= 4 || q.o.length === 2) && q.a).map((q) => [q.src, q])), all = Object.keys(qs).map(Number).sort((a, b) => a - b);
    /* 只量起点附近的题，整份都量太慢 */ const st = starts(group(k, l)), near = new Set(st.flatMap((s) => { const i = all.indexOf(s); return all.slice(Math.max(0, i - 14), i + 26); })), order = all.filter((s) => near.has(s));
    const text = JSON.stringify([...near].map((s) => [qs[s], P.notes[s]])) + x.ex + "参考答案与解析本页题号第一二三部分总核分人得注意事项均为单项选择每只有个正确请将填涂在卡上写试卷无效答题前先看清部分型和作答要求错再右侧把所母黑修改时用橡皮擦干净姓名准考证报岗位密封线多错不页共【】①②③④押题练习历年真题卷";
    await E.fonts(text, [E.SERIF, E.SANS, E.KAI]); /* 手写批注只取这个版式用的那一款，八款全取要多下 20 MB */ if (pap[0] === "a") await E.fonts(text, [`'WB Hand ${H.VS[NUM(pap)].font}'`]);
    for (let i = 0; i < 40 && !H.canMeasure(); i++) await sleep(250);
    const d = { style: NUM(pap), font: "", ans: "", ink: null, title: `${x.ex}${P.kind === "zt" ? "历年真题" : "押题卷"}`, secs: [...new Set(P.qs.map((q) => q.sec))], mode: "auto", pages: st.length, num: "seq", bare: 1, order, starts: st, fix: [], nofill: [], marks: true, qs, notes: P.notes, ov: {} };
    const r = pap[0] === "a" ? H.layout(d) : L.layoutPlain(d); if (!r.pages.length) throw Error("这份卷子的题目不够排一张");
    const b = await stage(), out = [], n = r.used.length; let off = 0;
    for (const [i, h] of r.pages.entries()) { b.innerHTML = `<div class="yp" style="position:relative;width:1080px;height:1440px">${h}</div>`; await ready(b); const s = absorb(Sc.flat(b.firstElementChild, { brk: 1, group: "svg.none", src: (v) => v })); s.used = i < n ? r.used[i] : r.used.flat(); if (i < n) { s.off = off; off += s.used.length; } out.push(s); }
    b.innerHTML = ""; if (pap[0] === "c") ANS[JSON.stringify([id, st, pap])] = Math.max(1, r.pages.length - n);
    return { qs: out.slice(0, n), as: out.slice(n) };
  };

  /** 铺满整张的底，算背景；盖在照片上的遮罩记住是哪张照片的 */
  /* 宽松：上下挨着的一行行字并成一个文本框，整页的字就在一个框里改，不用一段一段对齐。表格、图、图注还是各自一块。
     每一段自己的粗细、颜色记成这一段的样子（rg），排版时每行从哪个字开始照旧记着（lb），画出来和并之前一行不差 */
  const RGK = [["c", "c"], ["b", "b"], ["u", "u"], ["ud", "ud"], ["dk", "k"], ["hl", "h"], ["hr", "hr"], ["gr", "gr"], ["tk", "tk"], ["i", "i"]];
  const joinText = (r, bx) => {
    const base = r.reduce((a, e) => (e.tx.length > a.tx.length ? e : a)), T = { ...Sc.clone(r[0]), x: bx.x, w: bx.w + 0.5, y: r[0].y, h: r.at(-1).y + r.at(-1).h - r[0].y, a: "left", c: base.c, b: base.b };
    for (const k of ["nw", "k", "ks", "lb", "rg", "i", "u", "ud", "dk", "hl", "hr", "gr", "tk", "ti"]) delete T[k];
    let tx = ""; const rg = [], at = [];
    for (const e of r) {
      const o = tx ? tx.length + 1 : 0, own = {}; if (tx) tx += "\n";
      for (const [a, z] of RGK) if (a === "c" || a === "b" ? e[a] !== T[a] : e[a] != null) own[z] = e[a];
      if (Object.keys(own).length) rg.push({ p: [o, o + e.tx.length], ...own });
      for (const g of e.rg || []) rg.push({ ...g, p: [g.p[0] + o, g.p[1] + o] });
      for (const v of e.lb?.at || []) at.push(v + o); tx += e.tx;
    }
    T.tx = tx; if (rg.length) T.rg = rg; T.lb = { at, sig: Sc.pinSig(T) }; return T;
  };
  const oneBox = (s, bx) => {
    const ok = (e) => e.t === "text" && !e.v && !e.bx && !e.pre && !e.ls && !e.ts && e.y >= bx.y - 6 && e.y + e.h <= bx.y + bx.h + 8 && e.x >= bx.x - 3 && e.x + e.w <= bx.x + bx.w + 6;
    const out = []; let run = null;
    for (const e of s.els) {
      const p = run?.at(-1);
      if (ok(e) && p && Math.abs(e.fs - p.fs) < 0.05 && e.f === p.f && Math.abs(e.lh - p.lh) < 0.01 && Math.abs(e.y - p.y - p.h) < 3) run.push(e);
      else if (ok(e)) out.push((run = [e])); else { run = null; out.push(e); }
    }
    s.els = out.map((r) => (Array.isArray(r) ? (r.length > 1 ? joinText(r, bx) : r[0]) : r));
  };
  const absorb = (s) => {
    while (s.els[0]?.t === "shape" && s.els[0].k === "rect" && s.els[0].w > 1070 && s.els[0].h > 1430 && !s.els[0].bd && !s.els[0].mask && s.els[0].op == null) { const e = s.els.shift(); if (e.c) { s.bg.c0 = e.c; s.bg.l = []; } if (e.raw) s.bg.l = [e.raw, ...(s.bg.l || [])]; }
    for (const e of s.els) if (e.src?.startsWith(location.origin)) e.src = e.src.slice(location.origin.length);
    s.els.forEach((e, i) => { if (e.mask) e.of = s.els.slice(0, i).reverse().find((q) => q.t === "img")?.id; }); return s;
  };

  /** 排好的画面。还没排好先给 null，排好了会自己重画；first 的先排 */
  const jobs = [];
  const pump = () => { line = line.then(async () => { const j = jobs.shift(); if (!j) return; try { BASE.set(j.id, await j.run()); if (BASE.size > 260) BASE.delete(BASE.keys().next().value); } catch (e) { ERR.set(j.id, e.message || "没有排出来"); } finally { busy.delete(j.id); done(j.id); } await sleep(0); }); };
  const want = (id, run, first) => { if (BASE.has(id) || ERR.has(id)) return; if (busy.has(id)) { if (first) { const i = jobs.findIndex((j) => j.id === id); if (i > 0) jobs.unshift(...jobs.splice(i, 1)); } return; } busy.add(id); jobs[first ? "unshift" : "push"]({ id, run }); pump(); };
  const idOf = (k, l, n, x) => (isD(k) ? "d" + (MAN?.id(k, n) || "?" + k) : isY(k) ? "y" + yKey(k, l, n.pap, x) : "k" + kKey(k, l, n.sty, x, topOf(n), fmOf(k, n)));
  const pick = (id, k, l) => { const v = BASE.get(id); if (!v || !isY(k)) return v || null; const g = group(k, l), s = parts(k)[2]; return (s[0] === "A" ? v.as[+s.slice(1)] : v.qs[starts(g).indexOf(+s)]) || null; };
  const pic = (k, l, n, x, need = 1) => { const id = idOf(k, l, n, x); if (isD(k) && !MAN?.id(k, n)) return null; if (need && !BASE.has(id)) want(id, isD(k) ? () => makeD(k, n) : isY(k) ? () => makeY(k, l, n.pap, x) : () => makeK(k, l, n.sty, x, topOf(n), fmOf(k, n)), need === 2); return pick(id, k, l); };
  const err = (k, l, n, x) => { const id = idOf(k, l, n, x); return ERR.get(id) || (BASE.has(id) && !pick(id, k, l) ? (parts(k)[2][0] === "A" ? "答案前面已经放完了，这张可以删掉" : "这里的题不够排一张了，换一段") : ""); };
  const retry = (k, l, n, x) => ERR.delete(idOf(k, l, n, x));

  /* ---------- 挑内容：先抽没人用过的，几版之间尽量不重 ---------- */
  const usedBy = (k) => { if (isY(k)) { const s = +parts(k)[2]; return paperOf(k)?.order.find((o) => o.src === s)?.who || ""; } const [m, s] = parts(k), g = segOf(k); if (!g) return ""; const u = B.kit().uses.find((q) => q.src === s && (q.mode === m || (q.mode !== "F" && m !== "F")) && Math.min(g.b, q.b) - Math.max(g.a, q.a) + 1 > (g.b - g.a + 1) / 3); return u ? (u.mine ? "你" : u.who) : ""; };
  /* off：这一篇里去掉勾的那几份，不从里面抽。only：只要其中几章的资料（资料编号 → 第几章），别的章不抽 */
  const inCh = (r, s, only) => !only?.[r.src] || r.mode !== "F" || only[r.src].includes(s.ch);
  const rows = (t, x, off, only) => B.kit().rows.filter((r) => !r.past && srcType(r, x) === t && !off?.[r.src]).map((r) => (only?.[r.src] && r.mode === "F" ? { ...r, segs: r.segs.filter((s) => inCh(r, s, only)) } : r));
  /** 这一段还在不在要的那几章里 */
  const wanted = (k, only) => { const r = rowOf(k), s = segOf(k); return !r || !s || inCh(r, s, only); };
  const papers = (t, x, off) => B.kit().papers.filter((p) => p.kind === t && mineP(p, x) && !off?.[p.id]);
  /** 能抽的段，没用过的在前，几份资料轮着来 */
  /* 指定了章节的资料不打乱：从这一章开头按原文顺序一段段往下，几张图接着讲完 */
  const pool = (t, x, seed, off, only) => rows(t, x, off, only).flatMap((r) => r.segs.map((s) => `${r.mode}~${r.src}~${s.a}`).map((k, j) => ({ k, u: usedBy(k) ? 1 : 0, h: only?.[r.src] ? j : hash(k + seed) })).sort((a, b) => a.u - b.u || a.h - b.h).map((o, i) => ({ ...o, i }))).sort((a, b) => a.u - b.u || a.i - b.i || a.h - b.h).map((o) => o.k);
  /** 两段挨着或者重着：时政的速记和题目是同一批内容 */
  const clash = (a, b) => { const [m, s] = parts(a), [n, r] = parts(b); if (s !== r || a === b) return a === b; if (m !== n && (m === "F" || n === "F")) return false; const p = segOf(a), q = segOf(b); return !!p && !!q && Math.min(p.b, q.b) >= Math.max(p.a, q.a); };
  const near = (a, b) => { const [m, s] = parts(a), [n, r] = parts(b); if (m !== n || s !== r) return false; const l = rowOf(a)?.segs || []; return Math.abs(l.findIndex((q) => q.a === +parts(a)[2]) - l.findIndex((q) => q.a === +parts(b)[2])) === 1; };
  /** 抽 c 段。have 这一版已经有的，out 别的版用了的 */
  const take = (t, x, c, seed, have, out, off, only) => {
    const P = pool(t, x, seed, off, only), got = []; const rules = [(k) => !usedBy(k) && !out.has(k) && ![...have, ...got].some((q) => clash(k, q) || (!only?.[parts(k)[1]] && near(k, q))), (k) => !usedBy(k) && !out.has(k) && ![...have, ...got].some((q) => clash(k, q)), (k) => !out.has(k) && ![...have, ...got].some((q) => clash(k, q)), (k) => ![...have, ...got].some((q) => clash(k, q)), (k) => ![...have, ...got].includes(k)];
    for (const ok of rules) for (const k of P) { if (got.length >= c) return inOrder(got); if (!got.includes(k) && ok(k)) got.push(k); } return inOrder(got);
  };
  /** 同一份资料抽到的几段，按原文的先后放：挨着的两段会接着排，后一段不能跑到前面去 */
  const inOrder = (l) => { const by = {}, id = (k) => parts(k).slice(0, 2).join(); for (const k of l) if (!isY(k)) (by[id(k)] ||= []).push(k); for (const g of Object.values(by)) g.sort((p, q) => +parts(p)[2] - +parts(q)[2]); return l.map((k) => (isY(k) ? k : by[id(k)].shift())); };
  const RUN = 9;
  /** 卷子抽起点：每张从不同的模块开始，尽量是没人用过的一段 */
  const takeY = (p, c, seed, have, out) => {
    const L = p.order, used = new Set(), mark = (s) => { const i = L.findIndex((q) => q.src === s); for (let j = Math.max(0, i - RUN + 1); j < i + RUN; j++) if (L[j]) used.add(L[j].src); }; have.forEach(mark);
    const secs = new Map(); have.forEach((s) => { const q = L.find((o) => o.src === s); if (q) secs.set(q.sec, (secs.get(q.sec) || 0) + 1); });
    const got = [], cost = (i) => { const run = L.slice(i, i + RUN - 1); return run.filter((q) => q.who).length * 10 + (run.length < 5 ? 40 : 0) + run.filter((q) => q.sec !== L[i].sec).length * 2; };
    while (got.length < c) { let b = null; for (let i = 0; i < L.length; i++) { const s = L[i].src; if (used.has(s)) continue; const v = cost(i) + (secs.get(L[i].sec) || 0) * 25 + (out.has(s) ? 60 : 0) + ([...out].some((o) => Math.abs(L.findIndex((q) => q.src === o) - i) < RUN) ? 30 : 0) + (hash(s + seed) % 100) / 12; if (!b || v < b[0]) b = [v, s, L[i].sec]; } if (!b) break; got.push(b[1]); mark(b[1]); secs.set(b[2], (secs.get(b[2]) || 0) + 1); }
    return got;
  };
  /** 一份卷子最多出几张：约 9 道题一张 */
  const room = (t, x, off, only) => (t === "yt" || t === "zt" ? Math.min(5, Math.max(0, ...papers(t, x, off).map((p) => Math.floor((p.order.length + 3) / RUN) || (p.order.length >= 3 ? 1 : 0)))) : rows(t, x, off, only).reduce((s, r) => s + r.segs.length, 0));

  const name = (k) => { if (isD(k)) return MAN?.name(k) || "次图"; if (isY(k)) { const p = paperOf(k), s = parts(k)[2]; if (!p) return "卷子不在了"; if (s[0] === "A") return "答案和解析"; const q = p.order.find((o) => o.src === +s); return `${p.kind === "zt" ? "真题" : "押题卷"}：${q ? q.sec : "题目"}`; } const r = rowOf(k); return r ? `${r.name}：${segOf(k)?.title || ""}` : "资料不在了"; };
  const forget = (id) => { PAP.delete(id); NREV[id] = (NREV[id] || 0) + 1; };

  /* ---------- 批注 ---------- */
  /** 这几张图上还没写批注的题。没有解析的写不了，不算 */
  const noNotes = async (k, l, n, x) => { const s = pic(k, l, n, x, 0); if (!s) return []; const P = await load(parts(k)[1]); return s.used.filter((q) => !P.notes[q] && P.qs[q - 1]?.e); };
  const write = async (id, srcs, again) => { const { notes } = await B.api(`/api/wb/papers/${id}/notes`, { json: { srcs, again } }), P = await load(id); Object.assign(P.notes, notes); NREV[id] = (NREV[id] || 0) + 1; return Object.keys(notes).length; };

  return { man: (m) => { MAN = m; }, isD, titleOf, ctxOf, topOf, pic, id: idOf, err, retry, name, isY, parts, catOf, srcType, mineP, lent, rowOf, paperOf, rows, papers, pool, take, takeY, room, usedBy, wanted, layOf, fmOf, refont, fontTell: (f) => { fontTell = f; }, ansN, starts, group, absorb, load, forget, noNotes, write, flow, inOrder, hash, on: (f) => { done = f; }, busy: () => busy.size };
})();
