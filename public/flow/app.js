/* 做一篇笔记的前 7 步。在“一篇笔记”页面里的框里跑，数据、接口、换步骤都走外面那个框身上的 __flow（src/components/wb/note/bridge.ts）。
   第 8、9 步是外面的页面，这里只画步骤条 */
{
const B = window.frameElement?.__flow;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), clone = (o) => JSON.parse(JSON.stringify(o));

/* ---------- 样式库：以后加样式，就在对应的一类里加一行 ---------- */
const STY = [
  ["备忘录", [["M1", "备1 红字标题"], ["M2", "备2 黄荧光"], ["M3", "备3 红圈波浪线"], ["M4", "备4 红底白字"], ["M5", "备5 深色"], ["M6", "备6 楷体"]]],
  ["平板笔记", [["H1", "平1 横线纸"], ["H2", "平2 讲义批注"], ["H4", "平4 白纸"], ["H5", "平5 方格纸"], ["H6", "平6 贴截图"], ["H7", "平7 彩色侧边标签"]]],
  ["考试特色", [["T1", "特1 标题在图上"], ["T2", "特2 标题在图下"], ["T3", "特3 红色标题带"]]],
];
const PAP = [
  ["手写批注", [["a1", "批1 左边大字母"], ["a2", "批2 右边大字母"], ["a3", "批3 写在括号里"], ["a4", "批4 圈选项字母"], ["a5", "批5 页脚答案条"], ["a6", "批6 右侧批注栏"], ["a7", "批7 右边圈字母"], ["a8", "批8 左边打勾"]]],
  ["红字答案", [["b1", "红1 题下红字解析"], ["b2", "红2 括号里写答案"], ["b3", "红3 左题右解析"], ["b4", "红4 答案集中在下面"]]],
  ["正式考场", [["c1", "考1 密封线试卷"], ["c2", "考2 双栏试卷"], ["c3", "考3 右侧涂卡"], ["c4", "考4 姓名考号栏"]]],
];
const all = (L) => L.flatMap((g) => g[1]), SN = Object.fromEntries([...all(STY), ...all(PAP)]);
/* ---------- 内容类型：通用的 c:名字，这个考试自己的 o:名字，卷子 yt、zt。名字是传资料的人自己起的 ---------- */
const isP = (t) => t === "yt" || t === "zt", tn = (t) => (t === "yt" ? "押题卷" : t === "zt" ? "历年真题" : t.slice(2)), DEF = { "c:公基": 2, "c:行测": 2, "c:时政": 1, yt: 2, zt: 1 };
const isY = Dt.isY, nm = Dt.name, MAX = 17, cleanLb = (v) => v.replace(/[\s~:：]/g, "").slice(0, 12);

/* ---------- 状态 ---------- */
const fresh = () => ({ f: 3, ex: "", far: 1, pick: {}, offs: {}, chs: {}, sty: "", pap: "", vers: null, v: 0, at: 0, cov: null, sc: {}, ed: {}, seen: {}, tset: 0 });
let S = { step: 1, q: "", area: null, kc: null, cat: "", up: [], load: 0 }, n0 = fresh(), past = [], fut = [], PICS = {};
/* 新建的笔记先核对文字再出图（man.js）；以前排好过图的还是原来的流程 */ const isM = (n = n0) => !!n.man || !n.vers;
const N = () => n0, note = () => B.note(), kit = () => B.kit(), can = () => !note() || note().can_edit;
const exams = () => kit().exams.map((e) => ({ id: e.id, n: e.name, ex: e.short || e.name, a: e.city || "全国", cat: e.cat || "", at: e.at || "", who: e.who, by: e.by }));
let xc = null; const X = () => { const o = note(); if (!o) return null; if (xc?.k === kit() && xc.id === o.exam_id && xc.nm === o.exam) return xc.x; const x = exams().find((e) => e.id === o.exam_id) || { id: o.exam_id, n: o.exam, ex: o.ex, a: o.city || "全国", cat: "", at: "", who: "", by: [] }; xc = { k: kit(), id: o.exam_id, nm: o.exam, x }; return x; };
/* 存：停下来一会儿就存一次。画面大，只在真的变了的时候才发 */
let sent = "", st0 = 0;
const pack = () => {
  const n = N(), l = n.vers?.[n.v] || [], live = new Set((n.vers || []).flat()), sc = Object.fromEntries(Object.entries(n.sc).filter(([k]) => k.startsWith("cv:") || live.has(k.split("@")[0]))), ed = Object.fromEntries(Object.entries(n.ed).filter(([k]) => live.has(k)));
  const o = { f: 3, ...(n.man && { man: n.man }), ex: n.ex, far: n.far, pick: X() ? { ...n.pick, ...Object.fromEntries(typesOf().map((t) => [t, wish(t)])) } : n.pick, offs: n.offs || {}, chs: n.chs || {}, st: n.st || {}, lays: n.lays || {}, lay0: n.lay0, num: n.num, kinds: n.kinds || {}, kind0: n.kind0, tune: n.tune || {}, sty: n.sty, top: n.top, pap: n.pap, vers: n.vers, v: n.v, at: n.at, cov: n.cov, sc, ed, pgx: n.pgx, phx: n.phx, seen: n.seen, tset: B.note()?.spec?.tset ?? n.tset, words: covWords(), names: l.map(nm) }, t = JSON.stringify(o);
  o.pics = Object.fromEntries(Object.entries(PICS).filter(([id, p]) => p && t.includes(`"@${id}"`)));
  const x = X(), segs = n.man ? MN.uses().filter((u) => l.includes(u.img)) : l.filter((k) => !isY(k)).map((k) => { const [mode, src, a] = Dt.parts(k), u = Dt.pic(k, l, n, x, 0)?.used, g = Dt.rowOf(k)?.segs.find((s) => s.a === +a); return { img: k, src, mode, a: +a, b: u?.length ? Math.max(...u) : (g?.b ?? +a) }; }), by = {};
  for (const k of l) if (isY(k)) { const [, id, s] = Dt.parts(k); if (s[0] === "A") continue; const u = Dt.pic(k, l, n, x, 0)?.used || [+s]; (by[id] ||= new Set()); u.forEach((q) => by[id].add(q)); }
  return [o, { segs, papers: Object.entries(by).map(([id, s]) => ({ id, srcs: [...s] })) }];
};
const saveNow = () => { clearTimeout(st0); st0 = 0; if (!note()?.can_edit) return; const [o, u0] = pack(), /* 文字稿还没排好的时候不动“用过哪些内容”的记录，免得存成空的 */ u = N().man && !MN.ready() ? undefined : u0, t = JSON.stringify([o, u]); if (t === sent) return; sent = t; B.save(o, u); };
const save = () => { if (!note()?.can_edit) return; clearTimeout(st0); st0 = setTimeout(saveNow, 500); };
const keep = () => { past.push(JSON.stringify(N())); fut = []; if (past.length > 60) past.shift(); };
/** 图片只传一次，别处写 @编号。传到主机之前先用浏览器里的 */
const upq = new Map();
const poolIn = (d) => { const id = "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); Tu.pool[id] = d; const go = (i) => B.putImage(d).then((p) => { PICS[id] = p; upq.delete(id); save(); }, (e) => { if (i < 3) return new Promise((r) => setTimeout(r, 1500)).then(() => go(i + 1)); upq.delete(id); toast(`有一张图没存到主机上：${e.message}。刷新后可能要重新传`); }); upq.set(id, go(0)); return id; };

/* ---------- 资料 ---------- */
/** 这个考试能放的内容，也是图的先后：通用的在前，然后是考试自己的，最后是卷子 */
let tc = null; const typesOf = (x = X()) => {
  if (tc?.k !== kit()) tc = { k: kit(), m: {} };
  return (tc.m[x.id] ??= (() => { const u = [...new Set([...kit().rows, ...kit().wait].map((r) => Dt.srcType(r, x)).filter(Boolean))], by = (c) => u.filter((t) => t[0] === c).sort((a, b) => a.localeCompare(b, "zh")); return [...new Set(["c:公基", "c:行测", ...by("c").filter((t) => !t.includes("时政")), "c:时政", ...by("c"), ...by("o"), "zt", "yt"])]; })());
};
/* 这张图算哪一类。去掉勾的资料、没勾的章节里的图不算，改张数时会被换掉 */
const typeOf = (k) => (N().offs?.[Dt.parts(k)[1]] || !Dt.wanted(k, N().chs) ? "" : Dt.catOf(k, X()));
const exName = (id) => kit().exams.find((e) => e.id === id)?.name || "别的考试";
const docs = (t, x = X()) => (isP(t) ? Dt.papers(t, x).map((p) => ({ id: p.id, n: p.title, c: p.order.length, lent: Dt.lent(p.id, x) && p.exam })) : [...new Map(Dt.rows(t, x).map((r) => [r.src, { id: r.src, n: r.from, stale: r.stale, maybe: r.maybe, lent: !!r.exam_id && r.exam_id !== x.id && exName(r.exam_id) }])).values()]);
/** 正在更新的旧资料，和更新到哪了 */
const RENEW = new Map();
const waits = (t, x = X()) => kit().wait.filter((w) => Dt.srcType(w, x) === t);
let mc = null; const max = (t) => { const x = X(), o = JSON.stringify([N().offs || {}, N().chs || {}, isM()]); if (mc?.k !== kit() || mc.x !== x || mc.o !== o) mc = { k: kit(), x, o, m: {} }; return (mc.m[t] ??= isM() && !isP(t) ? Math.min(MAX, 2 * Dt.rows(t, x, N().offs).filter((r) => r.mode !== "S").reduce((n, r) => n + r.segs.length, 0)) : Dt.room(t, x, N().offs, N().chs)); };
/** 想放几张。没定过的：公基行测各 2 张、时政 1 张、押题卷 2 张，考试自己的资料 1 张，别的 0 张 */
/* 专门给这个类目的通用资料（勾了类目的）默认 2 张；所有类目都能用的，除了公基、行测、时政，默认不放 */
const ofCat = (t) => t[0] === "c" && Dt.rows(t, X()).some((r) => r.cats?.length);
const wish = (t, n = N()) => n.pick[t] ?? DEF[t] ?? (t[0] === "o" ? 1 : ofCat(t) ? (isM() && late5(t) ? 0 : 2) : 0);
/* 类目通用资料很多的时候，默认只用前 5 类，免得一上来就超过一篇能放的张数 */
const late5 = (t) => typesOf().filter((q) => DEF[q] == null && q[0] === "c" && ofCat(q)).indexOf(t) >= 5;
const cnt = (t, n = N()) => (typesOf().includes(t) ? Math.min(wish(t, n), max(t)) : 0), total = () => typesOf().reduce((s, t) => s + cnt(t), 0);
const today = () => kit().today.filter((u) => u.exam_id === X().id), whoD = (u) => (u ? (u.mine ? "你" : u.who) : ""), useSty = (s) => whoD(today().find((u) => u.sty === s || u.lay === s)), useCov = (v) => whoD(today().find((u) => u.cov === v));
const hasK = () => typesOf().some((t) => !isP(t) && cnt(t)), hasP = () => cnt("yt") + cnt("zt") > 0, isC = (n = N()) => n.pap[0] === "c", styList = () => STY;
const noPhoto = () => { const x = X(); return !kit().photos.some((p) => p.exam_id === x.id || (!p.exam_id && p.city && p.city === x.a)); };

/* ---------- 排 3 版 ---------- */
/** 一版里某一类的张数变了，只加减那几张，别的不动 */
const setCat = (l, t, v, n) => {
  const x = X(), want = cnt(t), id = note().id, mine = l.filter((k) => typeOf(k) === t); let to;
  if (!want) to = [];
  else if (!isP(t)) { to = mine.slice(0, want); if (to.length < want) { const out = new Set(n.vers.flatMap((o, i) => (i === v ? [] : o))); to = [...to, ...Dt.take(t, x, want - to.length, id + v, to, out, n.offs, n.chs)]; } }
  else {
    const P = Dt.papers(t, x, n.offs).sort((a, b) => a.order.filter((q) => q.who).length / a.order.length - b.order.filter((q) => q.who).length / b.order.length), p = P.find((q) => mine[0] && q.id === Dt.parts(mine[0])[1]) || P[v % P.length], out = new Set(n.vers.flatMap((o, i) => (i === v ? [] : o.filter((k) => isY(k) && Dt.parts(k)[1] === p.id).map((k) => +Dt.parts(k)[2]).filter((s) => s >= 0))));
    let st = Dt.starts(mine.filter((k) => Dt.parts(k)[1] === p.id)).filter((s) => p.order.some((q) => q.src === s)).slice(0, want), an = 0; if (st.length < want) { const more = Dt.takeY(p, want - st.length, id + v, st, out); st = mine.length ? [...st, ...more] : more.sort((a, b) => a - b); }
    if (isC(n) && want > 1) { let q = Math.min(st.length, want - 1); while (q > 1 && q + Dt.ansN(p.id, st.slice(0, q), n.pap) > want) q--; st = st.slice(0, q); an = Math.min(want - q, Dt.ansN(p.id, st, n.pap)); }
    to = [...st.map((s) => `Y~${p.id}~${s}`), ...Array.from({ length: an }, (_, i) => `Y~${p.id}~A${i}`)];
  }
  const out = l.filter((k) => typeOf(k) !== t || to.includes(k)), add = to.filter((k) => !out.includes(k)); if (!add.length) return out;
  const ord = typesOf(x), first = out.findIndex((k) => typeOf(k) === t && Dt.parts(k)[2][0] === "A"); let at = out.findLastIndex((k) => typeOf(k) === t); if (at < 0) { const b = ord.slice(0, ord.indexOf(t)); at = out.findLastIndex((k) => b.includes(typeOf(k))); }
  const q = add.filter((k) => Dt.parts(k)[2][0] !== "A"), a = add.filter((k) => Dt.parts(k)[2][0] === "A"); out.splice(at + 1, 0, ...a); out.splice(first >= 0 ? first : at + 1, 0, ...q); /* 同一份资料的几张按原文先后放，接着排的那张才不会跑到前面 */ return isP(t) ? out : Dt.inOrder(out);
};
const fit = () => {
  const n = N(), x = X(); if (!can()) return;
  const ok = (s) => !useSty(s[0]) && !kit().off.includes(s[0] + "B") && (s[0][0] !== "T" || !noPhoto()), free = (L) => (all(L).find((s) => ok(s) && fitOf(s[0])[0] >= 0) || all(L).find(ok) || all(L)[0])[0];
  if (!n.sty) n.sty = free(styList()); if (!n.pap) n.pap = free(PAP);
  /* 顶部：新笔记轮着配一种，免得篇篇一样；已经出过图的旧笔记还是原来的小笔栏 */ if (n.top == null) n.top = n.vers || n.far > 4 ? "" : TOPS[Dt.hash(note().id) % TOPS.length][0];
  if (isM(n)) {
    /* 文字稿：图照着文字排，由 man.js 算；这里只管卷子那几张 */
    let l = (n.vers?.[0] || []).filter((k) => !isY(k) || typeOf(k)); const own = MN.keys(); if (own) l = [...own, ...l.filter(isY)]; n.vers = [l]; n.v = 0;
    for (const t of ["zt", "yt"]) if (cnt(t) || l.some((k) => isY(k) && typeOf(k) === t)) n.vers[0] = setCat(n.vers[0], t, 0, n); n.vers[0] = [...n.vers[0].filter((k) => !isY(k)), ...n.vers[0].filter(isY)];
    n.at = Math.max(0, Math.min(n.at, n.vers[0].length - 1)); MN.sync(); return;
  }
  /* 知识点的排版：新笔记照内容自动挑；有这个功能以前就出过图的旧笔记还是紧凑，画面不变 */ if (n.lay0 == null) n.lay0 = n.vers ? "B" : "E";
  /* 序号和内容类型也一样：新笔记每张图从 1 重新编号、题库只出选择题；以前出过图的旧笔记沿用原序号、原文照排，画面不变 */ if (n.num == null) n.num = n.vers ? "keep" : ""; if (n.kind0 == null) n.kind0 = n.vers ? "a" : "";
  if (!n.vers) { n.vers = [[], [], []]; n.v = 0; n.at = 0; }
  /* 原来按普通资料收的真题、押题卷，收成卷子了：没动手改过的图拿掉，张数算到卷子那一行 */
  const paperNow = (k) => { const r = !isY(k) && Dt.rowOf(k); return (r && r.past && r.paper && !n.sc[pkey(k, n)] && kit().papers.find((p) => p.id === r.paper)) || null; };
  const was = {}; n.vers.forEach((l) => { const c = {}; for (const k of l) { const p = paperNow(k), t = typeOf(k); if (p && t) { const o = (c[p.kind] ||= { n: 0, t: new Set() }); o.n++; o.t.add(t); } } for (const [t, o] of Object.entries(c)) { const w = (was[t] ||= { n: 0, t: new Set() }); w.n = Math.max(w.n, o.n); o.t.forEach((q) => w.t.add(q)); } });
  n.vers = n.vers.map((l) => l.filter((k) => !paperNow(k)));
  for (const [t, o] of Object.entries(was)) { n.pick[t] = (Dt.papers(t, x).every((p) => kit().rows.some((r) => r.paper === p.id)) ? 0 : n.pick[t] || 0) + o.n; for (const q of o.t) if (!Dt.rows(q, x).length) n.pick[q] = 0; else if (n.pick[q]) n.pick[q] = Math.max(0, n.pick[q] - o.n); }
  /* 资料换成新读法那一份了：没动手改过的图，跟着换成新的 */
  const swapped = (k) => { const r = !isY(k) && Dt.rowOf(k); return !!r && r.past && !n.sc[pkey(k, n)] && kit().rows.some((q) => !q.past && q.from === r.from); };
  n.vers = n.vers.map((l) => l.filter((k) => typeOf(k) && !swapped(k)));
  for (let v = 0; v < n.vers.length; v++) for (const t of typesOf(x)) n.vers[v] = setCat(n.vers[v], t, v, n);
  n.at = Math.max(0, Math.min(n.at, n.vers[n.v].length - 1));
};

/* ---------- 画面：每张图都是一样样能改的东西，格式见 scene.js ---------- */
const BASE = {}, busy = new Set(), hashOf = (c, v) => JSON.stringify([v, c.own ? c.own : c.d[c.type], c.ed?.[v], c.add?.[v]]);
const ckey = (c, v = c.vid) => (c.own ? "own" : v), tk = (e) => e.tid || e.id;
/** 首图：先按版式排一遍，再拆开。要等字体，所以不是马上好 */
const buildCov = async (c, v, h) => {
  const id = "cv:" + v + h; if (busy.has(id)) return; busy.add(id);
  try {
    if (c.own) { BASE[id] = { bg: { c0: "#ffffff", l: [] }, els: [{ t: "img", id: "s0", tid: "own", x: 0, y: 0, w: 1080, h: 1440, src: c.own, nm: "你传的图" }] }; await natOf(c.own); return; }
    const b = document.createElement("div"); b.className = "lab"; b.innerHTML = Cover.html(c, v, null, false); document.body.append(b);
    await new Promise((r) => setTimeout(r, 40)); await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 12000))]); await Promise.race([Promise.all([...b.querySelectorAll("img")].map((m) => m.decode().catch(() => {}))), new Promise((r) => setTimeout(r, 5000))]);
    Cover.fit(b); BASE[id] = Dt.absorb(Sc.flat($(".pg", b))); b.remove();
  } finally { busy.delete(id); clearTimeout(buildCov.t); buildCov.t = setTimeout(() => { if (S.step === 2) { const x = $("#six"); if (x) { x.innerHTML = six(); Cover.fit(); } } else if (S.step < 8) draw(); }, 30); }
};
/** 文案变了：没改过的跟着新文案走，自己改过的样子、位置，加的、删的都留着 */
const merge = (st, f) => {
  const by = new Map(f.els.map((e) => [tk(e), e])), out = [], ids = {}, seen = new Set();
  for (const e of st.els) {
    if (e.add) { out.push(e); continue; } const g = by.get(tk(e)); if (!g) continue; seen.add(tk(e)); ids[g.id] = e.id; const n = { ...Sc.clone(g), id: e.id };
    for (const k of Object.keys(e.d || {})) { if ((g.k || g.ks) && (k === "tx" || (k === "rg" && g.tx !== e.tx))) continue; if (k === "ks") continue; if (k === "cells") { const m = {}; g.cells.flat().forEach((q) => q && q.k && (m[q.k] = q)); n.cells = Sc.clone(e.cells); n.cells.flat().forEach((q) => { const w = q && m[q.k]; if (w && w.tx !== q.tx) { q.tx = w.tx; if (w.rg) q.rg = w.rg; else delete q.rg; } }); n.cols = e.cols; n.rows = e.rows; continue; } if (e[k] === undefined) delete n[k]; else n[k] = e[k]; }
    if (e.d) n.d = e.d; out.push(n);
  }
  f.els.forEach((g, i) => { if (seen.has(tk(g)) || st.del?.includes(tk(g))) return; const n = { ...Sc.clone(g), id: Sc.uid() }; ids[g.id] = n.id; let at = out.length; for (let j = i - 1; j >= 0; j--) { const p = out.findIndex((e) => !e.add && tk(e) === tk(f.els[j])); if (p >= 0) { at = p + 1; break; } if (!j) at = 0; } out.splice(i ? at : 0, 0, n); });
  for (const e of out) if (e.of && ids[e.of] && !out.some((q) => q.id === e.of)) e.of = ids[e.of];
  return { ...st, bg: { ...f.bg, ...(st.bg.x ? { x: st.bg.x } : {}) }, els: out };
};
const holders = (s) => s.els.flatMap((e) => (e.t === "text" ? [e] : e.t === "table" ? e.cells.flat().filter(Boolean) : []));
/** 换了版式，改过的字要找回位置：同一段直接换，断句不同就只换改动的那几个字 */
/* away：这段字现在排在同一份资料的别的图上了（换版式以后一张放的多了或少了），到那张图上去改，这里不算丢 */
const applyEd = (s, L, away) => {
  const H1 = holders(s); let lost = 0;
  for (const { o, t, c, b } of L || []) {
    const q = H1.find((x) => x.tx === o); if (q) { if (t !== o) Sc.setText(q, t); if (c) q.c = c; if (b != null) q.b = b > 1 ? b : b ? 900 : 400; continue; } if (o === t || away?.(o)) continue;
    let a = 0, z = 0, ok = 0; while (a < o.length && a < t.length && o[a] === t[a]) a++; while (z < o.length - a && z < t.length - a && o[o.length - 1 - z] === t[t.length - 1 - z]) z++;
    for (const w of [12, 8, 5, 3, 2]) { const l = Math.max(0, a - w), r = Math.min(z, w), nd = o.slice(l, o.length - z + r); if (nd.trim().length < 2) continue; const x = H1.find((y) => y.tx.includes(nd)); if (!x) continue; Sc.setText(x, x.tx.replace(nd, () => o.slice(l, a) + t.slice(a, t.length - z) + o.slice(o.length - z, o.length - z + r))); ok = 1; break; }
    if (!ok) lost++;
  }
  s.lost = lost; return s;
};
const bannerOf = (s, n = N()) => (/^T/.test(n.sty) ? s.els.find((e) => e.t === "img" && e.w > 1000 && e.y < 40) : null);
/** 某一版首图的画面。还没拆好就先给 null，拆好会自己重画 */
const covScene = (c, v0 = c.vid, need = true) => {
  const v = ckey(c, v0), k = "cv:" + v, st = N().sc[k], h = hashOf(c, v); if (st?.src === h) return st; const b = BASE["cv:" + v + h];
  if (!b) { if (st || need) buildCov(clone(c), v, h); return null; }
  if (!st) return { ...Sc.clone(b), src: h }; const m = merge(st, b); m.src = h; N().sc[k] = m; return m;
};
/** 首图成品：改过的照改好的画，没改过的直接按版式画 */
const covPic = (c, v = c.vid) => { const st = N().sc["cv:" + ckey(c, v)]; if (!st || c !== N().cov) return Cover.html(c, v, undefined, true); return Sc.page(covScene(c, v, false) || st, { al: "首图", px: edOn() ? 110 : 240 }).replace('class="pg sc"', 'class="pg sc cvx"'); };
/** 首图上写了什么：查违禁词、让 AI 写文案都要看 */
const covWords = () => { const c = N().cov; if (!c) return ""; const s = N().sc["cv:" + ckey(c)] || (c.own ? null : BASE["cv:" + ckey(c) + hashOf(c, ckey(c))]); if (s) return holders(s).map((h) => h.tx).join(" ").slice(0, 3000); if (c.own) return ""; const o = []; JSON.stringify(c.d[c.type], (k, v) => (typeof v === "string" && !/^(pic|photo|area|start|key|em)$/.test(k) && !/^[@/]/.test(v) && o.push(v), v)); return o.join(" ").slice(0, 3000); };

