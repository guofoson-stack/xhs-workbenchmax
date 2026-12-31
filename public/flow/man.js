/* 文字稿：先核对文字，再出图。新建的笔记都走这里，以前做好的笔记还是原来的流程（app.js）。
   资料整理成整篇文字（src/lib/draw/man.ts），存在笔记自己身上（Spec.man），图照着文字接着排，改了字图马上跟着变 */

/* 带记号的文字：[k]红[/] [g]蓝[/] [a]黄底[/] [w]冷底[/]，再加 d 下标、u 上标；[i0] 是夹在字里的小图。拆成一个个字，再拼回去 */
const Rt = {
  chars(s) { const o = []; let m = ""; for (const t of String(s || "").split(/(\[\/\]|\[(?:[kgaw][du]?|[du])\]|\[i\d+\]|\n)/)) { if (!t) continue; if (t === "[/]") m = ""; else if (/^\[(?:[kgaw][du]?|[du])\]$/.test(t)) m = t.slice(1, -1); else if (/^\[i\d+\]$/.test(t)) o.push([t, m, 1]); else for (const c of t) o.push([c, m]); } return o; },
  str(l) { let o = "", cur = ""; for (const [c, m, im] of l) { const k = im ? "" : m; if (k !== cur) { if (cur) o += "[/]"; if (k) o += `[${k}]`; cur = k; } o += c; } return o + (cur ? "[/]" : ""); },
  html(s, im, url) { const e = (t) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`); let o = "", cur = ""; const shut = () => { if (cur) o += "</span>"; cur = ""; }; for (const [c, m, pic] of Rt.chars(s)) { if (m !== cur || pic) { shut(); if (m && !pic) { o += `<span class="${[...m].map((x) => "m-" + x).join(" ")}" data-m="${m}">`; cur = m; } } if (pic) { const p = im?.[+c.slice(2, -1)]; o += `<img class="mi" data-t="${c}" alt="公式" src="${p?.path ? e(url(p.path)) : ""}">`; } else o += c === "\n" ? "<br>" : e(c); } shut(); return o; },
  /** 从输入框里读回来 */
  read(el) { const o = [], go = (n, m) => { for (const x of n.childNodes) if (x.nodeType === 3) for (const c of x.data.replace(/[\u200b\r]/g, "").replace(/\u00a0/g, " ")) o.push([c === "[" ? "［" : c, m]); else if (x.nodeType === 1) { if (x.dataset.t) o.push([x.dataset.t, "", 1]); else if (x.tagName === "BR") { if (x.nextSibling || o.length) o.push(["\n", m]); } else go(x, x.dataset.m ?? m); } }; go(el, ""); while (o.length && o.at(-1)[0] === "\n") o.pop(); return Rt.str(o); },
  text: (s) => String(s || "").replace(/\[(?:\/|[kgaw][du]?|[du]|i\d+)\]/g, ""),
  /** 第几个字（不算小图）在 chars 里排第几 */
  at(l, n) { let c = 0, i = 0; for (; i < l.length && c < n; i++) if (!l[i][2]) c++; return i; },
};

/* 程序拿不准的地方。返回要人看一眼的原因，没有就是空 */
const Doubt = (() => {
  const PAIR = [["（", "）"], ["“", "”"], ["《", "》"], ["【", "】"]], L8 = "ABCDEFGH";
  const odd = (t) => { const s = t.replace(/(^|[\s。；，、：])[\dA-Za-z①-⑳一二三四五六七八九十]{1,3}[）)]/g, "$1").replace(/\(/g, "（").replace(/\)/g, "）"); return PAIR.find(([a, z]) => s.split(a).length !== s.split(z).length); };
  return (b, ex) => {
    if (b.ok) return "";
    if (b.t === "q") {
      const q = b.q, s = Rt.text(b.s), o = q.o.map((x) => Rt.text(x).trim()), no = o.flatMap((x, i) => (x || q.o[i].includes("[i") ? [] : L8[i]));
      if (no.length) return `选项 ${no.join("、")} 没有内容`; if (!q.a) return "没有读到正确答案"; if ([...q.a].some((x) => L8.indexOf(x) >= o.length)) return `正确答案是 ${q.a}，但没有这个选项`; if (!s.trim() && !b.im) return "题干没有内容";
      if (/（[^）]*（/.test(s.replace(/（[^（）]*）/g, ""))) return "题干里的括号套着括号，文字顺序可能不对"; const p = odd(s); if (p) return `题干里的${p.join("")}不成对`;
      const w = Math.max(...o.map((x) => [...x].length)), m = [...o].sort((x, y) => x.length - y.length)[o.length >> 1]; if (w > 60 && w > [...m].length * 3) return "有一个选项特别长，可能和别的内容连在一起了";
      if (b.warn && !/不成对/.test(b.warn)) return b.warn; if (ex && !q.e && !q.end) return ""; return "";
    }
    if (b.warn && !/不成对/.test(b.warn)) return b.warn;
    if (b.t === "tb") { const g = b.g || []; let miss = 0, y = 0, x = 0; g.slice(1).forEach((r, i) => r.forEach((c, j) => { if (c !== null && !Rt.text(c).trim() && !/\[i/.test(c)) { if (!miss) [y, x] = [i + 1, j]; miss++; } })); const all = g.slice(1).flat().length; if (miss && miss <= Math.max(3, all * 0.12)) return `表格“${Rt.text(g[y][0]) || "第 " + y + " 行"}”一行，“${Rt.text(g[0][x]) || "第 " + (x + 1) + " 列"}”一列是空的${miss > 1 ? `，共 ${miss} 处` : ""}`; return ""; }
    if (b.t === "p" || b.t === "tip") { const t = Rt.text(b.s).trim(); if (!t && !b.im) return "这一段没有内容"; const p = odd(t); if (p) return `${p.join("")}不成对，可能缺了字`; if (t.length > 12 && /[，、（“《]$/.test(t)) return "结尾像是没有读完整"; }
    return "";
  };
})();

/** app 是 app.js 给的一套工具 */
const Manu = (app) => {
  const { B, N, X, S, $, $$, esc, btn, toast, keep, save, draw, redraw, typesOf, docs, cnt, isP, tn, lst, page, scene, covPic, undo, redo, past, fut } = app;
  const M = () => N().man, U = B.man, main = $("#main"), L8 = "ABCDEFGH", DEN = [["", "宽松"], ["m", "标准"], ["c", "紧凑"]], EX = [["不带解析", 0], ["带解析", 1]];
  const uid = () => "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), clone = (o) => JSON.parse(JSON.stringify(o));
  let PG = [], sig = "", tick = 0, busy = "", cur = null, typed = 0, tab = "img", org = { src: "", pg: 1 }, near = "", err = "", full = {}, wait = Promise.resolve(), late = 0;

  /* ---------- 资料 ---------- */
  const rowBy = (src) => { const l = B.kit().rows.filter((r) => r.src === src); return l.find((r) => r.mode === "F") || l.find((r) => r.mode === "Q") || l[0]; };
  /** 这份资料没了（删掉、换成新的）也照样能排：文字在笔记自己身上 */
  const row = (src) => { const r = rowBy(src); if (r) return r; const s = M()?.secs.find((q) => (q.src || "x" + q.i) === src); return { src, mode: "F", name: s?.nm || "补充内容", from: s?.nm || "", short: s?.src ? s.nm : "补充内容", label: s?.ty.slice(2) || "", segs: [], lost: 1 }; };
  const READ = new Map();
  /** 记下这份资料取过哪些段落；正在用的，从收起来的里面拿掉 */
  const note = (src, bl) => { const m = M(); if (!src) return; const l = ((m.seen ||= {})[src] ||= []), k = new Set(l.map(String)); for (const b of bl) if (b.og && !k.has(String(b.og))) { k.add(String(b.og)); l.push([...b.og]); } const h = new Set(bl.map(same1)), r = (m.back?.[src] || []).filter((b) => !h.has(same1(b))); if (r.length) m.back[src] = r; else if (m.back) delete m.back[src]; };
  const same1 = (b) => JSON.stringify([b.t, b.og || 0, b.s]);
  /** 一份资料整理成文字：bl 一块一块，heads 每章从哪起，quiz 是不是题库 */
  const read = (src) => { const r = rowBy(src); if (!r) return Promise.resolve({ bl: [], heads: [], quiz: false }); const kd = N().kinds?.[src] || "", k = src + r.rev + kd; if (!READ.has(k)) { const p = U.pieces(r).then((l) => U.manOf(l, kd || undefined)); p.catch(() => READ.delete(k)); READ.set(k, p); } return READ.get(k); };
  const chAt = (heads, n) => heads.findLastIndex((h) => h.n <= n);
  /** 上一篇用到哪了：从它用过的最前面一段起，头一个没用过的地方接着取 */
  const endOf = (src) => { const e = B.kit().ends?.[src]; if (!e?.r.length) return null; const has = (a) => e.r.some(([p, q]) => a >= p && a <= q); let at = Math.min(...e.r.map((q) => q[0])); while (has(at)) at = Math.max(...e.r.filter(([p, q]) => at >= p && at <= q).map((q) => q[1])) + 1; return { ...e, at, has }; };
  /** 还能取的内容，按先后：从起点往后，到底了再从头。have 是这篇已经有的 */
  const pool = async (src, have, want) => {
    const { bl, heads, quiz } = await read(src), st = N().st?.[src], e = st == null ? endOf(src) : null, back = clone(M().back?.[src] || []), on = [...have, ...back].filter((b) => b.og).map((b) => b.og).concat(M().seen?.[src] || []), last = Math.max(-1, ...on.map((g) => g[1]));
    let from = st ? (heads[st - 1]?.n ?? 0) : e ? e.at : 0; if (have.length) from = quiz ? from : last + 1;
    const free = bl.filter((b) => !on.some(([x, y]) => b.og[0] <= y && b.og[1] >= x)), old = (b) => !!e && e.has(b.og[0]);
    let l = [...free.filter((b) => b.og[0] >= from && !old(b)), ...(have.length && !quiz ? [] : [...free.filter((b) => b.og[0] < from && !old(b)), ...free.filter(old)])];
    /* 从一章的中间接着取：前面补上这一章的标题 */
    const f = l[0]; if (back.length) l = [...back, ...l]; else if (!have.length && f && from > 0 && !/^h[12]$/.test(f.t)) { const h = bl.findLast((b) => /^h[12]$/.test(b.t) && b.og[0] < f.og[0]); if (h) l = [{ t: h.t, s: h.s + "（续）", ch: chAt(heads, f.og[0]) }, ...l]; }
    let w = 0; const cap = (want + 2) * 1500, k = l.findIndex((b) => (w += b.s.length + (b.g?.flat().join("").length || 0) + (b.q ? b.q.o.join("").length + 30 : 0) + (b.t === "img" ? 150 : 0)) > cap); if (k > 0) l = l.slice(0, k + 1);
    return { list: l.map((b) => ({ ...clone(b), i: ++M().seq })), heads, quiz };
  };

  /* ---------- 按张数取内容 ---------- */
  /** 连着的、同一份资料的几节接着排，换了资料另起一张 */
  const runs = (secs = M().secs) => { const r = []; for (const s of secs) { if (!s.bl.length) continue; const src = s.src || "x" + s.i, p = r.at(-1); if (p?.src === src) p.secs.push(s); else r.push({ src, secs: [s] }); } return r.map((x) => ({ ...x, items: x.secs.flatMap((s) => s.bl.map((b) => ({ b, ex: s.ex }))) })); };
  const titleOf = (src) => M().ti[src] || app.titleOf(row(src), N().tune || {});
  /** 标题底下那行小字用章名。章名就是资料名的，不重复印 */
  const subName = (nm, src) => { const t = Rt.text(nm).trim(), r = row(src); return t === r.name || t === r.from || titleOf(src).includes(t) ? "" : t; };
  const ask = (src, k, n, secs) => ({ sty: n.sty, top: Dt.topOf(n), den: M().den, title: titleOf(src), ctx: Dt.ctxOf(row(src), X(), k, n.sty), tune: n.tune?.k ? { k: n.tune.k } : undefined, num: M().num, chs: (secs || []).map((s) => ({ i: s.bl[0]?.i, s: subName(s.nm, src) })) });
  /** 一类内容调到 n 张。多了从后面去掉，少了接着往下取，已经改过的字不动 */
  const fill = async (t, n) => {
    const m = M(), mine = m.secs.filter((s) => s.ty === t), at = m.secs.findIndex((s) => s.ty === t), G = []; for (const s of mine) { const g = G.find((q) => q.src === s.src); if (g) g.secs.push(s); else G.push({ src: s.src, secs: [s] }); }
    /* 几份资料：先接着用过的那份，再用没用过的 */
    const ids = docs(t).filter((d) => !N().offs?.[d.id]).map((d) => d.id).filter((id) => !G.some((g) => g.src === id)), day = (id) => (N().st?.[id] ? "9" : endOf(id)?.day || ""); ids.sort((a, b) => day(b).localeCompare(day(a)));
    for (const g of G) { const z = g.secs.at(-1).bl.at(-1); if (!z?.cut) continue; const o = z.was || (await read(g.src)).bl.find((b) => b.og.join() === z.og?.join()); delete z.cut; delete z.was; if (!o) continue; if (z.g && JSON.stringify(o.g.slice(0, z.g.length)) === JSON.stringify(z.g)) z.g = clone(o.g); else if (!z.g && Rt.text(o.s).startsWith(Rt.text(z.s))) z.s = o.s; }
    let left = n; const out = [], all = [...G, ...ids.map((src) => ({ src, secs: [] }))];
    for (const [gi, g] of all.entries()) {
      const have = g.secs.flatMap((s) => s.bl); if (left <= 0) { if (g.src && have.length) { note(g.src, have); (M().back ||= {})[g.src] = [...clone(have), ...(M().back[g.src] || [])].slice(0, 300); } continue; } const later = G.slice(gi + 1).length, home = new Map(g.secs.flatMap((s) => s.bl.map((b) => [b.i, s]))), more = g.src && !later ? await pool(g.src, have, left) : { list: [], heads: [], quiz: false }; if (!have.length && !more.list.length) continue;
      const ex0 = g.secs.at(-1)?.ex ?? (more.quiz ? 0 : 1), H = clone(have).map((b) => ({ b, ex: home.get(b.i).ex })), W = more.list.map((b) => ({ b, ex: ex0 }));
      const hs = more.heads.length ? more.heads : g.src ? (await read(g.src)).heads : [], a0 = ask(g.src || "x" + g.secs[0].i, 0, N()); a0.chs = g.secs.map((s) => ({ i: s.bl[0]?.i, s: subName(s.nm, g.src) })); let c0 = have.length ? chAt(hs, have.findLast((b) => b.og)?.og[0] ?? 0) : null; for (const b of more.list) { const c = b.ch ?? chAt(hs, b.og?.[0] ?? 0); if (c !== c0) a0.chs.push({ i: b.i, s: subName(hs[c]?.s || "", g.src) }); c0 = c; }
      const r = await U.takeFor(H, W, left, a0), by = new Map([...H, ...W].map((x) => [x.b.i, x.b])); left -= r.pages;
      if (g.src) { const off = have.filter((b) => !r.ids.includes(b.i)); note(g.src, [...have, ...r.ids.map((i) => by.get(i))]); if (off.length) (M().back ||= {})[g.src] = [...clone(off), ...(M().back[g.src] || [])].slice(0, 300); }
      const heads = hs, nm = rowBy(g.src)?.name || g.secs[0]?.nm || "补充内容", secs = [];
      for (const i of r.ids) { const b = by.get(i), old = home.get(i), ch = old ? null : (b.ch ?? chAt(heads, b.og?.[0] ?? 0)); delete b.ch; let s = secs.at(-1); if (old ? s?.old !== old.i : !s || s.ch !== ch) { if (old) s = { ...old, old: old.i, ch: chAt(heads, old.bl.findLast((x) => x.og)?.og[0] ?? 0), bl: [] }; else s = { i: uid(), src: g.src, ty: t, nm: heads[ch]?.s || nm, ex: ex0, bl: [], ch }; secs.push(s); } s.bl.push(b); }
      secs.forEach((s) => { delete s.old; delete s.ch; }); out.push(...secs);
    }
    const rest = m.secs.filter((s) => s.ty !== t), ord = typesOf(), k = at >= 0 ? m.secs.slice(0, at).filter((s) => s.ty !== t).length : rest.filter((s) => s.ty && ord.indexOf(s.ty) < ord.indexOf(t)).length; rest.splice(k, 0, ...out); m.secs = rest;
    return n - left;
  };
  const cfgOf = (t) => Object.fromEntries(docs(t).filter((d) => !N().offs?.[d.id]).map((d) => [d.id, `${N().st?.[d.id] ?? ""}|${N().kinds?.[d.id] || ""}`]));
  /** 第 1 步定的张数、从哪里取，和现在的文字对不上的，补上或者重新取 */
  const todo = () => { const m = M(); return typesOf().filter((t) => !isP(t)).flatMap((t) => { const w = cnt(t), was = m?.want[t] || 0; let old = {}; try { old = JSON.parse(m?.cfg[t] || "{}"); } catch {} const now = cfgOf(t), on = new Set((m?.secs || []).filter((s) => s.ty === t).map((s) => s.src)), re = w && was && Object.keys(old).some((id) => (id in now ? now[id] !== old[id] : on.has(id))); return w === was && !re ? [] : [{ t, w, re }]; }); };
  const settle = async () => {
    const n = N(), first = !n.man; if (first) n.man = { v: 1, seq: 0, secs: [], den: "m", num: "", ti: {}, want: {}, cfg: {} }; const m = n.man, T = todo(), was = first ? "" : JSON.stringify({ ...n }); app.S.few = [];
    for (const { t, w, re } of T) { if (!w || re) { for (const s of m.secs) if (s.ty === t) { delete m.back?.[s.src]; delete m.seen?.[s.src]; } m.secs = m.secs.filter((s) => s.ty !== t); } const got = w ? await fill(t, w) : 0; if (w && got < w) app.S.few.push([t, got]); m.want[t] = w; m.cfg[t] = JSON.stringify(cfgOf(t)); }
    if (!first && T.length && N() === n) past().push(was); full = {};
  };

  /* ---------- 排图 ---------- */
  const sigOf = (n) => JSON.stringify([n.sty, Dt.topOf(n), n.man?.den, n.tune || 0, X()?.ex, X()?.a]);
  const build = async () => {
    const my = ++tick, n = N(), out = [], sg = sigOf(n), R = runs();
    for (const [ri, r] of R.entries()) {
      const a = ask(r.src, ri, n, r.secs), P = await U.pagesOf(U.piecesFor(r.items, M().num), a, 60, () => my !== tick); if (my !== tick || N() !== n) return false;
      P.forEach((p, k) => out.push({ key: `D~${r.src}~${ri * 100 + k}`, src: r.src, p, a: { ...a, at: p.at }, k, from: p.rest[0], ids: [...new Set(p.rest.slice(0, p.n + (p.cut ? 1 : 0)).map((q) => Math.floor(q.n / U.SUB)))], ty: r.secs[0].ty }));
    }
    PG = out; sig = sg; err = ""; const v = [...PG.map((p) => p.key), ...lst().filter(Dt.isY)]; if (JSON.stringify(v) !== JSON.stringify(lst())) { n.vers = [v]; n.v = 0; n.at = Math.max(0, Math.min(n.at, v.length - 1)); } save(); return true;
  };
  /** 现在正好是原定张数的几类 */
  const even = () => Object.entries(M()?.want || {}).filter(([t, n]) => n && PG.filter((p) => p.ty === t).length === n);
  const refill = async (L) => { S.few = []; full = {}; for (const [t, n] of L) { const got = await fill(t, n); if (got < n) S.few.push([t, got]); } };
  /** 对一遍设置，再排。排好以前显示“正在排版” */
  const sync = () => {
    if (busy) return wait; const T = !M() || todo().length; if (!T && sig === sigOf(N()) && PG.length) return wait;
    busy = T ? "正在取内容、排版" : "正在排版"; /* 换了外观，字的大小不一样：张数照原定的不变 */ const L = T ? [] : even(); if (T) PG = [];
    return (wait = (async () => { try { if (T) await settle(); if (L.length) await refill(L); await build(); } catch (e) { err = e.message || "没有排出来"; console.error(e); } busy = ""; redraw(); })());
  };
  const at = (k) => PG.find((p) => p.key === k), same = (n) => sig === sigOf(n);
  Dt.man({
    row, id: (k, n) => { const p = at(k); return !p ? "" : same(n) ? p.p.id : p.p.id + sigOf(n); }, page: async (k, n) => { const p = at(k); return !p ? null : same(n) ? p.p : U.pageOf(p.p.rest, { ...ask(p.src, 0, n), chs: p.a.chs, at: p.a.at }); },
    name: (k) => { const p = at(k); if (!p) return row(Dt.parts(k)[1]).name; const l = blocks(p), h = l.find((b) => /^h/.test(b.t)) || l[0]; return `${row(p.src).name}：${Rt.text(h?.s).trim().slice(0, 18)}`; },
  });
  const find = (i) => { for (const s of M().secs) { const k = s.bl.findIndex((b) => b.i === i); if (k >= 0) return { s, k, b: s.bl[k] }; } return null; };
  const blocks = (p) => p.ids.map((i) => find(i)?.b).filter(Boolean);
  /** 这几张图用到了资料里哪几段：下一篇接着往后取靠它 */
  const uses = () => PG.flatMap((p) => { const r = rowBy(p.src); if (!r) return []; const l = blocks(p).filter((b) => b.og && !b.cut).map((b) => b.og).sort((a, b) => a[0] - b[0]), o = []; for (const [a, b] of l) { const z = o.at(-1); if (z && a <= z[1] + 1) z[1] = Math.max(z[1], b); else o.push([a, b]); } return o.map(([a, b]) => ({ img: p.key, src: p.src, mode: r.mode, a, b })); });
  const NOA = "没有读到正确答案";
  /** 要人看一眼的地方。一节里大半的题都没有答案，是资料本来就没写，只提醒一次 */
  const flags = () => (M() ? M().secs.flatMap((s) => { const l = s.bl.map((b) => [b, Doubt(b, s.ex)]).filter((x) => x[1]), na = l.filter((x) => x[1] === NOA); if (na.length < 4 || na.length < s.bl.filter((b) => b.t === "q").length * 0.6) return l; return l.filter((x) => x[1] !== NOA || x === na[0]).map((x) => (x === na[0] ? [x[0], `本节有 ${na.length} 道题没有读到正确答案，图上不标答案。如需标出，请点选正确选项`] : x)); }) : []);

  /* ---------- 编辑页 ---------- */
  const ce = (b, f, s, cls = "", im = b.im) => `<div class="${cls}" contenteditable="true" spellcheck="false" role="textbox" data-b="${b.i}" data-f="${f}">${Rt.html(s, im, B.url)}</div>`;
  const pics = (l) => (l || []).map((m) => (m.path ? `<img class="mp" src="${esc(B.url(m.path))}" alt="原文里的图">` : '<span class="mut">这张图没有读到</span>')).join("");
  const table = (b, f, g) => { const nw = g.every((r) => Rt.text(r[0]).length <= 7); return `<div class="tw"><table>${g.map((r, y) => `<tr>${r.map((c, x) => { if (c === null) return ""; let n = 1; while (r[x + n] === null) n++; const t = y ? "td" : "th"; return `<${t}${n > 1 ? ` colspan="${n}"` : ""}${x || !nw ? "" : ' class="nw"'}>${ce(b, `${f}.${y}.${x}`, c)}</${t}>`; }).join("")}</tr>`).join("")}</table></div>`; };
  const sub = (b, w, l) => (l || []).map((x, j) => (x.t === "img" ? pics(x.im) : x.t === "tb" ? table(b, `${w}.${j}.g`, x.g || []) : ce(b, `${w}.${j}.s`, x.s, "P", x.im))).join("");
  const blk = (b, s, no) => {
    const w = (h, c = "") => `<div class="${c}" data-w="${b.i}">${h}</div>`; if (b.t === "tb") return w(table(b, "g", b.g || [])); if (b.t === "img") return w(pics(b.im), "IMG"); if (b.t === "tip") return w(`<b>${esc(b.lab || "提示")}</b>${ce(b, "s", b.s)}`, "TIP");
    if (b.t === "q") { const q = b.q; return w(`<div class="s"><b>${no}.</b>${ce(b, "s", b.s)}</div>${sub(b, "mid", q.mid)}<div class="os">${q.o.map((o, k) => `<div class="o ${q.a.includes(L8[k]) ? "r" : ""}"><button data-m="ans" data-v="${b.i}.${L8[k]}" title="设为正确答案" aria-label="把 ${L8[k]} 设为正确答案" aria-pressed="${q.a.includes(L8[k])}">${L8[k]}</button>${ce(b, "o." + k, o)}</div>`).join("")}</div>${s.ex === 1 || s.ex === 2 ? `<div class="e"><b>解析</b>${ce(b, "e", q.e, "", q.eim)}</div>${sub(b, "end", q.end)}` : ""}${s.ex === 2 && q.x ? `<div class="e"><b>拓展</b>${ce(b, "x", q.x)}</div>` : ""}`, "Q"); }
    return w(ce(b, "s", b.s, { h1: "H1", h2: "H2", h3: "H3", ex: "H3" }[b.t] || "P"), b.an && !s.ex ? "hid" : "");
  };
  const secHtml = (s, k) => {
    let no = 0; for (const p of M().secs.slice(0, k)) if (p.src === s.src) no += p.bl.filter((b) => b.t === "q").length; else no = 0;
    const has = s.bl.some((b) => b.t === "q" || b.an), x = s.bl.some((b) => b.q?.x), sp = s.bl.some((b) => b.t === "q" && /^\d{4}年\d{1,2}月\d{1,2}日/.test(b.s)), l = [...EX, ...(x ? [["解析和拓展", 2]] : []), ...(sp ? [["速记", 3]] : [])], src = s.src || "x" + s.i, top = !k || (M().secs[k - 1].src || "x" + M().secs[k - 1].i) !== src;
    return `<section class="sec" id="${s.i}">${top ? `<label class="tt1">图片标题<input data-ti="${esc(src)}" value="${esc(titleOf(src))}" maxlength="20"></label>` : ""}<div class="sh"><span>${esc(s.src ? row(s.src).name : "补充内容")}</span>${has ? `<span class="seg">${l.map(([t, v]) => btn(t, "", v, "", `data-m="ex" data-s="${s.i}" aria-pressed="${s.ex === v}"`)).join("")}</span>` : ""}<button class="del" data-m="dels" data-v="${s.i}">删除本节</button></div>${s.bl.map((b) => blk(b, s, b.t === "q" ? ++no : 0)).join("")}</section>`;
  };
  const toc = () => { let last = ""; const l = M().secs; return `<h2>本篇目录</h2>${l.map((s, k) => { const src = s.src || s.i, h = src !== last ? `<p class="m">${esc(s.src ? row(s.src).name : "补充内容")}</p>` : ""; last = src; return `${h}<div class="it" data-t="${s.i}"><button data-m="to" data-v="${s.i}">${esc(s.nm)}</button><button class="mv" data-m="mvs" data-v="${s.i}.-1" aria-label="上移 ${esc(s.nm)}" title="上移" ${k ? "" : "disabled"}>↑</button><button class="mv" data-m="mvs" data-v="${s.i}.1" aria-label="下移 ${esc(s.nm)}" title="下移" ${k < l.length - 1 ? "" : "disabled"}>↓</button></div>`; }).join("")}<button class="gh sm" data-m="add">添加内容</button>`; };
  const T = (t, m, v, c = "", x = "") => `<button data-m="${m}" data-v="${v}" class="${c}" ${x}>${t}</button>`;
  const html = () => {
    if (busy || (!M() && !err)) return `<div class="mwait"><p>${busy || "正在取内容、排版"}…</p></div>`; if (err) return `<div class="mwait"><p>${esc(err)}</p>${T("重新排版", "again", "", "btn")}</div>`;
    return `<div class="man"><aside class="toc">${toc()}</aside><div class="mid2"><div class="bar" role="toolbar" aria-label="编辑工具">${T("撤销", "undo", "")}${T("重做", "redo", "")}<u></u>${T("标红", "mk", "k", "mk")}${T("蓝字", "mk", "g", "mb")}${T("<span>黄底</span>", "mk", "a", "my")}${T("清除标记", "mk", "")}<u></u>${T("设为标题", "ty", "h2")}${T("设为正文", "ty", "p")}<u></u>${T("上移", "bm", -1)}${T("下移", "bm", 1)}${T("删除本段", "bdel", "")}</div><div class="chk" id="chk"></div><div class="scr" id="scr"><div class="sheet">${M().secs.length ? M().secs.map(secHtml).join("") : `<div class="empty"><p>本篇还没有内容。</p>${T("添加内容", "add", "", "btn")}</div>`}</div></div></div><aside class="view" id="view"></aside></div>`;
  };
  const scale = () => $("#scr")?.getBoundingClientRect();
  const btns = () => { const u = $('[data-m="undo"]', main), r = $('[data-m="redo"]', main); if (u) { u.disabled = !past().length; r.disabled = !fut().length; } };
  /** 文字里标出每张图从哪里开始 */
  const marks = () => {
    $$(".dv", main).forEach((e) => e.remove());
    PG.forEach((p) => { const f = p.from, i = Math.floor(f.n / U.SUB), sb = f.n % U.SUB, w = $(`[data-w="${i}"]`, main), n = lst().indexOf(p.key); if (!w) return; const t = `<span>第 ${n + 1} 张${f.ch || sb >= 32 ? "，接着上一段" : ""}</span>`, el = document.createElement(f.row ? "tr" : "div"); el.className = "dv"; el.dataset.at = n; if (f.row) { el.innerHTML = `<td colspan="99">${t}</td>`; $$("tr:not(.dv)", w)[f.row + 1]?.before(el); return; } el.innerHTML = t; if (f.ch) return w.after(el); if (sb >= 32) return ($(".e", w) || w).before(el); const s = w.closest(".sec"); $("[data-w]", s) === w ? s.before(el) : w.before(el); });
  };
  const check = () => {
    const e = $("#chk"); if (!e) return; $$(".flg", main).forEach((x) => x.classList.remove("flg")); $$(".why", main).forEach((x) => x.remove()); const F = flags();
    for (const [b, y] of F) { const w = $(`[data-w="${b.i}"]`, main); if (!w) continue; w.classList.add("flg"); w.insertAdjacentHTML("beforebegin", `<div class="why"><span>${esc(y)}</span>${b.pg ? T("对照原文", "org", b.i) : ""}${T("确认无误", "ok", b.i)}</div>`); }
    e.className = "chk " + (F.length ? "no" : "ok"); e.innerHTML = !M().secs.length ? "" : F.length ? `<span>有 ${F.length} 处需要确认，其余内容程序没有发现问题。</span>${T(F.length > 1 ? "查看下一处" : "查看", "nextf", "")}` : "<span>没有需要确认的地方，图可以直接使用。</span>"; app.foot();
  };
  /** 正在看的那张：-1 以外都是次图里第几张 */
  const cap = () => { const n = N(); n.at = Math.max(0, Math.min(n.at, lst().length - 1)); return lst()[n.at]; };
  const tipOf = (p) => {
    if (lst().length > app.MAX) return `<p class="tp1"><span>现在共 ${lst().length} 张，一篇最多放 ${app.MAX} 张次图。</span>${T("调整到原定张数", "fitall", "")}</p>`;
    if (!p) return ""; const t = p.ty, l = PG.filter((q) => q.ty === t), n = M().want[t], nm = esc(tn(t)); if (!t || !n) return ""; const few = S.few?.find((x) => x[0] === t);
    if (l.length !== n && !full[t + n + l.length + M().den]) return `<p class="tp1"><span>${nm}现在是 ${l.length} 张，原定 ${n} 张${few ? "，资料里的内容已经取完" : ""}。</span>${few && l.length < n ? "" : T(`调整到 ${n} 张`, "fit", `${n}~${t}`)}</p>`;
    const z = l.at(-1); return p === z && p.p.gap > 30 && !full[t + l.length + M().den] && !few ? `<p class="tp1"><span>这一张下方约空 ${p.p.gap}%。</span>${T("补充内容", "fit", `${l.length}~${t}`)}</p>` : "";
  };
  /** 在图上改过的那几张，现在画出来的是照哪一版文字排的：新的一版排好了要重画 */
  let shown = ""; const srcs = () => lst().map((k) => (Object.keys(N().sc).some((q) => q.startsWith(k + "@")) ? scene(k)?.src || "" : "")).join();
  const view = () => {
    const v = $("#view"); if (!v) return; const k = cap(), n = N(), o = tab === "org", l = lst(), x = $(".strip", v)?.scrollLeft || 0; if (!k) { v.innerHTML = ""; return; } const p = at(k);
    if (o && !org.src) orgOf(p ? p.ids[0] : 0);
    v.innerHTML = `<div class="vh"><span class="seg" role="group" aria-label="看什么">${T("图片", "tab", "img", "", `aria-pressed="${!o}"`)}${T("PDF 原文", "tab", "org", "", `aria-pressed="${o}"`)}</span>${o ? "" : `<span class="seg" role="group" aria-label="松紧">${DEN.map(([c, t]) => T(t, "den", c, "", `aria-pressed="${M().den === c}"`)).join("")}</span>${btn("外观", "step", 5, "gh sm")}`}</div>${o ? orgHtml() : `<div class="pn">${T("上一张", "go", -1, "gh sm", n.at ? "" : "disabled")}<span>${n.at + 1} / ${l.length}</span>${T("下一张", "go", 1, "gh sm", n.at < l.length - 1 ? "" : "disabled")}${btn("放大", "zoom", `${n.v},${n.at}`, "gh sm")}${T("图上修改", "canvas", "", "gh sm")}</div><div class="bw"><div class="big1">${page(k, n, l, 1)}<i class="lit" hidden></i></div></div>${tipOf(p)}`}<div class="strip" aria-label="这篇的图">${btn(`${covPic(n.cov)}<small>首图</small>`, "step", 3, "")}${l.map((q, i) => T(`${page(q)}<small>${i + 1}</small>`, "at", i, "", `data-i="${i}" ${i === n.at ? 'aria-current="true"' : ""}`)).join("")}</div>`;
    shown = srcs(); Cover.fit(v); lit(); const s = $(".strip", v); s.scrollLeft = x; const c = $("[aria-current]", s); if (c && (c.offsetLeft < s.scrollLeft || c.offsetLeft + c.offsetWidth > s.scrollLeft + s.clientWidth)) s.scrollLeft = c.offsetLeft - 70;
  };
  /** 正在改的那一段，在图上框出来 */
  const hit = (i) => { const k = cap(), s = k && scene(k); if (!s) return null; const l = s.els.filter((e) => Math.floor(parseInt(e.k || e.tid || (e.cells?.flat().find((c) => c?.k)?.k ?? ""), 10) / U.SUB) === i); return l.length ? [Math.min(...l.map((e) => e.x)), Math.min(...l.map((e) => e.y)), Math.max(...l.map((e) => e.x + e.w)), Math.max(...l.map((e) => e.y + e.h))] : null; };
  const lit = () => { const e = $(".lit", main); if (!e) return; const r = cur && hit(cur.b); e.hidden = !r; if (r) e.style.cssText = `left:${r[0] / 10.8 - 0.8}%;top:${r[1] / 14.4 - 0.5}%;width:${(r[2] - r[0]) / 10.8 + 1.6}%;height:${(r[3] - r[1]) / 14.4 + 1}%`; };
  const follow = (i, quiet) => { const l = PG.filter((p) => p.ids.includes(i)).map((p) => lst().indexOf(p.key)); if (l.length && !l.includes(N().at)) { N().at = l[0]; if (!quiet) view(); } else if (!quiet) lit(); };

  /* 原文 */
  const DOC = new Map(); const pagesIn = (src) => { if (!DOC.has(src)) DOC.set(src, B.api("/api/sources/" + src).then((d) => { DOC.set(src, d.pages); if (tab === "org") view(); return d.pages; }, () => { DOC.set(src, []); if (tab === "org") view(); })); const d = DOC.get(src); return Array.isArray(d) ? d : null; };
  const orgOf = (i) => { const q = find(i), s = q?.s.src || PG[0]?.src; if (s) org = { src: s, pg: q?.b.pg || 1 }; };
  const orgHtml = () => { const l = org.src && !org.src.startsWith("x") ? pagesIn(org.src) : []; if (!l) return '<div class="pv"><p class="mut">正在打开原文…</p></div>'; const p = l.find((q) => q.page === org.pg) || l[0]; return p ? `<div class="pn">${T("上一页", "pg", -1, "gh sm", org.pg > 1 ? "" : "disabled")}<span>${esc(row(org.src).name)} ${p.page} / ${l.length}</span>${T("下一页", "pg", 1, "gh sm", p.page < l.length ? "" : "disabled")}</div><div class="pv"><img src="${esc(B.url(p.path))}" alt="原文第 ${p.page} 页"></div>` : '<div class="pv"><p class="mut">这份资料没有原文图可以对照。</p></div>'; };

  /* ---------- 改 ---------- */
  let ct = 0; /** 改了字：图、分界、要确认的地方一起更新。输入框不重画，光标不动 */
  const count = (now) => { clearTimeout(ct); const go = async () => { if (!on()) return; if (!(await build())) return; if (!on()) return; if (cur) follow(cur.b, 1); view(); marks(); check(); btns(); }; save(); if (now) return go(); ct = setTimeout(go, 280); };
  const on = () => S.step === 7 && !!M() && !S.cv && !!$(".man", main);
  const paintAll = async (y) => { const t = y ?? $("#scr")?.scrollTop ?? 0; main.innerHTML = html(); const s = $("#scr"); if (!s) return; s.scrollTop = t; s.onscroll = spy; view(); marks(); check(); btns(); s.scrollTop = t; spy(); };
  /** 段落多了少了：左边重画，右边重排 */
  const remake = async (focus) => { const y = $("#scr")?.scrollTop || 0; await build(); await paintAll(y); if (focus) put(...focus); save(); };
  const get = (b, f) => { const p = f.split("."), a = p[0]; return a === "g" ? b.g[p[1]][p[2]] : a === "o" ? b.q.o[p[1]] : a === "mid" || a === "end" ? (p[2] === "s" ? b.q[a][p[1]].s : b.q[a][p[1]].g[p[3]][p[4]]) : b.t === "q" && a !== "s" ? b.q[a] : b[a]; };
  const set = (b, f, v) => { const p = f.split("."), a = p[0]; if (a === "g") b.g[p[1]][p[2]] = v; else if (a === "o") b.q.o[p[1]] = v; else if (a === "mid" || a === "end") { if (p[2] === "s") b.q[a][p[1]].s = v; else b.q[a][p[1]].g[p[3]][p[4]] = v; } else if (b.t === "q" && a !== "s") b.q[a] = v; else b[a] = v; };
  const imOf = (b, f) => (f === "e" ? b.q?.eim : /^(mid|end)\./.test(f) ? b.q[f.split(".")[0]][f.split(".")[1]].im : b.im);
  const sel = () => { const r = getSelection(); if (!r.rangeCount) return null; const g = r.getRangeAt(0), e = (g.commonAncestorContainer.nodeType === 1 ? g.commonAncestorContainer : g.commonAncestorContainer.parentElement)?.closest("[data-f]"); if (!e) return null; const len = (n, o) => { const q = document.createRange(); q.selectNodeContents(e); q.setEnd(n, o); const f = q.cloneContents(); let c = 0; const w = (x) => { for (const y of x.childNodes) y.nodeType === 3 ? (c += [...y.data].length) : y.tagName === "BR" ? c++ : w(y); }; w(f); return c; }; return { e, a: len(g.startContainer, g.startOffset), z: len(g.endContainer, g.endOffset) }; };
  const caret = (e, a, z = a) => { const pos = (n) => { let l = n, got = null; const w = (x) => { for (const y of x.childNodes) { if (got) return; if (y.nodeType === 3) { const c = [...y.data]; if (l <= c.length) return void (got = [y, c.slice(0, l).join("").length]); l -= c.length; } else if (y.tagName === "BR") { if (!l) return void (got = [y.parentNode, [...y.parentNode.childNodes].indexOf(y)]); l--; } else w(y); } }; w(e); return got || [e, e.childNodes.length]; }; const r = document.createRange(); r.setStart(...pos(a)); r.setEnd(...pos(z)); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
  const put = (i, a = 0) => { const e = $(`[data-w="${i}"] [data-f]`, main); if (e) { e.focus({ preventScroll: true }); caret(e, a); e.scrollIntoView({ block: "nearest" }); } };
  const need = () => { const q = cur && find(cur.b); if (!q) toast("请先点一下要处理的那一段"); return q; };
  const PLAIN = /^(p|h1|h2|h3|ex)$/, mark = () => { keep(); typed = 0; };
  const spy = () => { const s = $("#scr"); if (!s) return; const top = s.getBoundingClientRect().top + 90; let o = M().secs[0]?.i; for (const q of M().secs) if (document.getElementById(q.i)?.getBoundingClientRect().top <= top) o = q.i; $$(".toc .it", main).forEach((e) => e.classList.toggle("on", e.dataset.t === o)); };
  const roll = (e, mid) => { const s = $("#scr"); if (!e || !s) return; const a = e.getBoundingClientRect(), b = s.getBoundingClientRect(); if (getComputedStyle(s).overflowY === "visible") return e.scrollIntoView({ block: mid ? "center" : "start" }); s.scrollTop += a.top - b.top - (mid ? Math.max(20, (b.height - a.height) / 2) : 14); };
  const jump = (i) => { const w = $(`[data-w="${i}"]`, main); if (!w) return; $("[data-f]", w)?.focus({ preventScroll: true }); roll(w, 1); w.classList.remove("flash"); void w.offsetWidth; w.classList.add("flash"); };

  /* 添加内容：各份资料的章节、再取几道题、粘贴 */
  const addDlg = async () => {
    const d = $("#dlg"), used = new Set(M().secs.flatMap((s) => s.bl.flatMap((b) => (b.og ? [s.src + b.og[0]] : [])))), D = typesOf().filter((t) => !isP(t)).flatMap((t) => docs(t).map((x) => ({ ...x, t })));
    d.innerHTML = `<div class="row sp"><h2>添加内容</h2><span class="row">${T("粘贴文字", "paste", "", "gh sm")}${btn("完成", "close", "", "btn sm")}</span></div><div id="addl">${D.length ? '<p class="mut">正在读取资料…</p>' : '<p class="mut">这个考试还没有资料，可以粘贴文字。</p>'}</div>`; if (!d.open) d.showModal();
    const l = await Promise.all(D.slice(0, 40).map(async (x) => { const r = await read(x.id).catch(() => null); if (!r) return ""; const q = r.bl.filter((b) => b.t === "q" && !used.has(x.id + b.og[0])).length, H = r.heads.length > 1 && !r.quiz ? r.heads : []; return `<h3>${esc(x.n)}</h3><div class="c">${r.quiz || !H.length ? [3, 5, 10].map((n) => T(q ? `再取 ${n} 题` : `往后取 ${n} 段`, "more", `${n}.${q ? "q" : "p"}~${x.t}~${x.id}`, "gh sm", !q || q >= n ? "" : "disabled")).join("") : ""}${H.map((h, k) => { const z = r.heads[k + 1]?.n ?? 1e9, has = r.bl.some((b) => b.og[0] >= h.n && b.og[0] < z && used.has(x.id + b.og[0]) && !/^h/.test(b.t)); return T(`${esc(h.s.slice(0, 26))}${has ? "（已添加）" : ""}`, "addc", `${k}~${x.t}~${x.id}`, "gh sm", has ? "disabled" : ""); }).join("")}</div>`; })); const e = $("#addl"); if (e) e.innerHTML = l.join("") || e.innerHTML;
  };
  const refit = async (L) => { await refill(L); cur = null; await remake(); };
  const insert = (s) => { const l = M().secs, k = l.findLastIndex((q) => q.src === s.src && q.ty === s.ty); l.splice(k < 0 ? l.length : k + 1, 0, s); };
  const ACT = {
    undo, redo, again: () => { err = ""; sig = ""; sync(); draw(); }, tab: (v) => { tab = v; if (v === "org") { const p = at(cap()); orgOf(cur?.b || p?.ids[0]); } view(); }, pg: (v) => { org.pg += +v; view(); },
    go: (v) => { cur = null; N().at += +v; view(); save(); }, at: (v) => { cur = null; N().at = +v; tab = "img"; view(); save(); const w = $(`.dv[data-at="${v}"]`, main); if (w) roll(w); }, canvas: () => { S.cv = 1; draw(); },
    /* 换松紧：张数照原定的不变，放不下的从最后去掉，有空的接着往后取 */
    den: async (v) => { if (M().den === v) return; const nm = DEN.find((d) => d[0] === v)[1], L = even(); mark(); M().den = v; $$('[data-m="den"]', main).forEach((e) => e.setAttribute("aria-pressed", e.dataset.v === v)); await refit(L); toast(`已改为“${nm}”${L.length ? "，内容已按原定张数调整" : ""}`); },
    fitall: async () => { mark(); toast("正在调整"); await refit(Object.entries(M().want).filter(([, n]) => n)); toast("已调整，可点“撤销”恢复"); },
    mk: (c) => { const s = sel(); if (!s || s.a === s.z) return toast("请先选中要标记的文字"); const { b } = find(+s.e.dataset.b), f = s.e.dataset.f, l = Rt.chars(get(b, f)); mark(); const p = l.slice(Rt.at(l, s.a), Rt.at(l, s.z)), un = c && p.every((x) => x[1][0] === c); for (const x of p) { const d = /[du]$/.exec(x[1])?.[0] || ""; x[1] = (un ? "" : c) + d; } set(b, f, Rt.str(l)); s.e.innerHTML = Rt.html(get(b, f), imOf(b, f), B.url); s.e.focus({ preventScroll: true }); caret(s.e, s.a, s.z); count(); },
    ty: (v) => { const q = need(); if (!q) return; if (!PLAIN.test(q.b.t)) return toast("表格和题目不能设为标题或正文"); mark(); q.b.t = v; remake([q.b.i]); },
    bm: (v) => { const q = need(); if (!q) return; const j = q.k + +v; if (j < 0 || j >= q.s.bl.length) return toast("已经到本节的边缘，跨节请用左侧目录"); mark(); q.s.bl.splice(q.k, 1); q.s.bl.splice(j, 0, q.b); remake([q.b.i]); },
    bdel: () => { const q = need(); if (!q) return; mark(); q.s.bl.splice(q.k, 1); if (!q.s.bl.length) M().secs = M().secs.filter((s) => s !== q.s); cur = null; remake(); toast("已删除，可点“撤销”恢复"); },
    ans: (v) => { const [i, a] = v.split("."), { b } = find(+i), many = b.q.a.length > 1 || /多选|多项|不定项/.test(b.s); mark(); b.q.a = !many ? a : b.q.a.includes(a) ? b.q.a.replace(a, "") : [...b.q.a, a].sort().join(""); remake(); },
    ex: (v, d) => { mark(); M().secs.find((s) => s.i === d.s).ex = +v; remake(); }, to: (v) => roll(document.getElementById(v)),
    mvs: (v) => { const [i, d] = v.split("."), l = M().secs, k = l.findIndex((s) => s.i === i), j = k + +d; if (j < 0 || j >= l.length) return; mark(); [l[k], l[j]] = [l[j], l[k]]; remake().then(() => roll(document.getElementById(i))); },
    dels: (v) => { mark(); M().secs = M().secs.filter((s) => s.i !== v); cur = null; remake(); toast("已删除本节，可点“撤销”恢复"); },
    ok: (v) => { mark(); const q = find(+v); if (flags().some(([b, y]) => b === q.b && /^本节有/.test(y))) for (const b of q.s.bl) if (b.t === "q" && !b.q.a) b.ok = 1; q.b.ok = 1; check(); btns(); save(); toast("已确认"); }, org: (v) => { orgOf(+v); tab = "org"; view(); }, nextf: () => { const F = flags(); if (!F.length) return; const k = F.findIndex(([b]) => b.i === near), b = F[(k + 1) % F.length][0]; near = b.i; jump(b.i); },
    fit: async (v) => { const k = v.indexOf("~"), n = +v.slice(0, k), t = v.slice(k + 1), snap = JSON.stringify(N()), id = (l) => JSON.stringify(l.filter((s) => s.ty === t).map((s) => s.bl.map((b) => b.i))), was = id(M().secs); toast("正在调整"); mark(); const got = await fill(t, n); if (id(M().secs) === was) { app.restore(snap); past().pop(); full[t + n + M().den] = full[t + n + PG.filter((p) => p.ty === t).length + M().den] = 1; view(); return toast("后面的内容放不下完整的一段，保持现状"); } if (got < n) (S.few ||= []).push([t, got]); cur = null; await remake(); toast("已调整，可点“撤销”恢复"); },
    add: addDlg, paste: () => { $("#dlg").innerHTML = `<div class="row sp"><h2>粘贴文字</h2>${T("返回", "add", "", "gh sm")}</div><p class="mut" style="margin:8px 0">一行为一段。以“一、”“1.”开头的短句自动设为标题，添加后可以修改。</p><textarea id="pt" rows="10" style="width:100%" aria-label="要添加的文字"></textarea><p style="margin-top:12px">${T("添加到本篇", "pok", "", "btn")}</p>`; $("#pt").focus(); },
    pok: async () => { const l = $("#pt").value.split(/\n+/).map((x) => x.trim().replace(/\[/g, "［").replace(/\]/g, "］")).filter(Boolean); if (!l.length) return toast("请先粘贴文字"); mark(); const s = { i: uid(), src: "", ty: "", nm: l[0].slice(0, 18), ex: 0, bl: l.map((x) => ({ i: ++M().seq, t: /^[一二三四五六七八九十]+、.{1,24}$/.test(x) ? "h1" : /^\d+[.、].{1,20}$/.test(x) && !/[。；]$/.test(x) ? "h2" : "p", s: x })) }; M().secs.push(s); $("#dlg").close(); await remake(); roll(document.getElementById(s.i)); },
    more: async (v) => { const [a, t, src] = v.split("~"), [n, k] = a.split("."), own = M().secs.filter((s) => s.src === src), r = await read(src), l = (await pool(src, own.flatMap((s) => s.bl), 20)).list.filter((b) => k !== "q" || b.t === "q").slice(0, +n); if (!l.length) return toast("这份资料的内容已经取完"); mark(); note(src, [...own.flatMap((s) => s.bl), ...l]); if (own.length) own.at(-1).bl.push(...l); else insert({ i: uid(), src, ty: t, nm: rowBy(src)?.name || "", ex: r.quiz ? 0 : 1, bl: l }); M().want[t] = 0; await remake(); toast(`已添加 ${l.length} ${k === "q" ? "道题" : "段"}`); addDlg(); },
    addc: async (v) => { const [k, t, src] = v.split("~"), r = await read(src), a = r.heads[+k], z = r.heads[+k + 1]?.n ?? 1e9, own = M().secs.filter((s) => s.src === src); mark(); note(src, own.flatMap((s) => s.bl)); insert({ i: uid(), src, ty: t, nm: a.s, ex: own.at(-1)?.ex ?? 1, bl: r.bl.filter((b) => b.og[0] >= a.n && b.og[0] < z).map((b) => ({ ...clone(b), i: ++M().seq })) }); M().want[t] = 0; await remake(); toast(`已添加“${a.s.slice(0, 16)}”`); addDlg(); },
  };
  document.addEventListener("click", (e) => {
    const t = e.target.closest?.("[data-m]"); if (t && t.tagName === "BUTTON" && !t.disabled && (on() || t.dataset.m === "again" || t.closest("#dlg"))) return void ACT[t.dataset.m]?.(t.dataset.v, t.dataset);
    /* 点图上的一段，左边跳到那一段 */
    const b = on() && e.target.closest?.(".big1"); if (!b) return; const r = b.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 1080, y = ((e.clientY - r.top) / r.height) * 1440, s = scene(cap()), h = s?.els.findLast((q) => x >= q.x - 4 && x <= q.x + q.w + 4 && y >= q.y && y <= q.y + q.h && parseInt(q.k || q.tid || "", 10) >= U.SUB) || s?.els.find((q) => q.cells && y >= q.y && y <= q.y + q.h), i = h && Math.floor(parseInt(h.k || h.tid || h.cells?.flat().find((c) => c?.k)?.k, 10) / U.SUB); if (i && find(i)) jump(i);
  });
  /* 工具栏按下去时不丢选中的文字 */
  document.addEventListener("mousedown", (e) => { if (e.target.closest?.(".man .bar button")) e.preventDefault(); });
  main.addEventListener("focusin", (e) => { const t = e.target.closest?.(".man [data-f]"); if (t) { cur = { b: +t.dataset.b, f: t.dataset.f }; if (PG.length) follow(cur.b); } });
  main.addEventListener("beforeinput", (e) => {
    const t = e.target.closest?.(".man [data-f]"); if (!t) return; const q = find(+t.dataset.b); if (!q) return; if (/^format/.test(e.inputType)) return e.preventDefault();
    if (/historyUndo/.test(e.inputType)) { e.preventDefault(); return undo(); } if (/historyRedo/.test(e.inputType)) { e.preventDefault(); return redo(); }
    if (/insertParagraph|insertLineBreak/.test(e.inputType)) { e.preventDefault(); if (!PLAIN.test(q.b.t)) return; const s = sel(); if (!s) return; mark(); const l = Rt.chars(q.b.s), nb = { i: ++M().seq, t: "p", s: Rt.str(l.slice(Rt.at(l, s.z))), ...(q.b.im && { im: q.b.im }), ...(q.b.pg && { pg: q.b.pg }), ...(q.b.og && { og: q.b.og }) }; q.b.s = Rt.str(l.slice(0, Rt.at(l, s.a))); q.s.bl.splice(q.k + 1, 0, nb); return void remake([nb.i]); }
    if (e.inputType === "deleteContentBackward" && q.b.t === "p") { const s = sel(), p = q.s.bl[q.k - 1]; if (s && !s.a && !s.z && p && PLAIN.test(p.t) && !(p.im && q.b.im)) { e.preventDefault(); mark(); const n = [...Rt.text(p.s)].length; p.s += q.b.s; if (q.b.im) p.im = q.b.im; if (p.og && q.b.og) p.og = [Math.min(p.og[0], q.b.og[0]), Math.max(p.og[1], q.b.og[1])]; q.s.bl.splice(q.k, 1); return void remake([p.i, n]); } }
    if (!typed || Date.now() - typed > 1500) keep(); typed = Date.now();
  });
  const pull = (t) => { const q = find(+t.dataset.b); if (!q) return; set(q.b, t.dataset.f, Rt.read(t)); if (q.b.t === "h1" && q.k === 0) { q.s.nm = Rt.text(q.b.s) || "未命名"; const x = $(`[data-m="to"][data-v="${q.s.i}"]`, main); if (x) x.textContent = q.s.nm; } btns(); count(); };
  main.addEventListener("input", (e) => { const t = e.target.closest?.(".man [data-f]"); if (t && !e.isComposing) pull(t); if (e.target.dataset?.ti) { if (!typed || Date.now() - typed > 1500) keep(); typed = Date.now(); const v = e.target.value.replace(/[<>&"']/g, "").trim(); if (v) M().ti[e.target.dataset.ti] = v; else delete M().ti[e.target.dataset.ti]; count(); } });
  main.addEventListener("compositionend", (e) => { const t = e.target.closest?.(".man [data-f]"); if (t) pull(t); });
  main.addEventListener("paste", (e) => { const t = e.target.closest?.(".man [data-f]"); if (!t) return; e.preventDefault(); const s = sel(), tx = e.clipboardData.getData("text/plain").replace(/\s*\n\s*/g, "").replace(/\[/g, "［").replace(/\]/g, "］"); if (!s || !tx) return; const { b } = find(+t.dataset.b), f = t.dataset.f, l = Rt.chars(get(b, f)), a = Rt.at(l, s.a); mark(); l.splice(a, Rt.at(l, s.z) - a, ...[...tx].map((c) => [c, ""])); set(b, f, Rt.str(l)); t.innerHTML = Rt.html(get(b, f), imOf(b, f), B.url); caret(t, s.a + [...tx].length); count(); });
  document.addEventListener("keydown", (e) => { if (!on() || $("dialog[open]")) return; if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); return e.shiftKey ? redo() : undo(); } if (e.target.closest?.("input,textarea,select,[contenteditable]")) return; if (e.key === "ArrowRight" && N().at < lst().length - 1) ACT.go(1); if (e.key === "ArrowLeft" && N().at) ACT.go(-1); });

  /** 第 1 步：每份资料从哪里开始取、取哪些内容 */
  const startAt = (src) => {
    const r = rowBy(src); if (!r) return ""; const st = N().st?.[src], e = endOf(src), g = e && (r.segs.find((s) => s.b >= e.at) || r.segs[0]), chs = r.chs || [], kd = N().kinds?.[src] || "";
    return `<span class="stt"><label>从哪里开始取<select data-st="${esc(src)}"><option value="" ${st == null ? "selected" : ""}>${e ? `接着上一篇${g?.title ? `，从“${esc(g.title.replace(/（接着）$/, ""))}”附近开始` : ""}` : "从头开始（还没有用过）"}</option>${e ? `<option value="0" ${st === 0 ? "selected" : ""}>从头开始</option>` : ""}${chs.map((c, i) => `<option value="${i + 1}" ${st === i + 1 ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>${r.fit?.includes("q") ? `<label>取哪些内容<select data-kd="${esc(src)}">${[["", "自动"], ["a", "全部内容"], ["q", "只取题目"], ["k", "只取考点"]].map(([v, t]) => `<option value="${v}" ${kd === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>` : ""}${e ? `<small class="mut">上一篇：${esc(e.ex)}，${esc(e.who)}，${esc(e.day)}</small>` : ""}</span>`;
  };
  document.addEventListener("change", (e) => { const t = e.target; if (t.dataset?.st != null) { keep(); const o = (N().st ||= {}); if (t.value === "") delete o[t.dataset.st]; else o[t.dataset.st] = +t.value; save(); } if (t.dataset?.kd != null) { keep(); const o = (N().kinds ||= {}); if (t.value) o[t.dataset.kd] = t.value; else delete o[t.dataset.kd]; save(); } });

  return {
    refresh: () => remake(), on, sync, html, startAt, uses, flags, pages: () => PG, keys: () => (PG.length ? PG.map((p) => p.key) : null), ready: () => !busy && !!PG.length && same(N()), todo: () => !!M() && todo().length > 0,
    mount: () => { if (!on()) return; const s = $("#scr"); s.scrollTop = late; s.onscroll = () => { late = s.scrollTop; spy(); }; view(); marks(); check(); btns(); spy(); }, leave: () => { late = $("#scr")?.scrollTop ?? late; },
    /** 又排好了一张图 */ got: () => { if (on() && ($(".big1 .ld", main) || shown !== srcs())) view(); else lit(); }, stale: () => { sig = ""; }, reset: () => { PG = []; sig = ""; cur = null; late = 0; err = ""; full = {}; GONE.clear(); tick++; },
    done: async () => { for (let i = 0; i < 600; i++) { if (!busy && PG.length && same(N()) && !todo().length) return; if (!busy) sync(); await wait; await new Promise((r) => setTimeout(r, 50)); if (err) throw Error(err); } },
  };
};