/** 在图上改过的文字稿图片：左边的文字后来又改了，新文字跟上，图上改的样子、加的东西照留 */
const follow = (k, st, raw, n, id) => { const b = Sc.clone(raw); for (const z of ["used", "chk", "next", "from"]) delete b[z]; const m = merge(st, b); m.src = id; m.mv = 1; if (n.ed[k]?.length) applyEd(m, n.ed[k]); n.sc[pkey(k, n)] = m; return m; };
const lst = (n = N()) => n.vers?.[n.v] || [], pkey = (k, n = N()) => `${k}@${isY(k) ? n.pap : n.sty + (Dt.topOf(n) && "~" + Dt.topOf(n)) + (/[ACD]/.test(Dt.layOf(k, n)) ? "~L" + Dt.layOf(k, n) : "") + (n.tune?.ts != null || n.tune?.k ? "~t" + (n.tune.ts ?? "\u0001") + (n.tune.k || "") : "") + (Dt.isD(k) ? "~d" + (n.man?.den || "") : "")}`;
/** 前面的图加了减了，后面卷子的题号跟着变。改过的图也要一起变 */
const renum = (s, off) => { const d = off - (s.off || 0); if (!d) return; const a = (s.off || 0) + 1, z = (s.off || 0) + (s.cn || 0); for (const h of holders(s)) { const m = /^(\d{1,3})(?=\s*[.．、])/.exec(h.tx || ""); if (m && +m[1] >= a && +m[1] <= z) Sc.setText(h, String(+m[1] + d) + h.tx.slice(m[1].length)); } s.off = off; };
/** 一张次图的画面 */
const pgScene = (k, n = N(), l = lst(n), need = 1) => {
  const st = n.sc[pkey(k, n)], raw = Dt.pic(k, l, n, X(), need);
  if (st) {
    if (Dt.isD(k)) { const id = MN.ready() && raw && Dt.id(k, l, n, X()); return id && st.src && st.src !== id ? follow(k, st, raw, n, id) : st; }
    if (!isY(k) || !raw) return st; if (Dt.parts(k)[2][0] !== "A") { renum(st, raw.off || 0); return st; }
    if (!st.u || st.u === raw.used.join()) return st; delete n.sc[pkey(k, n)]; toast("前面的题变了，答案页重新排过了");
  }
  if (!raw) return null; const s = Sc.clone(raw); if (Dt.isD(k)) s.src = Dt.id(k, l, n, X()); if (isY(k)) { s.cn = raw.used.length; s.u = raw.used.join(); } delete s.used; delete s.chk; delete s.next; delete s.from;
  /* 改过的字跟着内容走：同一份资料别的图上改的那一段，现在排到这张上了，照样改好 */
  const sib = isY(k) ? [] : l.filter((q) => q !== k && q[0] === "F" && Dt.parts(q)[1] === Dt.parts(k)[1]);
  for (const q of sib) if (n.ed[q]?.length) applyEd(s, n.ed[q], () => 1);
  if (n.ed[k]?.length) { const far = sib.map((q) => Dt.pic(q, l, n, X(), 0)).filter(Boolean).flatMap(holders).map((h) => h.tx); applyEd(s, n.ed[k], (o) => far.includes(o)); } else delete s.lost; if (n.pgx) s.bg.x = Sc.clone(n.pgx); const p = !isY(k) && n.phx?.[n.sty], b = p && bannerOf(s, n); if (b) Object.assign(b, p); return s;
};
/* 还没排好的先占个位置，排好一张补一张，不整页重画 */
const PEND = new Map(); let pn = 0;
const page = (k, n = N(), l = lst(n), first) => {
  const s = pgScene(k, n, l, first ? 2 : 1); if (s) return Sc.page(s, { al: esc(nm(k)), px: edOn() ? 110 : 240 });
  const e = Dt.err(k, l, n, X()); if (e) return `<span class="pg no" role="img" aria-label="${esc(e)}"><span>${esc(e)}</span></span>`;
  const t = "w" + ++pn; PEND.set(t, { id: Dt.id(k, l, n, X()), f: () => page(k, n, l) }); return `<span class="pg ld" data-w="${t}" role="img" aria-label="正在排：${esc(nm(k))}" aria-busy="true"></span>`;
};
/* 字体没到齐不排图：页面顶上说到了几个、还差几个；下不下来的给一个重新下载的按钮 */
Dt.fontTell((f) => {
  let e = $("#fbar"); if (!f) return e?.remove(); if (!e) { e = document.createElement("div"); e.id = "fbar"; e.setAttribute("role", "status"); document.body.append(e); }
  e.innerHTML = f.stop ? `${f.bad ? `有 ${f.bad} 个字体文件没下载下来` : `字体下了一分钟还差 ${f.wait} 个`}，图先不排，不然排出来的字不对。检查网络后${btn("重新下载字体", "refont", "", "btn sm")}` : `字体还在下载：到了 ${f.on} 个，还差 ${f.wait} 个。到齐了才排图。`;
});
/* 好几张前后脚排好时只等最后一下再重画，所以要记住这一阵排好了哪几张：正在看的那张排在中间的也不能漏 */
let rt = 0; const got = new Set();
Dt.on((id) => {
  for (const [t, p] of PEND) { if (p.id !== id) continue; PEND.delete(t); const e = $(`[data-w="${t}"]`); if (e) e.outerHTML = p.f(); }
  if (N().man) { MN.got(); if (S.step === 7 && S.cv && imgK() && id === Dt.id(imgK(), lst(), N(), X())) draw(); return save(); }
  if (S.step < 5 || S.step > 7) { save(); return; }
  got.add(id); clearTimeout(rt); rt = setTimeout(() => { const n = N(), was = JSON.stringify(n.vers), mine = S.step === 7 && imgK() && got.has(Dt.id(imgK(), lst(), n, X())); got.clear(); if (can()) fit(); if (was !== JSON.stringify(n.vers)) return draw(); if (mine) draw(); else save(); }, 60);
});
const thumb = (c) => { const n = N(), l = lst(), y = !!all(PAP).find((s) => s[0] === c), k = l.find((q) => isY(q) === y && Dt.parts(q)[2][0] !== "A"); return k ? page(k, { ...n, sty: y ? n.sty : c, pap: y ? c : n.pap, sc: {}, ed: {}, pgx: null, phx: {} }, y ? [k] : l) : '<span class="pg"></span>'; };

/* ---------- 小零件 ---------- */
const btn = (t, a, v = "", c = "gh", x = "") => `<button class="${c}" data-a="${a}" data-v="${esc(v)}" ${x}>${t}</button>`;
const usedTag = (w) => (w ? `<span class="tag t2">${w === "你" ? "你今天用过" : esc(w) + "今天用过"}</span>` : ""), offTag = (c) => (kit().off.includes(c + "B") ? '<span class="tag t2">管理员标了不建议</span>' : c[0] === "T" && noPhoto() ? `<span class="tag t2">还没传图片</span>` : "");
let tt; const toast = (t) => { const e = $("#toast"); e.textContent = t; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => (e.hidden = true), 4500); };
const upb = (k, t, c) => `<label class="${c} up">${t}<input type="file" multiple accept=".pdf,.docx" data-up="${k}" aria-label="${esc(t.replace(/<[^>]+>/g, " "))}"></label>`;
/* 主线只有四步：新建笔记、图片编辑、标题与正文、审核发布。首图文案、首图修改、版式样式、方案对比是随时能去调的，不去也行。第 4 步并进了第 1 步 */
const NAMES = ["新建笔记", "首图文案", "首图修改", "资料配置", "版式样式", "方案对比", "图片编辑", "标题与正文", "审核发布"], GROUP = [["准备", [1]], ["出图", [7]], ["可选调整", [2, 3, 5, 6]], ["发布", [8, 9]]], GROUPM = [["准备", [1]], ["出图", [7]], ["可选调整", [2, 3, 5]], ["发布", [8, 9]]];

/* ---------- 1 新建笔记：选择类目、考试名称、资料配置，然后一键出图 ---------- */
const cats = () => kit().cats || [], catNm = (id) => cats().find((c) => c.id === id)?.name || "";
/** 开始页现在是哪个类目：有笔记看考试的，没有就看选的，没选过照考试名认 */
const catNow = () => (X() ? X().cat : (S.kc ?? B.cat(S.q.trim()))) || "";
const sameEx = (q) => exams().find((e) => e.n === q || e.ex === q);
const sec = (n, t, hint, body) => `<section class="step"><div class="sh"><span class="no">${n}</span><h2>${t}</h2><span class="mut">${hint}</span></div>${body}</section>`;
const catChips = () => { const c = catNow(), x = X(); return `<div class="cats" role="group" aria-label="类目">${cats().map((k) => { const m = exams().filter((e) => e.cat === k.id).length; return btn(esc(k.name) + (m ? `<small>${m} 个考试</small>` : ""), "kcat", k.id, "chip", `aria-pressed="${k.id === c}"`); }).join("")}${btn("＋ 新增类目", "kadd", "", "chip add")}</div>${x && !c ? '<p class="mut" style="margin-top:8px">该考试尚未归类，请选择类目，以便自动载入类目通用资料。</p>' : ""}`; };
const exPick = () => {
  const x = X(), c = catNow(), q = S.q.trim(), all = exams().filter((e) => (c ? e.cat === c : true) && e.id !== x?.id).sort((a, b) => b.at.localeCompare(a.at) || a.n.localeCompare(b.n, "zh")), hit = q && !(x && q === x.n) ? all.filter((e) => e.n.includes(q) || e.ex.includes(q)) : all, old = hit.slice(0, 5), isNew = q && !sameEx(q) && !(x && q === x.n), a = S.area ?? areaOf(q);
  return `${isNew ? `<div class="new"><div><b>新考试“${esc(q)}”</b>${c ? `<span class="tag" style="margin-left:8px">${esc(catNm(c))}</span>` : ""}<br><label>所在地区<input id="area" value="${esc(a)}" placeholder="如：揭阳、广东、全国"></label></div>${btn(x ? "新建并切换到该考试" : "确认新建", "newexam", "", "gh")}</div>` : ""}${old.length ? `<div class="row exl"><span class="mut">${x ? "切换到其他考试" : "已有考试"}</span>${old.map((e) => btn(esc(e.n), "exam", e.id, "gh sm")).join("")}${hit.length > old.length ? `<span class="mut">共 ${hit.length} 个，输入名称可筛选</span>` : ""}</div>` : !x && !q ? `<p class="mut">${c ? "该类目下暂无考试，输入考试名称即可新建。" : "请输入考试名称。"}</p>` : ""}`;
};
/** 还没定考试时，先看看这个类目有哪些通用资料 */
const preList = () => { const c = catNow(), fake = { id: "", cat: c }, L = [...new Map(kit().rows.filter((r) => !r.past && !r.exam_id && Dt.srcType(r, fake)).map((r) => [r.src, r])).values()]; return `<div class="two"><div><div class="bh"><h3>类目通用资料</h3><span class="mut">${L.length} 份，确认考试后自动载入</span></div>${L.length ? `<ul>${L.map((r) => `<li class="li pre"><b>${esc(r.label)}</b><div class="src">${esc(r.from)}${r.cats?.length ? "" : ' <span class="tag">全部类目通用</span>'}</div></li>`).join("")}</ul>` : '<p class="mut">该类目暂无通用资料，可在确认考试后上传。</p>'}</div><div><div class="bh"><h3>考试专属资料</h3></div><p class="mut">真题、地方性内容等仅用于单个考试的资料。请先在上方确认考试，再上传。</p></div></div>`; };
const v1 = () => {
  const x = X();
  return `<div class="start"><h1>${x ? "资料配置" : "新建笔记"}</h1>${sec(1, "选择类目", "选定后自动载入该类目的通用资料", `<div id="catbox">${catChips()}</div>`)}${sec(2, "考试名称", x ? "可直接切换到其他考试" : "", `<input id="q" value="${esc(x && !S.qOn ? x.n : S.q)}" placeholder="请输入考试名称，例如 27惠东教师招聘" autocomplete="off" maxlength="40" aria-label="考试名称"><div id="hits">${exPick()}</div>`)}${sec(3, "资料配置", x ? "已自动配置，可直接出图" : "", x ? mats() : preList())}</div>`;
};

/* ---------- 2、3 首图 ---------- */
const covOk = () => { const n = N(), x = X(); if (!n.cov) { n.cov = Cover.make(x.ex, x.a); n.cov.fh = ""; } Cover.reInfo(n.cov); const c = n.cov, l = Cover.vers(c); if (!c.vid || c.vid.slice(0, 2) !== c.type) c.vid = l.find((v) => !useCov(v)) || l[0]; return c; };
const form = (c) => {
  const d = c.d[c.type], ta = (id, l, v, r) => `<label>${l}<textarea id="${id}" data-cf="${id}" rows="${r}">${esc(v)}</textarea></label>`, inp = (id, l, v) => `<label>${l}<input id="${id}" data-cf="${id}" value="${esc(v)}"></label>`;
  if (c.type === "dz") return ta("lines", "大字，一行一句", d.lines.join("\n"), 4) + inp("key", "给哪几个字划重点，不划就空着", d.key) + `<div><p class="mut" style="margin-bottom:6px">表情</p><div class="row">${Cover.EM.map((e) => btn(e || "不加", "em", e, "gh sm", `aria-pressed="${!d.pic && e === d.em}"`)).join("")}<label class="gh sm up">${d.pic ? "换表情包" : "传表情包"}<input type="file" accept="image/*" data-own="pic" aria-label="上传表情包"></label></div></div><div><p class="mut" style="margin-bottom:6px">换个说法</p><div class="row">${Object.keys(SAY).map((t) => btn(t, "say", t, "gh sm")).join("")}</div></div>`;
  if (c.type === "zl") return inp("title", "标题", d.title) + inp("sub", "小字", d.sub) + inp("hand", "红笔写的一句，不要就空着", d.hand) + ta("secs", "资料内容，一段一个小标题，中间空一行。小标题后面写【背】或【记】，要标出来的词放进【】", d.secs.map((x) => x.join("\n")).join("\n\n"), 18) + '<p class="mut">里面是一份常考的底稿，换成你们资料里的更好。</p>';
  if (c.type === "sp") return `<div><p class="mut" style="margin-bottom:6px">照片</p><div class="row"><label class="gh sm up">${d.pic ? "换一张照片" : "传自己拍的照片"}<input type="file" accept="image/*" data-own="pic" aria-label="上传实拍照片"></label>${d.pic ? btn("不使用此图", "nopic", "", "gh sm") : ""}</div><p class="mut" style="margin-top:6px">${d.pic ? "用的是你传的照片。" : "这一类要用自己拍的书桌、讲义或笔记，先传一张照片。"}</p></div>` + ta("lines", "照片上的字，一行一句", d.lines.join("\n"), 3) + `<div><p class="mut" style="margin-bottom:6px">表情</p><div class="row">${Cover.EM.map((e) => btn(e || "不加", "em", e, "gh sm", `aria-pressed="${e === d.em}"`)).join("")}</div></div>`;
  if (c.type === "gg") { const f = Kaoqing.photo(d); return `<div><p class="mut" style="margin-bottom:6px">${esc(d.area && d.area !== "全国" ? d.area : "考试地区")}的照片，前面几版会用到</p><div class="row"><label class="gh sm up">${f ? "换成自己的照片" : "传一张当地照片"}<input type="file" accept="image/*" data-own="photo" aria-label="上传当地照片"></label>${d.photo ? btn("不使用此图", "nophoto", "", "gh sm") : f && f.n > 1 ? btn("换一张", "gph", "", "gh sm") : ""}</div><p class="mut" style="margin-top:6px">${!f ? "还没有这个地区的照片，先用纯色代替。传到“素材库”的“地标照片”里，全组都能用。" : f.own ? "用的是你传的照片。" : "素材库里的地标照片。"}</p></div>` + inp("org", "横幅上的考试名", d.org) + inp("sub", "横幅小字", d.sub) + inp("title", "标题", d.title) + ta("tl", "时间轴，一行一个：日期 空格 事项 空格 提醒", d.tl.map((x) => x.join(" ")).join("\n"), 7) + inp("intro", "笔试内容", d.intro) + ta("rows", "题型表，一行一条：模块，题型，题量，分值，考什么", d.rows.map((x) => x.join("，")).join("\n"), 9) + ta("info", "招聘信息，一行一条。要标红的放进【】", d.info.join("\n"), 8) + inp("tip", "红笔提醒，“平板笔记”那版会用到", d.tips[0] || "") + `<p class="mut">${Cover.hasInfo() ? "时间、题型和招聘信息是按查到的考情填的，发之前对一下公告。" : "这个考试还没查过考情，日期、人数、题量先写“看公告”。到“热点”里点“查考情”，回来就自动填好，也可以自己改。"}</p>`; }
  if (c.type === "jh") return `<label>从哪天开始备考<input type="date" id="start" data-cf="start" value="${esc(d.start)}"></label><label>几天休息一次<select id="gap" data-cf="gap">${[[0, "不休息"], [5, "每 5 天休 1 天"], [6, "每 6 天休 1 天"], [7, "每 7 天休 1 天"]].map(([v, t]) => `<option value="${v}" ${+d.gap === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>` + inp("hours", "每天学多久", d.hours) + ta("ti", "标题，两行", d.title.join("\n"), 2) + ta("tasks", "每天学什么，一行一天。科目：内容，内容用顿号隔开", d.tasks.map((x) => x.join("：")).join("\n"), 12) + ta("info", "考试信息，一行一条", d.info.join("\n"), 6) + '<p class="mut">排四到五周，日期和星期自动算。报名、笔试时间要照公告写。</p>';
  if (c.type === "bw" && +c.vid.slice(2).split("-")[0] > 9) return inp("yt", "标题", d.ya.title) + inp("yw", "时间", d.ya.when) + ta("yb", "正文，一行一段。用 1. 2. 开头的会变成红字", d.ya.body.join("\n"), 14);
  if (c.type === "qa") { const g = Wenda.logo(d); return inp("title", "标题", d.title) + `<div><p class="mut" style="margin-bottom:6px">${g ? "单位标志" : d.nologo ? "单位标志，现在不留位置" : "单位标志，每一版都留了虚线框。不放的话，成品里自动收起来"}</p><div class="row"><label class="gh sm up">${g ? "换一张标志" : "传单位标志"}<input type="file" accept="image/*" data-own="pic" aria-label="上传单位标志"></label>${g ? btn(Wenda.alone(d) ? "标志和标题都放" : "只放标志", "lt", Wenda.alone(d) ? "both" : "solo", "gh sm") + btn("不使用标志", "nologo", "1", "gh sm") : d.nologo ? btn("留出标志位置", "nologo", "", "gh sm") : btn("不保留位置", "nologo", "1", "gh sm")}</div></div>` + ta("items", "一题一段，中间空一行。第一行问题，后面写【考了3次】或【背】；第二行答案；第三行写近几年，比如 5年，可以不写", Wenda.text(d.items), 20) + '<p class="mut">“考了几次”要照真题数过再写，现在先空着，写的是【考了?次】。没填完不能提交。</p>'; }
  return ta("ti", "标题，两行", d.title.join("\n"), 2) + ta("body", "正文，空一行就分段", d.body.join("\n"), 14) + inp("key", "要突出的几个字，不要就空着", d.key) + '<p class="mut">字多会自动缩小一点，放不下会提醒你。</p>';
};
const SAY = { 送给首次参加的: (n) => ["送给首次参加", n, "考试的宝子"], 没怎么准备: (n) => [n, "没怎么准备", "现在看还来得及"], 一心只想过: (n) => [n, "一心只想过", "该怎么做？"], 考前背这些: (n) => [n, "考前最后几天", "就背这些"] };
const covSet = (id, v) => {
  const c = N().cov, d = c.d[c.type], L = v.replace(/\n+$/, "").split("\n"); c.touched[c.type] = 1; N().done = 0;
  if (id === "lines") d.lines = L.slice(0, 8);
  if (id === "title" || id === "org" || id === "intro" || id === "key" || id === "hours" || id === "sub" || id === "hand") d[id] = v; if (id === "tip") d.tips = [v]; if (id === "secs") d.secs = v.split(/\n\s*\n/).map((x) => x.split("\n").map((y) => y.trim()).filter(Boolean)).filter((x) => x.length).slice(0, 8); if (id === "ti") d.title = L.slice(0, 3); if (id === "body") d.body = L; if (id === "info") d.info = L.filter((x) => x.trim()).slice(0, 10);
  if (id === "items") d.items = Wenda.parse(v);
  if (id === "yt") d.ya.title = v; if (id === "yw") d.ya.when = v; if (id === "yb") d.ya.body = L.slice(0, 24);
 
  if (id === "gap") d.gap = +v; if (id === "tasks") d.tasks = L.filter((x) => x.trim()).slice(0, 35).map((x) => { const p = x.split(/[：:]/); return p.length > 1 ? [p[0], p.slice(1).join("：")] : ["任务", x]; });
  if (id === "start" && v) { d.start = v; const w = Cover.day(Cover.from(v)); if (d.key) d.title = d.title.map((x) => x.split(d.key).join(w)); d.key = w; const e = $("#ti"); if (e) e.value = d.title.join("\n"); }
  if (id === "tl") d.tl = L.filter((x) => x.trim()).slice(0, 7).map((x) => { const m = x.trim().match(/^(\S+)\s*(\S*)\s*(.*)$/); return [m[1], m[2], m[3]]; });
  if (id === "rows") d.rows = L.filter((x) => x.trim()).slice(0, 14).map((x) => { const p = x.split(/[，,｜|]/).map((y) => y.trim()); return [p[0], p[1] || "", p[2] || "", p[3] || "", p.slice(4).join("、")]; });
};
const six = () => { const c = N().cov; return c.own ? `<div style="max-width:360px">${covPic(c)}<p class="row" style="margin-top:10px">${btn("不使用此图，返回选择版式", "ownx", "", "gh sm")}</p></div>` : `<div class="six">${Cover.vers(c).map((v) => `<button data-a="cver" data-v="${v}" aria-pressed="${v === c.vid}">${covPic(c, v)}<b>${Cover.name(v)}</b>${usedTag(useCov(v))}</button>`).join("")}</div>`; };
const vc1 = () => {
  const c = covOk();
  return `<div class="hd"><h2>首图做哪一类？</h2><p>选好类型，改左边的文案，右边几版跟着变，点一版就选中。</p></div><div class="types">${Object.entries(Cover.TYPES).map(([k, [t, h]]) => `<button data-a="ctype" data-v="${k}" aria-pressed="${k === c.type && !c.own}">${Cover.html({ ...c, own: "", type: k, ed: {}, add: {} }, k + "0-0")}<span><b>${t}</b><small>${h}</small></span></button>`).join("")}</div>
  <div class="cvw"><div class="form">${form(c)}</div><div><div class="row sp" style="margin-bottom:10px"><h3>${c.own ? "用你传的图" : "挑一版"}</h3><div class="row">${!c.own && ["dz", "gg", "qa"].includes(c.type) ? btn("更换配色", "shift", "", "gh sm") : ""}<label class="gh sm up">用做好的图<input type="file" accept="image/*" data-own="1" aria-label="上传做好的首图"></label></div></div><div id="six">${six()}</div></div></div>`;
};
const vc2 = () => { covOk(); return '<div id="bd"></div>'; };

/* ---------- 资料配置（原来的第 4 步，现在在第 1 步里） ---------- */
/** 一份资料只要其中几章。勾了的章从开头按原文顺序一张张往下排，不随机抽 */
const chRow = (id) => kit().rows.find((r) => r.src === id && r.mode === "F" && r.chs);
const chPick = (id) => {
  const r = chRow(id); if (!r) return "";
  const on = N().chs?.[id], n = (i) => r.segs.filter((s) => s.ch === i).length, sum = on ? on.reduce((s, i) => s + n(i), 0) : 0;
  if (r.chs.filter((_, i) => n(i)).length < 2) return "";
  return `<details class="chp" data-chp="${esc(id)}" ${S.chOpen === id ? "open" : ""}><summary>${on ? `已选 ${on.length} 章，约 ${sum} 张，按顺序排版` : "仅选用部分章节"}</summary><div class="chl">${r.chs.map((c, i) => (n(i) ? `<label class="ck"><input type="checkbox" data-ch="${esc(id)},${i}" ${on?.includes(i) ? "checked" : ""}><span>${esc(c)}</span><small class="mut">约 ${n(i)} 张</small></label>` : "")).join("")}<p class="mut">不勾选时从整份资料中随机选取。勾选后按原文顺序依次排版，如需排完所选章节，请将张数调整至上述数量。</p></div></details>`;
};
const mats = () => {
  const n = N(), x = X(), ts = typesOf(x);
  const li = (t) => {
    const d = docs(t), w = waits(t), m = max(t), c = d.length ? cnt(t) : 0, name = esc(tn(t)), many = d.length > 1, us = d.length ? [...new Set(isP(t) ? Dt.papers(t, x, n.offs).flatMap((p) => p.order.map((q) => q.who)) : Dt.rows(t, x, n.offs).flatMap((r) => r.segs.map((s) => Dt.usedBy(`${r.mode}~${r.src}~${s.a}`))))].filter(Boolean) : [];
    const file = (y) => { const on = !n.offs?.[y.id], lab = `<span>${esc(y.n)}</span>${y.stale || y.maybe ? (RENEW.has(y.id) ? ` <span class="tag t2" data-renew-id="${esc(y.id)}">${esc(RENEW.get(y.id))}</span>` : ` <span class="tag t2">${y.maybe ? "疑似试卷，题目与答案分开" : "旧版读取结果，可更新"}</span> ${btn(y.maybe ? "收录为试卷" : "更新", "renew", y.id, "lk", `aria-label="${y.maybe ? "收成卷子：" : "更新"}${esc(y.n)}"`)}`) : ""}${y.lent ? ` <span class="tag">借用自${esc(y.lent)}</span>` : ""}`; return `<span class="dc ${on ? "" : "no"}">${on && !isP(t) ? (isM() ? (c ? MN.startAt(y.id) : "") : chPick(y.id)) : ""}${many ? `<label class="ck"><input type="checkbox" data-off="${esc(y.id)}" ${on ? "checked" : ""} aria-label="这一篇用${esc(y.n)}">${lab}</label>` : lab}${y.lent ? `<span class="ops">${btn("归还", "unlend", y.id, "lk", `aria-label="把${esc(y.n)}还回去"`)}</span>` : ops(isP(t) ? "paper" : "src", y.id, y.n)}</span>`; };
    return `<li class="li ${c ? "on" : ""}"><b>${name}</b><div class="src">${d.length ? `${d.map(file).join("")}<span class="mut">${many ? "仅使用已勾选的资料，" : ""}最多 ${m} 张</span> ${us.length ? `<span class="tag t2">${us.map(esc).join("、")}已使用过部分内容，优先选取未使用的内容</span>` : ""}` : `<span class="mut">${wish(t) ? `计划 ${wish(t)} 张，暂无资料` : "暂无资料"}</span>`}${w.map((q) => `<br><span class="tag t2">待核对</span> ${esc(q.name)} <a class="lk" href="/content/${esc(q.id)}" target="_blank">查看</a> ${btn("确认可用", "okdoc", q.id, "lk")}${ops("src", q.id, q.name)}`).join("")}</div>${d.length ? `<div class="num">${btn("−", "num", t + ",-1", "", `aria-label="${name}少一张" ${c ? "" : "disabled"}`)}<output>${c}</output>${btn("+", "num", t + ",1", "", `aria-label="${name}多一张" ${c >= m || total() >= MAX ? "disabled" : ""}`)}</div>` : upb(t, "传" + name, "gh")}</li>`;
  };
  const cn = catNm(x.cat);
  const all = isM() ? `<div class="allp"><b>次图总张数</b><span class="row" role="group" aria-label="次图总张数">${[6, 9, 12, 15].map((v) => btn(`${v} 张`, "allp", v, "gh sm", `aria-pressed="${total() === v}"`)).join("")}</span><span class="mut">现在共 ${total()} 张，不含首图。也可以在每份资料右侧单独调整。</span></div>` : "";
  return `${all}<div class="two"><div>
  <div class="bh"><h3>类目通用资料</h3><span class="mut">${cn ? `“${esc(cn)}”类目下的考试自动载入` : "所有考试自动载入"}</span>${upb("c:", "上传类目通用资料", "lk")}</div><ul>${ts.filter((t) => t[0] === "c").map(li).join("")}</ul>
  <div class="bh"><h3>考试专属资料</h3><span class="mut">仅用于 ${esc(x.n)}</span>${upb("o:", "上传专属资料", "lk")}${btn("借用其他考试的资料", "lend", "", "lk")}</div><ul>${ts.filter((t) => t[0] !== "c").map(li).join("")}</ul></div>
  <div>${upb("", "<b>拖拽文件到此处，或点击上传</b><span class='mut'>支持 PDF、Word，可一次选择多份。自动识别并归类，试卷的题目与答案分开时请一并上传</span>", "drop")}
  <p class="mut" style="margin-top:8px">每类资料右侧的数字是出图张数，设为 0 即不使用。文字读取在本机完成，不使用 AI；读取后保存到工作台主机，全组共用。</p>${S.load ? `<p class="fl">正在读取 ${S.load} 份文件，完成前请勿关闭本页面</p>` : ""}
  ${S.up.map(upCard).join("")}</div></div>`;
};
/** 别的考试的资料和卷子：同一个城市的排前面 */
const lendList = () => {
  const x = X(), q = (S.lq || "").trim(), ex = Object.fromEntries(exams().map((e) => [e.id, e]));
  const L = [...[...new Map(kit().rows.filter((r) => r.exam_id && r.exam_id !== x.id).map((r) => [r.src, { id: r.src, n: r.from, lb: r.label, e: ex[r.exam_id] }])).values()], ...kit().papers.filter((p) => !(p.exam_id ? p.exam_id === x.id : p.exam === x.n)).map((p) => ({ id: p.id, n: p.title, lb: tn(p.kind), e: ex[p.exam_id] || (p.exam ? { n: p.exam, a: "" } : null) }))].filter((o) => o.e);
  const near = (o) => (x.a !== "全国" && o.e.a === x.a ? 0 : 1), hit = L.filter((o) => !q || [o.e.n, o.lb, o.n].some((v) => v.includes(q))).sort((a, b) => near(a) - near(b) || a.e.n.localeCompare(b.e.n, "zh"));
  if (!L.length) return '<p class="mut" style="margin-top:12px">别的考试还没有自己的资料。</p>';
  if (!hit.length) return '<p class="mut" style="margin-top:12px">没有搜到。换个考试名或者资料名试试。</p>';
  return hit.slice(0, 40).map((o) => `<div class="fl row sp"><div><b>${esc(o.lb)}</b> ${esc(o.n)}<br><span class="mut">${esc(o.e.n)}的${near(o) ? "" : `，也在${esc(x.a)}`}</span></div>${Dt.lent(o.id, x) ? `<span><span class="tag t4">已经拿过来了</span> ${btn("归还", "unlend", o.id, "lk")}</span>` : btn("借用", "lendit", o.id, "btn sm", `aria-label="把${esc(o.n)}拿过来用"`)}</div>`).join("") + (hit.length > 40 ? `<p class="mut" style="margin-top:10px">还有 ${hit.length - 40} 份没列出来，搜一下更快。</p>` : "");
};
/** 每份资料后面都能改名、删除 */
const ops = (k, id, n) => `<span class="ops">${btn("修改", "dedit", k + "," + id, "lk", `aria-label="修改${esc(n)}"`)}${btn("删除", "ddel", k + "," + id + "," + n, "lk", `aria-label="删除${esc(n)}"`)}</span>`;
const CHIPS = ["企业文化", "本地时政", "特色知识"];
/** 刚传的那一份：知识点能改叫什么、给谁用；卷子能改是押题卷还是真题 */
const upCard = (u) => {
  const x = X(), live = u.st === "ok" && !u.old, ask = u.st === "ask", edit = u.k === "k" && (ask || (live && u.src && !u.fix)), chips = edit ? [...new Set([...typesOf(x).filter((t) => !isP(t)).map(tn), ...CHIPS])].filter((c) => c !== u.lb && c !== "其他").slice(0, 6) : [];
  const who = (v, t) => btn(t, "usc", u.id + "," + v, "gh sm", `aria-pressed="${u.sc === v}"`);
  return `<div class="fl ${ask ? "ask" : ""}"><div class="row sp"><b>${esc(u.n)}</b>${u.st === "run" ? "" : `<span>${(u.src || u.pid) && u.st === "ok" && !u.fix ? btn("上传有误，删除", "upkill", u.id, "lk") + " " : ""}${btn("收起", "updel", u.id, "lk")}</span>`}</div><p class="mut" data-up-id="${u.id}">${u.st === "bad" ? "没收进来：" : ""}${esc(u.why)}</p>${edit ? `<p class="row"><span>叫什么</span><input data-ul="${u.id}" value="${esc(u.lb || "")}" maxlength="12" placeholder="比如 企业文化" aria-label="${esc(u.n)}叫什么">${chips.map((c) => btn(esc(c), "ulb", u.id + "," + c, "gh sm")).join("")}</p><p class="row"><span>给谁用</span>${who("o", "只给这个考试")}${who("c", "所有考试通用")}</p>` : ""}${ask ? `<p class="row">${btn("收进来", "usave", u.id, "btn sm", u.lb ? "" : "disabled")}${u.oldp ? "" : btn("此文件为试卷", "upaper", u.id, "lk")}</p>` : ""}${live && u.pid ? `<p class="row">认出来是<select data-ty="${u.id}" aria-label="卷子类型">${["yt", "zt"].map((t) => `<option value="${t}" ${u.k === t ? "selected" : ""}>${tn(t)}</option>`).join("")}<option value="k">不是卷子，是知识点</option></select><span class="mut">卷子只给这个考试用</span></p>` : ""}${u.src && kit().wait.some((w) => w.id === u.src) ? `<p class="row">${btn("确认无误并使用", "okdoc", u.src, "btn sm")}<a class="gh sm" href="/content/${esc(u.src)}" target="_blank">打开核对</a></p>` : ""}</div>`;
};

/* ---------- 5 选版式 ---------- */
/* 平板笔记顶上那一条界面有 4 种，平4、平7 固定一种 */
const TOPS = [["", "顶1 小笔栏"], ["A", "顶2 一行蓝色栏"], ["B", "顶3 浅色页签"], ["F", "顶4 完整界面"]];
const topName = (n = N()) => (/^H[1256]$/.test(n.sty) ? TOPS.find((t) => t[0] === (n.top || ""))[1] : "");
const topBar = () => `<div class="picbar"><div><b>平板笔记的顶部用哪种？</b><p class="mut">平1、平2、平5、平6 都能配这 4 种，点一下下面的样图就跟着变。平4、平7 固定一种。</p></div><div class="row">${TOPS.map(([k, t]) => btn(t, "top", k, "gh sm", `aria-pressed="${(N().top || "") === k}"`)).join("")}</div></div>`;
/* 考试特色这 3 种样式顶上的图：这个考试自己的标志、实景照片，在这里传、在这里删 */
const picBar = () => {
  const x = X(), ps = kit().photos, mine = ps.filter((p) => p.exam_id === x.id), city = ps.filter((p) => !p.exam_id && p.city && p.city === x.a);
  const st = mine.length ? `已经传了 ${mine.length} 张，做图时自动用上，一张图换一张。` : city.length ? `还没传，现在用的是${esc(x.a)}的地标照片。` : "还没传，顶上先空着。";
  return `<div class="picbar"><div><b>“考试特色”这 3 种，顶上放${esc(x.ex)}自己的图</b><p class="mut">标志、大楼、厂区、产品都行。${st}</p>${S.xpErr ? `<p class="bad">${esc(S.xpErr)}</p>` : ""}</div><div class="row">${mine.map((p) => `<span class="pic1 ${p.kind}"><img src="${esc(B.url(p.path))}" alt="">${btn("×", "xpdel", p.id, "gh sm", `aria-label="删掉这张${p.kind === "logo" ? "标志" : "照片"}"`)}</span>`).join("")}${S.xpBusy ? '<span class="mut">正在传…</span>' : `<label class="gh sm">传实景照片<input type="file" accept="image/jpeg,image/png,image/webp" data-xp="photo" hidden></label><label class="gh sm">传标志<input type="file" accept="image/jpeg,image/png,image/webp" data-xp="logo" hidden></label>`}</div></div>`;
};
const xpUp = async (file, kind) => {
  S.xpErr = ""; S.xpBusy = 1; draw();
  try { const im = await createImageBitmap(file).catch(() => { throw Error("这个文件不是图片，换一张"); }), f = new FormData(); f.set("file", file); f.set("exam", X().id); f.set("kind", kind); f.set("w", String(im.width)); f.set("h", String(im.height)); im.close(); await B.api("/api/wb/photos", { form: f }); await B.reload(); toast(kind === "logo" ? "标志传好了" : "照片传好了"); } catch (e) { S.xpErr = e.message || "没传上去，再试一次"; }
  S.xpBusy = 0; draw();
};
/* 这一篇用到的知识点资料里什么多（q 例题、f 公式、t 表格、i 图），照它把合适的样式排前面 */
const fitNow = () => { const n = N(), ks = lst().filter((k) => !isY(k)), rs = ks.length ? ks.map((k) => Dt.rowOf(k)).filter(Boolean) : typesOf().filter((t) => !isP(t) && cnt(t)).flatMap((t) => Dt.rows(t, X(), n.offs, n.chs)); return [...new Set(rs.flatMap((r) => [...(r.fit || "")]))].join(""); };
/** 这种样式配这篇的内容：1 合适，-1 容易空，0 都行。后面是原因。根据是验收里的数：空一截的图都出在横线纸、方格纸配公式表格图多的资料上 */
const fitOf = (c, fit = fitNow()) => (c === "H2" && fit.includes("q") ? [1, "这篇例题多，解析能写在页边"] : /[fti]/.test(fit) && /^(H1|H5)$/.test(c) ? [-1, "这篇公式、表格、图多，要对齐格线，容易空一截"] : [0, ""]);
const fitTag = (c) => { const [v, why] = fitOf(c); return v > 0 ? `<span class="tag t4" title="${why}">适合这篇</span>` : v < 0 ? `<span class="tag t2" title="${why}">这篇容易空一截</span>` : ""; };
const v3 = () => {
  const n = N(), k = hasK(), p = hasP(), l = lst(), f = S.cat, fit = fitNow(), byFit = (s, a) => (a === "sty" ? [...s].sort((x, y) => fitOf(y[0], fit)[0] - fitOf(x[0], fit)[0]) : s), sec = (L, cur, a) => L.map(([g, s]) => `<h3>${g}</h3>${g === "平板笔记" ? topBar() : g === "考试特色" ? picBar() : ""}<div class="grid">${byFit(s, a).map(([c, t]) => `<button data-a="${a}" data-v="${c}" aria-pressed="${c === cur}">${thumb(c)}<b>${t}</b>${usedTag(useSty(c)) || offTag(c) || (a === "sty" ? fitTag(c) : "")}</button>`).join("")}</div>`).join("");
  const cat = (L) => (L.some((g) => g[0] === f) ? L.filter((g) => g[0] === f) : L), chips = (L) => `<div class="row" style="margin:10px 0 16px">${btn("全部", "cat", "", "gh sm", `aria-pressed="${!L.some((g) => g[0] === f)}"`)}${L.map((g) => btn(`${g[0]} ${g[1].length}`, "cat", g[0], "gh sm", `aria-pressed="${g[0] === f}"`)).join("")}</div>`;
  const K = l.find((q) => !isY(q)), Y = l.find((q) => isY(q));
  return `<div class="sty"><div>${k ? `<div class="hd"><h2>${p ? "知识点用哪种样式？" : "用哪种样式？"}</h2><p>${typesOf().filter((t) => !isP(t) && cnt(t)).map((t) => esc(tn(t))).join("、")}都用这一种，整篇统一。下面就是你们的资料套上去的样子。</p></div>${chips(styList())}${sec(cat(styList()), n.sty, "sty")}` : ""}${p ? `<div class="hd"><h2>${k ? "卷子用哪种版式？" : "用哪种版式？"}</h2><p>${["yt", "zt"].filter((t) => cnt(t)).map(tn).join("、")}用这一种。考1 到 考4 的答案单独放在最后一张。</p></div>${chips(PAP)}${sec(cat(PAP), n.pap, "pap")}` : ""}</div><aside><h3>选好的样子</h3>${K ? `<div><span class="mut">${SN[n.sty]}${topName(n) && "，" + topName(n)}</span>${page(K, n, l, 1)}</div>` : ""}${Y ? `<div><span class="mut">${SN[n.pap]}</span>${page(Y, n, l, 1)}</div>` : ""}</aside></div>`;
};

/* ---------- 6 出图 ---------- */
const v4 = () => {
  const n = N(), one = typesOf().filter((t) => cnt(t) && cnt(t) * 3 > max(t)).map((t) => esc(tn(t)));
  return `<div class="hd"><h2>排好了 3 版，挑一版</h2><p>版式一样，内容不同，先抽同事没用过的。${one.length ? `${one.join("、")}的资料不多，三版会有重复。` : ""}点图可以放大。</p></div><div class="v3">${n.vers.map((l, v) => `<section class="ver ${v === n.v ? "on" : ""}"><div class="hd2"><h3>第 ${v + 1} 版</h3>${btn(v === n.v ? "已选这版" : "选这版", "ver", v, v === n.v ? "btn sm" : "gh sm")}</div><div class="th">${l.map((k, i) => `<button data-a="zoom" data-v="${v},${i}">${page(k, n, l, v === n.v)}<small>${esc(nm(k))}</small>${Dt.usedBy(k) && Dt.parts(k)[2][0] !== "A" ? `<span class="tag t2">${esc(Dt.usedBy(k))}用过</span>` : ""}</button>`).join("")}</div></section>`).join("")}</div>`;
};

/* ---------- 7 修改定稿 ---------- */
const v5 = () => (N().man && !S.cv ? MN.html() : lst().length ? '<div id="bd"></div>' : '<p class="mut">还没有次图。先到“选内容”里定几张。</p>');
const swapTo = () => {
  const n = N(), l = lst(), k = l[n.at]; if (!k) return null; const t = typeOf(k), seed = note().id + "s" + (S.sw || 0);
  if (!isY(k)) return Dt.take(t, X(), 1, seed, l.filter((q) => typeOf(q) === t), new Set([...n.vers.flat(), ...(S.skip || [])]), n.offs, n.chs)[0] || Dt.take(t, X(), 1, seed, l, new Set(), n.offs, n.chs)[0] || null;
  if (Dt.parts(k)[2][0] === "A") return null; const p = Dt.paperOf(k), s = Dt.takeY(p, 1, seed, Dt.starts(Dt.group(k, l)), new Set((S.skip || []).filter((q) => q.startsWith(`Y~${p.id}~`)).map((q) => +Dt.parts(q)[2])))[0]; return s ? `Y~${p.id}~${s}` : null;
};
/** 手写批注：选好版以后，只给这一版用到的题写。写过的全组共用，不重复花钱 */
let NS = null;
const notes = async (again) => {
  const n = N(), l = lst(), x = X(); if (n.pap[0] !== "a" || !can() || NS?.run) return; const Y = l.filter(isY); if (!Y.length || Y.some((k) => !Dt.pic(k, l, n, x))) return;
  const jobs = [], tryKey = JSON.stringify([Y, n.pap]); if (!again && NS?.k === tryKey) return; NS = { k: tryKey, run: 1, all: 0, ok: 0, err: "" };
  try { for (const k of again?.k ? [again.k] : Y) { const id = Dt.parts(k)[1], q = again?.k ? Dt.pic(k, l, n, x, 0).used : await Dt.noNotes(k, l, n, x); for (let i = 0; i < q.length; i += 5) jobs.push([id, q.slice(i, i + 5)]); } } catch (e) { NS.err = e.message; }
  NS.all = jobs.reduce((s, j) => s + j[1].length, 0); if (S.step === 7) Bd.side?.();
  for (const [id, q] of jobs) { try { NS.ok += await Dt.write(id, q, !!again?.k); } catch (e) { NS.err = e.message; break; } side(); }
  NS.run = 0; const kept = Y.filter((k) => n.sc[pkey(k, n)]).length; if (NS.ok && kept && !again?.k) toast(`批注写好了。有 ${kept} 张你已经改过，没有动它，点“恢复原样”就会带上批注`);
  if (S.step !== 7) return; const k = imgK(); if (NS.ok && isY(k) && !n.sc[pkey(k, n)]) draw(); else { $$(".strip [data-i]").forEach((b) => { const q = lst()[+b.dataset.i]; if (NS.ok && isY(q)) $(".pg", b).outerHTML = page(q); }); side(); }
};
const side = () => { const e = $("#ns"); if (e) e.innerHTML = nsTx(); };
const nsTx = () => (!NS || (!NS.all && !NS.err) ? "" : NS.run ? `正在写批注，${NS.ok} / ${NS.all} 道` : NS.err ? `批注没写成：${esc(NS.err)} ${btn("再试一次", "notes", "", "lk")}` : NS.ok < NS.all ? `有 ${NS.all - NS.ok} 道没写出来 ${btn("再试一次", "notes", "", "lk")}` : "批注写好了，看一遍再提交");
/** 发之前还差什么。[说明, 第几步, 第几张] */
const problems = () => {
  const n = N(), l = lst(), c = n.cov, out = [], w = covWords(); if (!l.length) out.push(["还没有次图", 4, 0]);
  if (!c) out.push(["首图还没做", 2, 0]);
  else if (!c.own) { if (c.type === "sp" && !c.d.sp.pic && (n.sc["cv:" + c.vid] || {}).els?.some((e) => /ph\.svg/.test(e.src || "")) !== false) out.push(["首图还没放自己拍的照片", 2, 0]); if (/考了\?次/.test(w)) out.push(["首图上还有“考了?次”，要照真题数过填上", 3, 0]); }
  if (n.pap[0] === "a") l.forEach((k, i) => isY(k) && !n.seen[pkey(k)] && out.push([`第 ${i + 1} 张的手写批注还没看过`, 7, i]));
  l.forEach((k, i) => Dt.err(k, l, n, X()) && out.push([`第 ${i + 1} 张没排出来`, 7, i])); return out;
};
/* ---------- 下载前自己查一遍（怎么查在 check.js）：只提醒，不拦着 ---------- */
const WN = new Map();
let wnJob = null, wnT = 0;
/** 查出来的毛病：[说明, 第几张]。只说查过的；改过还没重查的，下一次查会换掉 */
const wnOf = (i) => WN.get(pkey(lst()[i]))?.say || [];
const wnList = () => lst().flatMap((k, i) => wnOf(i).map((t) => [`第 ${i + 1} 张${t}`, i]));
/** 把记号补到已经画好的页面上，不整页重画，手上正改的东西不会断 */
const wnShow = () => {
  if (S.step !== 7 || !can()) return;
  document.querySelectorAll(".strip button[data-i]").forEach((b) => { const t = wnOf(+b.dataset.i).join("；"); b.classList.toggle("wn", !!t); b.title = t; });
  const p = $("#wn"), w = wnOf(N().at); if (p) p.textContent = w.length ? `这张${w.join("；")}。不改也能下载。` : "";
  $("#foot").innerHTML = foot();
};
/** 每张次图量一遍。量过又没改的不重量。all 是连还没排出来的也等它排好 */
const wnRun = (all) => (wnJob ||= (async () => {
  let again = 0;
  try {
    const n = N(), l = lst();
    for (const k of l) {
      const s = all ? await until(() => pgScene(k, n, l, 2) || Dt.err(k, l, n, X()), "").catch(() => null) : pgScene(k, n, l);
      if (!s || typeof s === "string") continue;
      const key = pkey(k, n), h = Ck.hash(JSON.stringify(s));
      if (WN.get(key)?.h === h) continue;
      const r = await Ck.scene(s), raw = isY(k) ? null : Dt.pic(k, l, n, X(), 0);
      if (r.cold) { again = 1; continue; }
      WN.set(key, { h, say: Ck.say({ ...r, gone: raw?.chk?.gone || 0, torn: raw?.chk?.torn || 0 }) });
    }
  } finally { wnJob = null; }
  wnShow(); if (again) wnLater();
})());
/** 等手停下来再查：正在拖、正在打字的时候不查 */
const wnLater = () => { clearTimeout(wnT); wnT = setTimeout(() => (window.requestIdleCallback || setTimeout)(() => S.step === 7 && wnRun()), 1200); };

/* ---------- 只能看的时候 ---------- */
const vro = () => { const n = N(), l = lst(); return `<div class="hd"><h2>现在做到这里</h2><p>点图可以放大。</p></div>${n.cov || l.length ? `<div class="whole">${n.cov ? `<button data-a="zoom" data-v="c">${covPic(n.cov)}</button>` : ""}${l.map((k, i) => `<button data-a="zoom" data-v="${n.v},${i}">${page(k)}</button>`).join("")}</div>` : '<p class="mut">还没开始做图。</p>'}`; };

/* ---------- 画 ---------- */
const sums = () => { const n = N(), x = X(), c = x ? total() : 0, v = n.cov, o = note(); return [x ? x.ex : "类目、考试、资料", v ? (v.own ? "自有图片" : Cover.TYPES[v.type][0]) : "七类首图", v && !v.own && v.vid ? Cover.name(v.vid) : "字号、颜色可调", c ? `次图 ${c} 张` : "", c && n.vers ? [hasK() && SN[n.sty], hasK() && topName(n), hasP() && SN[n.pap]].filter(Boolean).map((s) => s.split(" ")[0]).join(" + ") : "知识点、试卷各一种", n.vers ? `方案 ${n.v + 1}` : "三套方案", n.vers ? `共 ${lst().length + 1} 张` : isM(n) ? "核对文字，同步出图" : "在图片上直接修改", o?.title && n.far > 7 ? `标题 ${[...o.title].length} 字` : "自动生成初稿", o ? B.lane() : "提交后等待审核"]; };
const foot = () => {
  const n = N(), s = S.step; if (!can()) return "";
  if (s === 1) { const x = X(), c = x ? total() : 0, miss = x ? typesOf().filter((t) => wish(t) && !docs(t).length).map((t) => esc(tn(t))) : []; return `${btn(x && n.vers ? (isM(n) ? "进入编辑" : "进入图片编辑") : "一键出图", "one", "", "btn big")}<p>${x ? `<b>${esc(x.n)}</b>：将生成首图 1 张、次图 ${c} 张。${miss.length ? `${miss.join("、")}暂无资料，未计入。` : ""}${c ? "" : "请至少配置一份资料。"}` : S.q.trim() ? "将按所选类目的通用资料生成首图和次图，出图后可继续调整。" : "请选择类目并填写考试名称。"}</p>`; }
  const pr = s === 7 ? problems().filter((p) => p[1] === 7) : [], wn = s === 7 ? wnList() : [], one = isC() && ["yt", "zt"].some((t) => cnt(t) === 1), done = n.far >= 7 && total();
  const tip = { 2: n.cov.own ? "使用上传的图片作为首图。" : `当前选择：“${Cover.name(n.cov.vid)}”。`, 3: "首图可随时返回修改。", 5: one ? "试卷仅 1 张时无法附带答案，如需答案请增加到 2 张。" : "知识点和试卷各选一种样式，之后仍可更换。", 6: `当前选择：方案 ${n.v + 1}。`, 7: isM(n) && lst().length > MAX ? `现在共 ${lst().length} 张，一篇最多放 ${MAX} 张次图，请先调整张数。` : isM(n) && MN.flags().length ? `文字有 ${MN.flags().length} 处需要确认。不处理也可以继续。` : pr.length ? `${pr[0][0]}${pr.length > 1 ? `，共 ${pr.length} 处` : ""}。` : wn.length ? `${esc(wn[0][0])}${wn.length > 1 ? `，共 ${wn.length} 处需确认` : "，请确认"}。不处理也可下载。` : `首图 1 张，次图 ${lst().length} 张，尺寸均为 1242 × 1656。` }[s];
  const back = done ? btn(isM(n) ? "返回编辑" : "返回图片编辑", "step", 7, s === 2 ? "gh" : "btn") : btn("一键出图", "one", "", s === 2 ? "gh" : "btn");
  return s === 7 ? `${isM(n) && S.cv ? btn("返回文字编辑", "txt", "", "btn") : btn("资料配置", "step", 1)}<p>${tip}</p>${btn("完成，进入标题与正文", "step", 8, "btn", isM(n) && lst().length > MAX ? "disabled" : "")}` : `${btn("资料配置", "step", 1)}<p>${tip}</p>${s === 2 ? btn("使用此版本，进入修改", "step", 3, "btn") : ""}${back}`;
};
const nav = () => {
  const su = sums(), n = N(), ok = (i) => (i === 1 ? true : !note() ? false : !can() ? i > 8 : i > 7 ? i <= n.far + 1 && n.far >= 7 && !(isM(n) && lst().length > MAX) : !!total()), nameOf = (i) => (i === 7 && isM(n) ? "文字与图片" : NAMES[i - 1]), one = (i) => `<button data-a="step" data-v="${i}" ${S.step === i ? 'aria-current="step"' : ""} ${ok(i) ? "" : "disabled"}><b>${nameOf(i)}</b><small>${esc(su[i - 1])}</small></button>`;
  $("#steps").innerHTML = (isM(n) ? GROUPM : GROUP).map(([g, l]) => `<div class="${g === "可选调整" ? "opt" : ""}"><h2>${g}</h2><div class="g">${l.map(one).join("")}</div></div>`).join("");
  const c = $("#steps [aria-current]"), h = $("#steps"); if (c && h.scrollWidth > h.clientWidth) h.scrollLeft = c.offsetLeft - 40;
};
const draw = () => {
  PEND.clear(); if (!note()) S.step = 1;
  if (can() && note()) { if (S.step > 1) covOk(); if (S.step > 4) fit(); }
  /* 在开始页点了“一键出图”才建的笔记：打开以后接着出图 */ if (note() && can() && S.step === 1 && oneWait()) return void oneClick();
  nav(); document.body.classList.toggle("mini", S.step > 7); B.size?.();
  if (S.step > 7) { document.body.classList.remove("bdon"); $("#main").innerHTML = ""; $("#foot").innerHTML = ""; save(); return; }
  const sc = $(".strip"), sl = sc && [sc.scrollLeft, sc.scrollTop], on = can() ? edOn() : false;
  if (S.step === 7 && isM() && can() && !S.cv) MN.leave();
  $("#main").innerHTML = can() ? [v1, vc1, vc2, v1, v3, v4, v5][S.step - 1]() : vro(); $("#foot").innerHTML = foot();
  if (sl && $(".strip")) [$(".strip").scrollLeft, $(".strip").scrollTop] = sl;
  Cover.fit(); const mn = S.step === 7 && can() && !!N().man && !S.cv; document.body.classList.toggle("bdon", on || mn); if (on) board(); if (mn) MN.mount(); if (S.step === 7) notes();
  if (S.step === 7 && can() && !mn) { wnShow(); wnLater(); }
  save();
};
/** 换步骤：地址栏由外面管，外面换好了会叫 Flow.show */
const go = (s) => { const n = N(); n.far = Math.max(n.far, s); saveNow(); B.go(s); };
const show = (s) => { s = Math.max(1, Math.min(9, s)); const n = N(); if (!note()) s = 1; else if (can()) { /* 第 4 步并进了第 1 步；有资料就能去出图和各项调整，标题正文要先出过图 */ if (s === 4) s = 1; if (s > 7 && n.far < 7) s = 7; else if (s === 9 && n.far < 8) s = 8; if (s > 1 && !total() && !N().man?.secs.length) s = 1; if (s === 6 && isM()) s = 7; } if (S.step !== s) { S.step = s; S.cv = 0; if (note() && can()) n.far = Math.max(n.far, s); Bd.clear(); past = []; fut = []; Sp.step(s, () => !Dt.busy() && !$(".pg.ld"), () => lst().length); } draw(); scrollTo(0, 0); return s; };

/* ---------- 改图：首图、次图共用一块画布，画布本身在 board.js ---------- */
const edOn = () => S.step === 3 || (S.step === 7 && lst().length > 0 && !(isM() && !S.cv)), onCov = () => S.step === 3, imgK = () => lst()[N().at];
const natOf = (v) => new Promise((ok) => { const m = new Image(); m.onload = () => { Tu.nat(v); setTimeout(() => ok([m.naturalWidth, m.naturalHeight]), 0); }; m.onerror = () => ok([4, 3]); m.src = Tu.url(v); });
const go2 = (a, b) => { if (!a.length) return; const now = JSON.stringify(N()); let s; do s = a.pop(); while (s === now && a.length); if (s === now) return; b.push(now); const far = N().far; n0 = JSON.parse(s); n0.far = far; if (MN.on()) return void MN.refresh(); MN.stale(); draw(); };
const strip = () => {
  const n = N(); if (onCov()) { const c = n.cov; return `<h3>${c.own ? "你传的图" : "换一版"}</h3><div class="strip" aria-label="几个版本">${c.own ? "" : [...new Set([c.vid, ...Cover.vers(c)])].map((v) => `<button data-a="cver" data-v="${v}" ${v === c.vid ? 'aria-current="true"' : ""}>${covPic(c, v)}<small>${Cover.name(v)}</small></button>`).join("")}</div>`; }
  return `<h3>本篇图片</h3><div class="strip" aria-label="这篇的图"><button data-a="step" data-v="3" aria-label="去改首图">${covPic(n.cov)}<small>首图</small></button>${lst().map((q, i) => `<button draggable="true" data-i="${i}" data-a="at" data-v="${i}" ${i === n.at ? 'aria-current="true"' : ""}>${page(q)}<small>${i + 1}. ${esc(nm(q))}</small></button>`).join("")}</div>`;
};
/* 知识点的四种排版。同一份资料在这一篇里的几张是接着排的，所以一起换 */
const LAYS = [["E", "宽松", "单栏大字、行距宽松，整页文字在一个文本框内，可直接编辑"], ["A", "讲义", "一段一行，表格通栏，最接近原文件"], ["B", "紧凑", "小标题与正文同行，容量最大"], ["C", "双栏", "左右两栏，大表格通栏"], ["D", "左标题右正文", "小标题在左侧一列"]];
const KINDS = [["q", "选择题", "仅保留题干和选项，正确选项标红，不含解析"], ["k", "考点", "仅保留知识点，不含题目"], ["a", "原文", "按原文件内容依次排版"]];
const layBar = (k) => {
  const r = !isY(k) && Dt.rowOf(k); if (!r) return ""; const n = N(), cur = Dt.layOf(k, n) || "B", s = Dt.pic(k, lst(), n, X(), 0), F = r.mode === "F";
  /* 时政的速记和题目只有宽松和原来的排法两种 */ const L = F ? LAYS : [LAYS[0], ["B", "标准", "原有的速记、题目排版"]];
  const lay = `<h4 class="tnh">排版方式</h4><div class="row" role="group" aria-label="排版方式">${L.map(([c, t, d]) => btn(t, "lay", c, "gh sm", `aria-pressed="${c === cur}" title="${d}"`)).join("")}</div><p class="mut">${esc(L.find((x) => x[0] === cur)?.[2] || "")}。《${esc(r.name)}》在本篇中的图片统一更换，已修改的文字会保留。</p>`;
  const kind = F && s?.has?.q && s.has.k ? `<h4 class="tnh">内容类型</h4><div class="row" role="group" aria-label="内容类型">${KINDS.map(([c, t, d]) => btn(t, "kind", c, "gh sm", `aria-pressed="${c === s.kind}" title="${d}"`)).join("")}</div><p class="mut">${esc(KINDS.find((x) => x[0] === s.kind)?.[2] || "")}。</p>` : "";
  const num = F ? `<h4 class="tnh">题目序号</h4><div class="row" role="group" aria-label="题目序号">${btn("重新编号", "qno", "", "gh sm", `aria-pressed="${n.num !== "keep"}" title="每张图片的题目从 1 开始编号"`)}${btn("沿用原序号", "qno", "keep", "gh sm", `aria-pressed="${n.num === "keep"}" title="保留原文件中的题号"`)}</div>` : "";
  return lay + kind + num;
};
/* 整篇一起改：标题里资料名后面跟的字、重点字的颜色。改一处，这篇的知识点图都重新排，改过的字跟着走 */
const TS = ["重点", "必背", "考点", "速记", ""], KC = [["", "跟随样式"], ["#d0312d", "红"], ["#2563c9", "蓝"], ["#e8590c", "橙"], ["#2f9e44", "绿"], ["#7048e8", "紫"]];
const tuneBar = (k) => {
  if (isY(k)) return ""; const t = N().tune || {}, ts = t.ts ?? "重点", r = Dt.rowOf(k), can = r && /重点$/.test(r.short);
  return `<h4 class="tnh">全篇统一设置</h4>${can ? `<div class="row" role="group" aria-label="标题后面跟的字"><span class="mut">标题</span>${TS.map((s) => btn(s || "不添加", "tts", s, "gh sm", `aria-pressed="${s === ts}"`)).join("")}<input class="tsi" data-tts maxlength="6" aria-label="标题后面跟别的字" placeholder="自定义" value="${TS.includes(ts) ? "" : esc(ts)}"></div>` : ""}<div class="row" role="group" aria-label="重点字的颜色"><span class="mut">重点文字</span>${KC.map(([c, n]) => `<button class="gh sm kc" data-a="tk" data-v="${c}" aria-pressed="${c === (t.k || "")}" aria-label="重点字用${n}">${c ? `<i style="background:${c}"></i>` : ""}${c ? "" : n}</button>`).join("")}</div><p class="mut">应用于本篇全部知识点图片，试卷不受影响。</p>`;
};
const setTune = (o, say) => { const n = N(); keep(); n.tune = { ...(n.tune || {}), ...o }; if (n.tune.ts === "重点") delete n.tune.ts; if (!n.tune.k) delete n.tune.k; draw(); toast(say); };
const extra = () => {
  const n = N(); if (onCov()) return `<div class="row">${n.cov.own ? btn("返回选择版式", "ownx", "", "gh sm") : btn("修改文案与类型", "step", 2, "gh sm")}</div><p class="mut">${n.cov.own ? "原图中的文字无法修改，可在图片上添加文字。" : "可在左侧切换版本，各版本的修改分别保留，文字随之同步。"}</p>`;
  const l = lst(), k = imgK(), lost = pgScene(k)?.lost, a = isY(k) && n.pap[0] === "a";
  if (Dt.isD(k)) return `<div class="row">${btn("返回文字编辑", "txt", "", "btn sm")}${btn("更换外观", "step", 5, "gh sm")}${btn("下载本页", "down", "", "gh sm")}</div><p class="mut">改错字、增减内容请返回文字编辑，图会跟着更新。在这里适合调整位置、颜色，或者添加图案。</p>${pgScene(k)?.mv ? `<p class="mut"><b>左侧文字在这张图修改之后又有变动，图上已换成新文字，请检查位置。</b></p>` : ""}${tuneBar(k)}${lost ? `<p class="mut">有 ${lost} 处在图上改过的文字，新内容里已经没有。</p>` : ""}<p id="wn" role="status"></p>`;
  return `${isM(n) ? `<div class="row">${btn("返回文字编辑", "txt", "", "btn sm")}</div>` : ""}${a ? `<label class="ck"><input type="checkbox" data-seen="${esc(pkey(k))}" ${n.seen[pkey(k)] ? "checked" : ""}>已核对本页批注</label><p class="mut" id="ns">${nsTx()}</p>${NS?.run ? "" : `<div class="row">${btn("重新生成本页批注", "renote", "", "gh sm")}</div>`}` : ""}<div class="row">${btn("更换内容", "swap", "", "gh sm", isY(k) && Dt.parts(k)[2][0] === "A" ? "disabled" : "")}${btn("前移", "mv", -1, "gh sm", n.at ? "" : "disabled")}${btn("后移", "mv", 1, "gh sm", n.at < l.length - 1 ? "" : "disabled")}${btn("删除本页", "del", "", "gh sm", l.length > 1 ? "" : "disabled")}</div><div class="row">${btn("更换样式", "step", 5, "gh sm")}${btn("调整资料", "step", 4, "gh sm")}${btn("下载本页", "down", "", "gh sm")}</div>${layBar(k)}${tuneBar(k)}${lost ? `<p class="mut">更换排版后有 ${lost} 处文字修改未能定位，换回原排版即可恢复。</p>` : ""}<p id="wn" role="status"></p>`;
};
/** 首图里跟着文案走的字，改了要写回文案，换一版还在 */
const textBack = (e, q, o, t) => {
  const n = N(); if (onCov()) { const c = n.cov; if (c.own) return; const V = Bd.V; if (q.k) Cover.set(c, q.k, t); else for (const z of q.ks || []) Cover.set(c, z.k, t.slice(z.p[0], z.p[1])); V.src = hashOf(c, ckey(c)); return; }
  if (e.add) return; const K = imgK(), L = (n.ed[K] ||= []), id = e.id + (q === e ? "" : ":" + e.cells.flat().indexOf(q)), x = L.find((z) => z.id === id); if (x) { x.t = t; if (x.t === x.o) L.splice(L.indexOf(x), 1); } else L.push({ id, o, t });
};
const hooks = () => {
  const cov = onCov(), n = N(), c = n.cov, k = cov ? "cv:" + ckey(c) : pkey(imgK()), dense = /^(bw|zl)$/.test(c.type);
  return {
    title: cov ? `首图：${c.own ? "自有图片" : esc(Cover.name(c.vid))}` : `第 ${n.at + 1} 张：${esc(nm(imgK()))}`, t1: cov ? "首图" : "本页", flow: !cov || dense, toast, keep: () => { keep(); Bd.btns(); }, can: () => [past.length, fut.length], undo: () => go2(past, fut), redo: () => go2(fut, past),
    save: (s) => { const m = N(); if (!m.sc[k] && !cov) delete m.seen[k]; m.sc[k] = s; save(); }, edited: () => !!N().sc[k], reset: () => { const m = N(); delete m.sc[k]; if (cov) { delete c.ed[ckey(c)]; delete c.add[ckey(c)]; } else delete m.ed[imgK()]; draw(); toast("恢复好了，点撤销能找回来"); },
    text: textBack, pages: strip, extra, wait: () => (cov ? covPic(c) : page(imgK(), n, lst(), 1)), nat: natOf, pool: (d) => "@" + poolIn(d), read: async (f) => "@" + poolIn(await Tu.read(f)),
    thumb: () => { const x = $('#bdf .strip [aria-current="true"] .pg'); if (x) x.outerHTML = cov ? covPic(N().cov) : page(imgK()); }, flew: () => Cover.fit($("#bdf")),
    pic: !cov || c.own ? null : (e, v) => { const d = c.d[c.type]; if (e.bk && c.type === "gg") d.photo = v; else if ((e.bk && c.type === "sp") || e.k === "pic" || e.k === "logo") { d.pic = v; if (c.type === "qa") d.nologo = 0; } else return; Bd.V.src = hashOf(c, ckey(c)); },
    banner: cov ? null : (e) => bannerOf(Bd.V)?.id === e.id,
    every: cov ? null : (w, x) => { keep(); const m = N(); if (w === "bg") { m.pgx = x ? Sc.clone(x) : undefined; for (const [q, s] of Object.entries(m.sc)) if (!q.startsWith("cv:")) { if (x) s.bg.x = Sc.clone(x); else delete s.bg.x; } } else { const p = Object.fromEntries(["src", "cz", "cx", "cy", "x", "y", "w", "h", "fx", "fy", "op", "bw", "bc", "r", "sp", ...Tu.TK].filter((z) => x[z] !== undefined).map((z) => [z, x[z]])); (m.phx ||= {})[m.sty] = p; for (const [q, s] of Object.entries(m.sc)) if (q.endsWith("@" + m.sty)) { const b = bannerOf(s, m); if (b) Object.assign(b, p); } } draw(); toast("这篇的次图都换好了，点撤销能退回去"); },
  };
};
const board = () => { const h = $("#bd"); if (!h) return; const cov = onCov(), k = cov ? "cv:" + ckey(N().cov) : pkey(imgK()); Bd.mount(h, k, hooks(), cov ? covScene(N().cov) : pgScene(imgK(), N(), lst(), 2)); };
const fontIn = (f) => { const t = setTimeout(() => toast("正在下载这个字体，第一次用要等一下"), 500), x = (Bd.V?.els || []).map((e) => e.tx || "").join("").slice(0, 600) || "字"; Promise.all([400, 900].map((w) => document.fonts.load(`${w} 20px ${Cover.FF[f]}`, x))).catch(() => toast("这个字体没有下载下来，检查一下主机的网络，再选一次")).then(() => { clearTimeout(t); if (Bd.on) Bd.re(); }); };
/* 字体列表用的几个按钮 */
const ACT = { fdel: async (v) => { if (JSON.stringify(N()).includes(`"${v}"`)) return toast("这个字体还在用，先换成别的字体再删"); await Zt.del(v); Bd.side(); toast("字体删掉了"); }, fopen: () => { Bd.fo = !Bd.fo; Bd.side(); }, fg: (v) => { Bd.fg = v; Bd.side(); const l = $(".fpl"); if (l) l.scrollTop = 0; }, ff: (v) => { Zt.use(v); Bd.font(v); fontIn(v); }, fall: () => { const f = Bd.fontAll(); if (f) { fontIn(f); toast("整张都换成这个字体了，不满意点撤销"); } } };
const dlg = (h) => { const d = $("#dlg"); d.innerHTML = h; if (!d.open) d.showModal(); };

/* ---------- 换考试 ---------- */
/** 图上写的考试名跟着换：没动过的重新写，动过的只换名字 */
const reEx = (was, x, other) => {
  const n = N(), sw = (o) => (was && was !== x.ex ? JSON.parse(JSON.stringify(o).split(JSON.stringify(was).slice(1, -1)).join(JSON.stringify(x.ex).slice(1, -1))) : o); if (n.cov && (was !== x.ex || other)) { Cover.reExam(n.cov, x.ex, x.a); n.cov.fh = ""; if (!n.cov.own && useCov(n.cov.vid)) n.cov.vid = ""; }
  if (other) { n.vers = null; delete n.man; MN.reset(); n.at = 0; n.ed = {}; n.seen = {}; n.phx = undefined; n.sc = sw(Object.fromEntries(Object.entries(n.sc).filter(([k]) => k.startsWith("cv:")))); n.far = Math.min(n.far, 4); } else n.sc = sw(n.sc); n.ex = x.ex;
};
let picking = 0;
const chooseExam = async (id) => {
  if (picking) return; const o = note(); S.qOn = 0; if (o && o.exam_id === id) return draw(); picking = 1; toast(o ? "正在切换考试" : "正在新建笔记");
  try { if (!o) return await B.create(id); const was = N().ex; saveNow(); await B.exam(id); Cover.setInfo(note().facts); reEx(was, X(), true); { const n = N(), la = note().last; n.pick = la ? { ...la.pick } : Object.fromEntries(Object.entries(n.pick).filter(([t]) => t[0] === "c")); n.offs = la ? { ...la.offs } : {}; } S.q = ""; S.area = null; $("#toast").hidden = true; draw(); } catch (e) { toast(e.message); } finally { picking = 0; }
};
/** 没有这个考试就先建。类目用开始页上选的，没选照考试名认 */
const makeExam = async (name) => { const had = sameEx(name); if (had) return had.id; const a = ($("#area")?.value ?? S.area ?? areaOf(name)).trim().replace(/^全国$/, ""), c = catNow(); const { id } = await B.api("/api/wb/exams", { json: { name, city: a, ...(c && { cat_id: c }) } }); await B.reload(); return id; };
/* 一键出图：首图用默认的一版，样式自动挑，内容照默认张数排三套，直接到图片编辑。还没建笔记的先建，建好打开时接着做 */
const ONE = "wb-one", oneWait = () => { try { const v = sessionStorage.getItem(ONE); if (v && v === note()?.exam_id && !note().spec?.vers) { sessionStorage.removeItem(ONE); return true; } if (v && note()) sessionStorage.removeItem(ONE); } catch {} return false; };
const oneClick = () => {
  const n = N(); if (!X()) return; if (S.load) return toast("文件读取中，请稍候再出图");
  if (!total()) { toast(typesOf().some((t) => docs(t).length) ? "请至少为一类资料设置出图张数" : "暂无可用资料，请先上传资料"); return draw(); }
  /* 默认张数加起来超过小红书的上限，从多的那一类往下减 */ for (let i = 0; total() > MAX && i < 60; i++) { const t = typesOf().filter((q) => cnt(q) > 1).sort((a, b) => cnt(b) - cnt(a))[0]; if (!t) break; n.pick[t] = cnt(t) - 1; }
  for (const t of typesOf().reverse()) if (total() > MAX && cnt(t)) n.pick[t] = 0;
  covOk(); n.far = Math.max(n.far, 7); go(7);
};
/* ---------- 传资料 ---------- */
let LEFT = []; // 只有题目、或者只有答案的卷子，等另一半
const upSet = (u, o) => { Object.assign(u, o); if (S.step === 1) draw(); };
const uType = (u) => (u.k === "k" ? u.sc + ":" + u.lb : u.k), took = (t) => { const n = N(); if (!wish(t)) n.pick[t] = 1; };
/* PDF 只有一套读法（和素材库、收进内容库是同一套）：贴成图的字、扫描件、两栏都在里面认，读一次后面接着用 */
const linesOf = async (u, say) => { if (u.lines) return u.lines; if (/\.docx$/i.test(u.f.name)) { u.word = await B.readWord(u.f); return (u.lines = u.word.lines); } if (/\.doc$/i.test(u.f.name)) throw Error("这是老格式的 .doc，在 Word 里另存为 .docx 再传"); if (!/\.pdf$/i.test(u.f.name) && u.f.type !== "application/pdf") throw Error("只认 PDF 和 Word（.docx）"); return (u.lines = await B.pdfLines(u.f, say)); };
/** 知识点：读字、分段，存进内容库 */
const saveSrc = async (u) => {
  const x = X(), name = u.n.replace(/\.(pdf|docx)$/i, "").slice(0, 60), more = { label: u.lb, exam_id: u.sc === "o" ? x.id : "", ...(u.sc !== "o" && x.cat && { cats: [x.cat] }) }, say = (t) => { if (u.why !== t) { u.why = t; const e = $(`[data-up-id="${u.id}"]`); if (e) e.textContent = t; else if (S.step === 1) draw(); } };
  const r = u.word || /\.docx$/i.test(u.n) ? await B.saveWord(u.word || (u.word = await B.readWord(u.f)), name, more) : await B.savePdf(u.f, name, say, more); u.src = r.id; u.old = 0; u.fix = 0; let pre = r.again ? "用新的读法重新读了，旧的那份已经换掉。" : r.kept ? "用新的读法重新读了。旧的那份你们改过字，先留着，不要了就删掉。" : "";
  /* 以前传过的不动它原来的名字和归属。是别的考试的，就拿过来用 */
  if (r.existed) { u.fix = 1; pre = "以前传过，直接用那份。"; if (r.exam_id && r.exam_id !== x.id) { await B.api("/api/wb/lends", { json: { exam_id: x.id, ref: r.id, on: true } }); pre = `${exName(r.exam_id)}传过这份，直接拿过来用了。`; } }
  await B.reload(); let s = (await B.api("/api/sources")).sources.find((q) => q.id === r.id);
  /* 以前当卷子收的那份，没有起过名字：用这次填的 */
  if (s && r.existed && !s.label && u.lb) { await B.api("/api/sources/" + r.id, { method: "PATCH", json: more }); await B.reload(); s = { ...s, ...more }; }
  if (s && (r.existed || r.again || r.kept)) { u.lb = s.label; u.sc = s.exam_id ? "o" : "c"; }
  u.st = "ok"; u.ask = 0; u.why = `${pre}${u.sc === "c" ? "所有考试通用" : "只给这个考试"}，叫“${u.lb}”。大约能出 ${s?.cards ?? "几"} 张图${s?.warns ? `，有 ${s.warns} 处要留意` : ""}${u.word?.skip ? `，里面有 ${u.word.skip} 处公式或图片没有收进来` : ""}。`; took(uType(u));
  if (u.oldp) { const id = u.oldp; u.oldp = ""; await B.api("/api/wb/papers/" + id, { method: "DELETE" }).then(() => { Dt.forget(id); return B.reload(); }, () => {}); }
};
/** 卷子：题目和答案分开传的，自动配成一份 */
const savePapers = async (list) => {
  const { readKind, pairUp } = await import("/flow/yati/paper.js"), fresh = list.map((u) => ({ ...readKind(u.n, u.lines), u })); for (const f of fresh) if (!f.kind) Object.assign(f.u, { st: "bad", why: "没有认出题目。每道题要有题号和 A、B、C、D 四个选项" });
  const L = [...LEFT.filter((f) => !fresh.some((g) => g.name === f.name)), ...fresh.filter((f) => f.kind)], { sets, left, notes: say } = pairUp(L); LEFT = left;
  for (const s of sets) {
    const us = L.filter((f) => s.from.includes(f.name)).map((f) => f.u), t = us[0].k;
    try {
      const name = us[0].n.replace(/\.\w+$/, "").slice(0, 60); let r = null, all = s.qs.length, g = s.qs.filter((q) => !q.skip).length;
      /* 一个文件就是整份卷子的：和知识点一样存进内容库再收成卷子，题里的图、材料里的图表才留得住。题目和答案分两个文件传的还是老办法，带图的题用不了 */
      if (us.length === 1 && us[0].sure) {
        const u = us[0], say = (w) => { u.why = w; const e = $(`[data-up-id="${u.id}"]`); if (e) e.textContent = w; }, k = await B.savePaper(u.word || u.f, name, say, t);
        if (typeof k.paper === "object") { r = k.paper; all = r.all; g = r.good; } else if (k.fresh) await B.api("/api/sources/" + k.src, { method: "DELETE" }).catch(() => {});
      }
      r ||= await B.api("/api/wb/papers", { json: { title: name, kind: t, exam_id: X().id, qs: s.qs } }); Dt.forget(r.id);
      for (const u of us) Object.assign(u, { st: "ok", ask: 0, pid: r.id, why: `${r.existed ? "以前传过，直接用那份。" : ""}认出 ${all} 道题，能用 ${g} 道${g < all ? "，其余读不全或者图没留住，不会抽到" : ""}${us.length > 1 ? "。题目和答案已经配好" : ""}。` }); took(t);
    }
    catch (e) { for (const u of us) Object.assign(u, { st: "bad", why: e.message }); }
  }
  for (const f of left) Object.assign(f.u, { st: "half", why: f.kind === "q" ? "只有题目，没找到答案。把答案那份也传上来，会自动配好" : "只有答案，没找到题目。把题目那份也传上来，会自动配好" });
  for (const f of fresh) if (f.u.st === "run") Object.assign(f.u, { st: "ok", old: 1, why: say.find((t) => t.includes(f.name)) || "和另一份是同一套，用了带答案的那份" }); await B.reload();
};
let upLine = Promise.resolve();
const readAll = (fs, hint) => {
  if (!X()?.id && hint) return toast("先选好考试"); S.load += fs.length; draw();
  const us = fs.map((f) => ({ id: "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), n: f.name, f, st: "run", why: "正在读" })); S.up.unshift(...us);
  return (upLine = upLine.then(async () => {
    const P = []; B.busy(true);
    for (const u of us) {
      try {
        upSet(u, { why: "正在读" }); const lines = await linesOf(u, (t) => { u.why = t; const e = $(`[data-up-id="${u.id}"]`); if (e) e.textContent = t; }), g = Reader.guess(lines), s = u.n + lines.slice(0, 6).join("");
        if (g.scan) throw Error("没有读到文字，看图也没认出来。换一份清楚一点的");
        const hp = isP(hint) ? hint : "", hs = hint && !hp ? hint[0] : "", hl = hint && !hp ? hint.slice(2) : ""; u.why = g.why;
        /* 内容是卷子的按卷子收，卷子只给这个考试 */
        if ((g.k === "押题卷" && g.sure) || (hp && !g.sure)) { u.sure = g.k === "押题卷" && g.sure; u.k = hp || (/真题|回忆/.test(s) ? "zt" : "yt"); if (hint && !hp) toast(`看内容是一份卷子，先按${tn(u.k)}收，不对可以改`); P.push(u); continue; }
        /* 知识点：名字先看你点的是哪一行，再看文件名，再看内容 */
        const have = typesOf(X()).filter((t) => !isP(t)), inName = [...new Set([...have.map(tn), ...CHIPS, "省情", "市情", "区情"])].sort((a, b) => b.length - a.length).find((c) => u.n.includes(c)), byText = !g.sure ? "" : g.k === "省情市情" ? (/省情/.test(s) ? "省情" : "市情") : ["公基", "行测", "时政"].includes(g.k) ? g.k : "";
        u.k = "k"; u.lb = hl || inName || byText; u.sc = hs || (have.includes("c:" + u.lb) ? "c" : have.includes("o:" + u.lb) ? "o" : ["公基", "行测", "时政"].includes(u.lb) ? "c" : "o");
        if (hp) toast("这份不像卷子，按知识点收，起个名字就行");
        if (!u.lb || hp) { upSet(u, { st: "ask", ask: 1, why: `${g.why}。起个名字再收进来` }); continue; }
        await saveSrc(u);
      } catch (e) { upSet(u, { st: "bad", why: e.message || "这份打不开" }); }
    }
    if (P.length) await savePapers(P).catch((e) => P.forEach((u) => u.st === "run" && Object.assign(u, { st: "bad", why: e.message })));
  }).finally(() => { S.load -= fs.length; if (!S.load) B.busy(false); if (S.step === 1) draw(); }));
};
/** 卷子认错了，人来改 */
const reType = (u, t) => {
  if (!t || t === u.k || !u.pid) return;
  if (t === "k") { Object.assign(u, { k: "k", st: "ask", ask: 1, oldp: u.pid, pid: "", lb: "", sc: "o", why: "起个名字再收进来，原来那份卷子会删掉" }); return draw(); }
  S.load++; Object.assign(u, { k: t, st: "run", why: "正在改" }); draw();
  upLine = upLine.then(async () => { try { await B.api("/api/wb/papers/" + u.pid, { method: "PATCH", json: { kind: t } }); await B.reload(); took(t); Object.assign(u, { st: "ok", why: `改成${tn(t)}了。` }); } catch (e) { Object.assign(u, { st: "bad", why: e.message }); } }).finally(() => { S.load--; draw(); });
};
/** 刚传的那份改名字、改给谁用 */
const patchU = async (u, json) => { try { await B.api("/api/sources/" + u.src, { method: "PATCH", json }); await B.reload(); took(uType(u)); u.why = `改好了：${u.sc === "c" ? "所有考试通用" : "只给这个考试"}，叫“${u.lb}”。`; } catch (e) { toast(e.message); } draw(); };
const later = (u, f) => { S.load++; Object.assign(u, { st: "run", ask: 0, why: "正在收" }); draw(); upLine = upLine.then(f).catch((e) => Object.assign(u, { st: "bad", why: e.message || "没有收进来" })).finally(() => { S.load--; draw(); }); };

const A = {
  step: (v) => { v = +v; const n = N(); if (v > 7 && S.step < 8) { const l = problems(); if (l.length && !S.pass) return dlg(`<h2>以下内容尚未完成</h2><ul>${l.map((p) => `<li>${esc(p[0])}</li>`).join("")}</ul><p class="mut">可先填写标题与正文，提交前处理即可。</p><p class="row" style="margin-top:14px">${btn("立即处理", "fixp", "", "btn")}${btn("先填写标题与正文", "passp", v)}</p>`); } if (v <= 7 ? v === 1 || total() : n.far >= 7 && v <= n.far + 1) go(v); },
  fixp: () => { const p = problems()[0]; $("#dlg").close(); if (!p) return; N().at = p[2]; if (p[1] === S.step) draw(); else go(p[1]); }, passp: (v) => { $("#dlg").close(); go(+v); },
  exam: chooseExam,
  newexam: async () => { const name = S.q.trim(); if (picking || !name) return; picking = 1; try { const id = await makeExam(name); picking = 0; await chooseExam(id); } catch (e) { toast(e.message); } finally { picking = 0; } },
  one: async () => {
    if (note()) { if (S.step === 1 && S.qOn && S.q.trim() && S.q.trim() !== X()?.n) return toast("考试名称已修改，请先确认切换或新建考试"); return N().vers && N().far >= 7 ? go(7) : oneClick(); }
    const name = S.q.trim(); if (!name) { toast("请先填写考试名称"); return $("#q")?.focus(); } if (picking) return; picking = 1;
    try { const id = await makeExam(name); try { sessionStorage.setItem(ONE, id); } catch {} picking = 0; await chooseExam(id); } catch (e) { toast(e.message); } finally { picking = 0; }
  },
  kcat: async (v) => { const x = X(); if (!x) { S.kc = v; return draw(); } if (x.cat === v) return; try { await B.api("/api/wb/exams/" + x.id, { method: "PATCH", json: { cat_id: v } }); await B.reload(); if (N().vers) fit(); draw(); toast(`已将“${x.n}”调整到“${catNm(v)}”类目`); } catch (e) { toast(e.message); } },
  kadd: () => dlg(`<h2>新增类目</h2><form method="dialog" data-kform><input id="kname" maxlength="12" placeholder="类目名称，例如 军队文职" aria-label="类目名称" style="margin-top:12px"><p class="row" style="margin-top:16px">${btn("保存", "ksave", "", "btn")}${btn("取消", "close")}</p></form>`),
  ksave: async () => { const name = ($("#kname")?.value || "").trim(); if (!name) return toast("请填写类目名称"); try { const { id } = await B.api("/api/wb/cats", { json: { name } }); await B.reload(); $("#dlg").close(); await A.kcat(id); if (!X()) draw(); } catch (e) { toast(e.message); } },
  /** 总张数：照现在各份的比例分 */
  allp: (v) => { const n = N(), T = typesOf().filter((t) => docs(t).length), on = T.some((t) => cnt(t)) ? T.filter((t) => cnt(t)) : T.slice(0, 2), sum = on.reduce((s, t) => s + (cnt(t) || 1), 0) || 1; let left = +v; on.forEach((t) => { const c = Math.min(max(t), Math.max(1, Math.round(((cnt(t) || 1) / sum) * v))); n.pick[t] = Math.min(c, left); left -= n.pick[t]; }); for (let i = 0; left > 0 && i < 60; i++) { const t = [...on].sort((a, b) => n.pick[a] - n.pick[b]).find((q) => !isP(q) && n.pick[q] < max(q)) || on.find((q) => n.pick[q] < max(q)); if (!t) break; n.pick[t]++; left--; } draw(); if (left > 0) toast(`资料内容只够 ${v - left} 张`); },
  num: (v) => { const [t, d] = v.split(","); N().pick[t] = Math.min(max(t), Math.max(0, cnt(t) + +d)); draw(); $(`[data-a=num][data-v="${v}"]`)?.focus(); },
  /** 以前传的资料换成新读法：用存着的内容重读，不用再找文件。一份一份来 */
  renew: (id) => {
    if (RENEW.has(id)) return; const say = (t) => { RENEW.set(id, t); const e = $(`[data-renew-id="${id}"]`); if (e) e.textContent = t; };
    say("等着更新"); S.load++; B.busy(true); draw();
    upLine = upLine.then(async () => { const maybe = kit().rows.find((q) => q.src === id)?.maybe, r = await B.renew(id, say); await B.reload(); const p = r.paper, t = kit().rows.find((q) => q.src === r.id); if (p.kind) { if (can() && N().vers) fit(); took(p.kind); return toast(`收成${tn(p.kind)}了，认出 ${p.all} 道题，能用 ${p.good} 道。题目和答案配在一起，图会跟着换`); } if (t) took(Dt.srcType(t, X())); toast(maybe && p === "no" ? "细看不是一份带答案的卷子，照旧按资料用" : "更新好了，图会跟着换"); }).catch((e) => toast(e.message || "没有更新成，再点一次")).finally(() => { RENEW.delete(id); S.load--; if (!S.load) B.busy(false); if (S.step === 1) draw(); });
  },
  okdoc: async (id) => { try { await B.api("/api/sources/" + id, { method: "PATCH", json: { status: "ok" } }); const w = kit().wait.find((q) => q.id === id), t = w && Dt.srcType(w, X()); await B.reload(); if (t) took(t); draw(); toast("能用了"); } catch (e) { toast(e.message); } },
  lend: () => { S.lq = ""; dlg(`<h2>从别的考试拿资料</h2><p class="mut">别的考试传过的资料和卷子，点一下就能在这个考试里用，不用重新传。原来的考试照常用。</p><input id="lq" type="search" placeholder="搜考试名、资料名" aria-label="搜考试名、资料名" style="margin-top:12px"><div id="lendl">${lendList()}</div><p class="row" style="margin-top:16px">${btn("完成", "close", "", "btn")}</p>`); },
  lendit: async (id) => { try { await B.api("/api/wb/lends", { json: { exam_id: X().id, ref: id, on: true } }); await B.reload(); const r = kit().rows.find((q) => q.src === id), p = kit().papers.find((q) => q.id === id); took(r ? "o:" + r.label : p?.kind || ""); const e = $("#lendl"); if (e) e.innerHTML = lendList(); draw(); toast("拿过来了，在这个考试自己的资料里"); } catch (e) { toast(e.message); } },
  unlend: async (id) => { try { await B.api("/api/wb/lends", { json: { exam_id: X().id, ref: id, on: false } }); await B.reload(); const e = $("#lendl"); if (e) e.innerHTML = lendList(); draw(); toast("还回去了，原来的考试不受影响"); } catch (e) { toast(e.message); } },
  ulb: (v) => { const [id, ...c] = v.split(","), u = S.up.find((q) => q.id === id), lb = cleanLb(c.join(",")); if (!u || !lb || lb === u.lb) return; u.lb = lb; if (u.st === "ask") draw(); else patchU(u, { label: lb }); },
  usc: (v) => { const [id, sc] = v.split(","), u = S.up.find((q) => q.id === id); if (!u || u.sc === sc) return; u.sc = sc; if (u.st === "ask") draw(); else patchU(u, { exam_id: sc === "o" ? X().id : "" }); },
  usave: (v) => { const u = S.up.find((q) => q.id === v); if (u?.st === "ask" && u.lb) later(u, () => saveSrc(u)); },
  upaper: (v) => { const u = S.up.find((q) => q.id === v); if (u?.st !== "ask") return; u.k = "yt"; later(u, () => savePapers([u])); },
  xedit: (id) => B.edit("exam", id),
  xdel: (id) => B.del("exam", id, exams().find((e) => e.id === id)?.n || ""),
  dedit: (v) => B.edit(...v.split(",")),
  ddel: (v) => { const [k, id, ...n] = v.split(","); B.del(k, id, n.join(","), () => { S.up = S.up.filter((u) => u.src !== id && u.pid !== id); if (k === "paper") Dt.forget(id); }); },
  upkill: (v) => { const u = S.up.find((q) => q.id === v); if (u) A.ddel(`${u.src ? "src" : "paper"},${u.src || u.pid},${u.n}`); },
  delp: (k) => { if (JSON.stringify(N()).includes("@" + k)) return toast("这张图还在用，先从图上删掉它，再来这里删"); (Tu.hid ||= {})[k] = 1; Bd.fly(); toast("删掉了"); },
  updel: (v) => { S.up = S.up.filter((u) => u.id !== v); draw(); },
  cat: (v) => { S.cat = v; draw(); },
  xpdel: async (v) => { if (S.xpBusy) return; S.xpBusy = 1; S.xpErr = ""; try { await B.api("/api/wb/photos/" + v, { method: "DELETE" }); await B.reload(); toast("删掉了，回收站里 30 天内能找回"); } catch (e) { S.xpErr = e.message || "没删掉"; } S.xpBusy = 0; draw(); },
  sty: (v) => { N().sty = v; draw(); }, pap: (v) => { N().pap = v; draw(); }, top: (v) => { const n = N(); n.top = v; if (!/^H[1256]$/.test(n.sty)) n.sty = "H1"; draw(); },
  ver: (v) => { N().v = +v; N().at = 0; past = []; draw(); },
  zoom: (v) => { const n = N(), h = (t, p) => dlg(`<div class="row sp" style="margin-bottom:12px"><h3>${t}</h3>${btn("关闭", "close", "", "gh sm")}</div>${p}`); if (v === "c") { h("首图", covPic(n.cov)); return Cover.fit($("#dlg")); } const [a, i] = v.split(",").map(Number); h(`第 ${a + 1} 版，第 ${i + 1} 张`, page(n.vers[a][i], n, n.vers[a], 1)); },
  ctype: (v) => { const c = N().cov; c.type = v; c.vid = ""; c.own = ""; draw(); $(`[data-a=ctype][data-v=${v}]`)?.focus({ preventScroll: true }); },
  cver: (v) => { N().cov.vid = v; draw(); }, shift: () => { const c = N().cov; c.shift++; c.vid = Cover.vers(c)[0]; draw(); },
  em: (v) => { const c = N().cov, d = c.d[c.type]; d.em = v; if (c.type === "dz") d.pic = ""; draw(); }, gph: () => { N().cov.d.gg.ph++; draw(); }, nophoto: () => { N().cov.d.gg.photo = ""; draw(); }, lt: (v) => { keep(); N().cov.d.qa.lt = v; draw(); }, nologo: (v) => { N().cov.d.qa.nologo = v ? 1 : 0; if (v) N().cov.d.qa.pic = ""; draw(); }, nopic: () => { N().cov.d.sp.pic = ""; draw(); }, say: (v) => { const n = N(); n.cov.d.dz.lines = SAY[v](X().ex); n.cov.touched.dz = 1; draw(); },
  ownx: () => { N().cov.own = ""; if (S.step === 3) go(2); else draw(); },
  ...ACT,
  close: () => $("#dlg").close(),
  at: (v) => { N().at = +v; draw(); },
  lay: (v) => { const n = N(), r = Dt.rowOf(imgK()); if (!r || !/^[ABCDE]$/.test(v) || v === (Dt.layOf(imgK(), n) || "B")) return; keep(); (n.lays ||= {})[r.src] = v; draw(); toast(`《${r.name}》已更换为“${v === "B" && r.mode !== "F" ? "标准" : LAYS.find((x) => x[0] === v)[1]}”排版`); },
  kind: (v) => { const n = N(), r = Dt.rowOf(imgK()); if (!r || !/^[qka]$/.test(v) || pgScene(imgK())?.kind === v) return; keep(); (n.kinds ||= {})[r.src] = v; draw(); toast(`《${r.name}》的内容类型已改为“${KINDS.find((x) => x[0] === v)[1]}”`); },
  qno: (v) => { const n = N(); if ((n.num || "") === v) return; keep(); n.num = v; draw(); toast(v ? "已沿用原文件中的题号" : "已按每张图片从 1 重新编号"); },
  tts: (v) => setTune({ ts: v }, v ? `这篇的标题都写成“资料名${v}”了` : "这篇的标题都只写资料名了"), tk: (v) => setTune({ k: v }, v ? "这篇的重点字都换了颜色" : "重点字的颜色跟样式走了"),
  refont: () => { Dt.refont(); $("#fbar")?.remove(); draw(); toast("正在重新下载字体"); },
  swap: () => { const k = swapTo(); if (!k) return toast("没有别的内容可以换了，再传一份资料"); keep(); const n = N(); (S.skip ||= []).push(lst()[n.at]); S.sw = (S.sw || 0) + 1; n.vers[n.v][n.at] = k; draw(); toast("只换了这一张，别的没动"); },
  mv: (v) => move(N().at, N().at + +v),
  del: () => { const n = N(), l = lst(), k = l[n.at], t = typeOf(k); if (l.length < 2) return; keep(); if (isY(k) && isC(n) && Dt.parts(k)[2][0] === "A") toast("答案页要跟着题目走，删掉了一张题"); else toast("删掉了，点“撤销”能找回来"); l.splice(n.at, 1); n.pick[t] = Math.max(0, cnt(t) - 1); n.at = Math.min(n.at, l.length - 1); draw(); },
  txt: () => { S.cv = 0; draw(); },
  notes: () => notes({}), renote: () => { const k = imgK(); delete N().seen[pkey(k)]; notes({ k }); draw(); },
  down: async () => { try { toast("正在导出这张"); const i = N().at; await B.download(i); await wnRun(); const w = wnOf(i); if (w.length) toast(`下载好了。这张${w.join("；")}，看一眼`); else $("#toast").hidden = true; } catch (e) { toast(e.message); } },
};
const move = (a, b) => { const n = N(), l = lst(); if (Dt.isD(l[a] || "D") || Dt.isD(l[b] || "D")) return toast("图的先后跟着文字走，请在左侧目录里调整"); if (b < 0 || b >= l.length || a === b) return; keep(); l.splice(b, 0, ...l.splice(a, 1)); n.at = b; draw(); };

document.addEventListener("click", (e) => { const b = e.target.closest("[data-a]"); if (b && !b.disabled) A[b.dataset.a]?.(b.dataset.v); else if (e.target === $("#dlg")) $("#dlg").close(); });
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "q") { S.q = t.value; S.qOn = 1; S.area = null; $("#hits").innerHTML = exPick(); if (!X()) { const c = $("#catbox"); if (c) c.innerHTML = catChips(); } $("#foot").innerHTML = foot(); }
  if (t.id === "area") S.area = t.value;
  if (t.id === "lq") { S.lq = t.value; $("#lendl").innerHTML = lendList(); }
  if (t.dataset.ul) { const u = S.up.find((q) => q.id === t.dataset.ul); if (u?.st === "ask") { u.lb = cleanLb(t.value); const b = $(`[data-a=usave][data-v="${u.id}"]`); if (b) b.disabled = !u.lb; } }
  if (t.dataset.cf) { covSet(t.dataset.cf, t.value); $("#six").innerHTML = six(); Cover.fit(); if ($(".six .full")) toast("字太多，放不下了，删几句吧"); save(); }
});
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.dataset.up != null) { const f = [...t.files]; t.value = ""; if (f.length) readAll(f, t.dataset.up); return; }
  if (t.dataset.xp) { const f = t.files[0]; t.value = ""; if (f && !S.xpBusy) xpUp(f, t.dataset.xp); return; }
  if (t.dataset.font && t.files[0]) { Zt.add(t.files[0]).then((f) => { A.ff(f); toast("字体传好了，在“我传的”里"); }, () => toast("这个字体打不开，要 TTF、OTF 或 WOFF 文件")); t.value = ""; return; }
  if (t.dataset.own && t.files[0]) Tu.read(t.files[0]).then((d) => { const v = "@" + poolIn(d), c = N().cov, w = t.dataset.own; if (w === "photo") c.d.gg.photo = v; else if (w === "pic") { if (c.type === "qa") c.d.qa.nologo = 0; c.d[c.type].pic = v; } else c.own = v; draw(); }, (m) => toast(m));
  if (t.dataset.ty) { const u = S.up.find((q) => q.id === t.dataset.ty); if (u) reType(u, t.value); }
  if (t.dataset.tts != null) { const v = t.value.replace(/[\s<>&"']/g, "").slice(0, 6); if (v) A.tts(v); return; }
  if (t.dataset.ch) { keep(); const [id, i] = t.dataset.ch.split(","), o = (N().chs ||= {}), l = new Set(o[id] || []); if (t.checked) l.add(+i); else l.delete(+i); if (l.size) o[id] = [...l].sort((a, b) => a - b); else delete o[id]; S.chOpen = id; draw(); $(`[data-ch="${t.dataset.ch}"]`)?.focus(); }
  if (t.dataset.off) { keep(); const o = (N().offs ||= {}); if (t.checked) delete o[t.dataset.off]; else o[t.dataset.off] = 1; draw(); $(`[data-off="${t.dataset.off}"]`)?.focus(); }
  if (t.dataset.ul) { const u = S.up.find((q) => q.id === t.dataset.ul), lb = cleanLb(t.value); if (u && u.st === "ok" && lb && lb !== u.lb) { u.lb = lb; patchU(u, { label: lb }); } else if (u && u.st === "ok") t.value = u.lb; }
  if (t.dataset.seen) { if (t.checked) N().seen[t.dataset.seen] = 1; else delete N().seen[t.dataset.seen]; $("#foot").innerHTML = foot(); save(); }
});
document.addEventListener("keydown", (e) => { if (e.target.id === "q" && e.key === "Enter" && !e.isComposing) { const q = S.q.trim(), x = sameEx(q); if (q && S.qOn) x ? chooseExam(x.id) : A.newexam(); } });
let dg = -1;
document.addEventListener("dragstart", (e) => { const b = e.target.closest?.("[data-i]"); if (b) { dg = +b.dataset.i; b.classList.add("drag"); e.dataTransfer.effectAllowed = "move"; } });
document.addEventListener("dragover", (e) => { if (dg >= 0 ? e.target.closest?.("[data-i]") : e.target.closest?.(".up")) e.preventDefault(); $(".drop")?.classList.toggle("ov", dg < 0 && !!e.target.closest?.(".drop")); });
document.addEventListener("drop", (e) => { const b = e.target.closest?.("[data-i]"), u = e.target.closest?.(".up"); if (dg >= 0 && b) { e.preventDefault(); move(dg, +b.dataset.i); } else if (u && e.dataTransfer.files.length && $("input", u)?.dataset.up != null) { e.preventDefault(); readAll([...e.dataTransfer.files], $("input", u).dataset.up); } });
document.addEventListener("dragend", () => { dg = -1; $$(".drag").forEach((b) => b.classList.remove("drag")); });
// 文件拖到别的地方，别让浏览器把页面换成那个文件
for (const t of ["dragover", "drop"]) window.addEventListener(t, (e) => { if (dg < 0 && e.dataTransfer?.types?.includes("Files") && !e.defaultPrevented) e.preventDefault(); });

/* ---------- 给外面用的 ---------- */
const hooked = { photos: "" };
const photos = () => { const s = JSON.stringify(kit().photos); if (s === hooked.photos) return; hooked.photos = s; for (const k of Object.keys(Kaoqing.PHOTO)) delete Kaoqing.PHOTO[k]; for (const p of kit().photos) (Kaoqing.PHOTO[p.city] ||= []).push([B.url(p.path), Math.round(p.y * 100)]); };
const until = async (f, say) => { for (const t = Date.now(); Date.now() - t < 120000; ) { const v = f(); if (v) return v; await new Promise((r) => setTimeout(r, 80)); } throw Error(say); };
window.Flow = {
  show, problems, saveNow, count: () => lst().length, at: () => N().at,
  /** 自己查出来的毛病，只提醒 */
  warns: async () => { await wnJob; await wnRun(true); return wnList(); },
  /** 工作台那边的数据换了：资料、考试、照片 */
  refresh: () => { xc = mc = null; photos(); if (note()) { Cover.setInfo(note().facts); const n = N(), x = X(); if (n.ex && n.ex !== x.ex && can()) { reEx(n.ex, x); Object.keys(BASE).forEach((k) => delete BASE[k]); if (S.step === 3 || S.step === 7) Bd.V && board(); save(); } } if (!$("dialog[open]") && !edOn() && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") draw(); else nav(); },
  /** 图都存到主机上了没有 */
  settled: async () => { while (upq.size) await Promise.all([...upq.values()]); saveNow(); },
  /** 第几张的成品，-1 是首图：给出网页，和用到的自己传的字体 */
  html: async (i) => {
    if (i >= 0 && N().man) await MN.done(); const n = N(); let s; if (i < 0) { covOk(); s = await until(() => covScene(n.cov), "首图没有画出来，刷新一下再试"); }
    else { const l = lst(), k = l[i]; s = await until(() => { const e = Dt.err(k, l, n, X()); if (e) throw Error(`第 ${i + 1} 张：${e}`); return pgScene(k, n, l, 2); }, `第 ${i + 1} 张没有排出来，刷新一下再试`); }
    const h = Sc.page(s, { px: 1080 }).replace(/url\((&quot;|&#34;|["']?)@(\w+)\1\)/g, (m, q, id) => `url(${q}${Tu.pool[id] || ""}${q})`); return h;
  },
  /** 导出要用的样式和自己传的字体 */
  extra: async () => ({ css: [...document.styleSheets].filter((s) => /app\.css/.test(s.href || "")).flatMap((s) => [...s.cssRules]).filter((r) => r.type === 1).map((r) => r.cssText).join(""), mine: await Zt.raw() }),
  /** 小图要不要换：首图和第一张次图变了没有 */
  sig: () => { const n = N(), l = lst(), k = l[0]; return n.cov ? JSON.stringify([ckey(n.cov), hashOf(n.cov, ckey(n.cov)), n.sc["cv:" + ckey(n.cov)] || 0, k && Dt.id(k, l, n, X()), k && (n.sc[pkey(k)] || 0)]) : ""; },
  busy: () => Dt.busy() + busy.size + (N().man && !MN.ready() ? 1 : 0),
};
/* 文字稿那一套（man.js）要用的工具 */
const MN = Manu({ MAX, B, N, X, S, $, $$, esc, btn, toast, keep, save, draw, typesOf, docs, cnt, isP, tn, lst, page, covPic, scene: (k) => pgScene(k, N(), lst(), 0), titleOf: (r, t) => Dt.titleOf(r, X(), t), undo: () => go2(past, fut), redo: () => go2(fut, past), past: () => past, fut: () => fut, foot: () => { $("#foot").innerHTML = foot(); nav(); }, restore: (s) => { n0 = JSON.parse(s); }, redraw: () => { if (S.step > 4 && S.step < 8 && note()) draw(); else save(); } });
/* 开始 */
const start = () => {
  const o = note(); photos();
  if (o) { Cover.setInfo(o.facts); if (o.spec) n0 = { ...fresh(), ...clone(o.spec) }; else if (o.last) Object.assign(n0, clone(o.last)); n0.offs ||= {}; n0.chs ||= {}; n0.st ||= {}; PICS = { ...(n0.pics || {}) }; Tu.pool = Object.fromEntries(Object.entries(PICS).map(([k, p]) => [k, B.url(p)])); delete n0.pics; if (n0.cov && Object.keys(n0.cov.d || {}).length < 7) n0.cov = null;
    const x = X(); if (n0.ex && n0.ex !== x.ex) reEx(n0.ex, x, !n0.vers); n0.ex = x.ex; if (n0.far < 2 && can()) n0.far = 2;
    /* 已经排过图的：当时没定过张数的内容按图里现有的算。后来才有的资料不会自己跑进排好的图里 */
    if (n0.man && can()) MN.sync();
    if (n0.vers && !n0.man) { const l = n0.vers[n0.v] || []; for (const t of typesOf(x)) if (n0.pick[t] === undefined) n0.pick[t] = l.filter((k) => typeOf(k) === t).length; } }
  document.fonts?.ready.then(() => Cover.fit()); Zt.mine().then(() => { if (Object.values(Zt.M).some((m) => m[1] === "我传的") && S.step < 8) draw(); }); B.ready(window.Flow);
};
/* 挑章节的那一栏展开着的，重画以后还展开 */
document.addEventListener("toggle", (e) => { const id = e.target.dataset?.chp; if (id) S.chOpen = e.target.open ? id : S.chOpen === id ? "" : S.chOpen; }, true);
if (B) start();
}
