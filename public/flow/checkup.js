/* 体检页：把资料在各种样式里真排一遍，量出毛病，出成绩表；再看这台电脑做图时慢在哪。
   怎么量在 check.js，怎么记速度在 speed.js。这里只管一张张排、把数字加起来、画出来 */
{
const B = window.frameElement.__flow;
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const STYS = B.styles, PAPS = B.papers, nameOf = Object.fromEntries([...STYS, ...PAPS]);
const ask = new URLSearchParams(location.search);
/** 只看一份资料：每种样式整份连着排一遍，挑最合适的几种（素材库里那份资料的体检报告点过来） */
const ONE = ask.get("src") || "";
/** 知识点强制用哪种排版（A 讲义、B 紧凑、C 双栏、D 左标题右正文）。不给就用每份资料自己该用的那种 */
const LAY = /^[ABCDE]$/.test(ask.get("lay") || "") ? ask.get("lay") : "";
/* 宽松照新笔记的做法查：每张图从 1 重新编号，题库只出选择题。别的排版照旧笔记的做法查（沿用原序号、原文照排），成绩才能和以前的比 */
const OLD = LAY === "E" ? { n: {}, fm: {} } : { n: { num: "keep", kind0: "a" }, fm: { no: "keep", kind: "a" } };
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const toast = (t) => { const e = $("#toast"); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (e.hidden = true), 2600); };

/* ---------- 排一张 ---------- */
const exams = B.kit().exams.map((e) => ({ id: e.id, n: e.name, ex: e.short || e.name, a: e.city || "全国" }));
const examOf = (id) => exams.find((e) => e.id === id) || exams[0] || { id: "", n: "体检", ex: "体检", a: "全国" };
const waits = new Map();
Dt.on((id) => waits.get(id)?.());
/** 等这一张排好，拿到拆成元素的画面 */
const sceneOf = (k, l, n, x) => new Promise((ok, no) => {
  const id = Dt.id(k, l, n, x);
  const look = () => {
    const s = Dt.pic(k, l, n, x, 0), e = s ? "" : Dt.err(k, l, n, x);
    if (!s && !e) return;
    waits.delete(id);
    if (s) ok(s); else no(Error(e));
  };
  waits.set(id, look);
  Dt.pic(k, l, n, x, 2);
  look();
});
/* 元素的编号每次排都不一样，比对前换成第几个 */
/* kind、has 是后来加的说明，不算画面，不然和以前的成绩对不上 */ const same = (s) => { const seen = new Map(); return JSON.stringify({ ...s, kind: undefined, has: undefined }).replace(/"e[0-9a-z]{3,14}"/g, (m) => { if (!seen.has(m)) seen.set(m, seen.size); return `"#${seen.get(m)}"`; }); };

/** 要排哪些。知识点每种样式排两遍：整份资料从头连着排到完（看要几张、丢不丢字、拆不拆题），再把每一段单独排一张（平常抽到的就是这样的）。
    每份卷子挑头、中、尾三处 × 每种版式 */
const jobsOf = (stys, paps) => {
  const out = [];
  if (ONE) { for (const row of B.kit().rows) if (row.src === ONE) for (const sty of stys) out.push({ row, sty, flow: 1 }); return out; }
  for (const row of B.kit().rows) if (!row.past) for (const sty of stys) { out.push({ row, sty, flow: 1 }); row.segs.forEach((seg, i) => out.push({ row, sty, i })); }
  for (const p of B.kit().papers) {
    const n = p.order.length, at = [...new Set([0, Math.floor(n / 2), Math.max(0, n - 12)])].filter((i) => p.order[i]);
    for (const pap of paps) for (const i of at) out.push({ p, pap, src: p.order[i].src });
  }
  return out;
};
const keyOf = (row, seg) => `${row.mode}~${row.src}~${seg.a}`;
const lookOf = (j) => {
  if (j.p) { const k = `Y~${j.p.id}~${j.src}`; return [k, [k], { sty: "", top: "", pap: j.pap }, examOf(j.p.exam_id)]; }
  const k = keyOf(j.row, j.row.segs[j.i]);
  return [k, [k], { sty: j.sty, top: "", pap: "", ...(LAY && { lay0: LAY }), ...OLD.n }, examOf(j.row.exam_id)];
};
const NIL = { n: 0, pile: 0, over: 0, drift: 0, miss: [], all: 0, gone: 0, gap: 0 };
const flowAt = (i) => `连着排第 ${i} 张`;
/** 整份资料从头连着排到完。每一张从上一张停的地方接 */
const runFlow = async (j, upto = 99) => {
  const out = [], x = examOf(j.row.exam_id), base = { id: j.row.mode + j.row.src, name: j.row.name, kind: j.row.label, sty: j.sty, flow: 1 };
  let pos = { a: 0 }, s = null;
  for (let i = 1; pos && i <= upto; i++) {
    try {
      s = await Dt.flow(j.row, i > 1 ? { ...pos, cont: true } : pos, j.sty, x, "", LAY || undefined, OLD.fm);
      out.push({ ...base, at: flowAt(i), ...(await Ck.scene(s, true)), ...s.chk, hash: Ck.hash(same(s)) });
      if (s.next && s.next.a === s.from.a && (s.next.ch || 0) === (s.from.ch || 0)) throw Error("排到这里接不下去了");
      pos = s.next;
    } catch (e) { out.push({ ...base, at: flowAt(out.length + 1), ...NIL, fail: e.message || "没有排出来" }); break; }
  }
  if (pos && out.length >= 99) out.push({ ...base, at: flowAt(100), ...NIL, fail: "排了 99 张还没排完" });
  return upto < 99 ? s : out;
};
const runOne = async (j) => {
  if (j.flow) return runFlow(j);
  const base = j.p ? { id: "Y" + j.p.id, name: j.p.title, kind: "卷子", sty: j.pap, at: `第 ${j.src} 题起` } : { id: j.row.mode + j.row.src, name: j.row.name, kind: j.row.label, sty: j.sty, at: `第 ${j.i + 1} 张` };
  try {
    const s = await sceneOf(...lookOf(j)), r = await Ck.scene(s, true);
    const c = s.chk || { gap: 0, all: 0, gone: 0, first: "" };
    return { ...base, ...r, ...c, hash: Ck.hash(same(s)) };
  } catch (e) {
    return { ...base, ...NIL, fail: e.message || "没有排出来" };
  }
};

/* ---------- 把数字加起来 ---------- */
/* 空四分之一以上：一份资料的最后一张本来就可能排不满，不算。没上图的字只看连着排的那一遍 */
const add = (o, r) => { o.pages++; if (r.flow) { o.flow++; o.all += r.all; o.gone += r.gone; } else if (!r.fail && r.gone) o.gone += r.gone; o.torn += r.torn ? 1 : 0; o.pile += r.pile ? 1 : 0; o.over += r.over ? 1 : 0; o.drift += r.drift ? 1 : 0; o.gap += r.gap > 25 && !r.end ? 1 : 0; o.fail += r.fail ? 1 : 0; for (const c of r.miss) o.miss.add(c); return o; };
const zero = () => ({ pages: 0, flow: 0, all: 0, gone: 0, torn: 0, pile: 0, over: 0, drift: 0, gap: 0, fail: 0, miss: new Set() });
const tally = (pages) => {
  const total = zero(), docs = new Map();
  for (const r of pages) {
    add(total, r);
    if (!docs.has(r.id)) docs.set(r.id, { name: r.name, kind: r.kind, sum: zero(), by: new Map() });
    const d = docs.get(r.id);
    add(d.sum, r);
    if (!d.by.has(r.sty)) d.by.set(r.sty, zero());
    add(d.by.get(r.sty), r);
  }
  return { total, docs: [...docs.values()] };
};
const flat = (o) => ({ ...o, miss: [...o.miss].join("") });
const report = () => {
  const t = tally(S.pages);
  return { at: new Date().toISOString(), ms: S.ms, total: flat(t.total), docs: t.docs.map((d) => ({ name: d.name, kind: d.kind, sum: flat(d.sum), by: Object.fromEntries([...d.by].map(([k, v]) => [k, flat(v)])) })), pages: S.pages };
};

/* ---------- 跑 ---------- */
const S = { on: false, stop: false, done: 0, all: 0, now: "", pages: [], ms: 0, last: null, sty: ask.get("sty") || "", pap: ask.get("pap") !== "0" };
try { S.last = JSON.parse(localStorage.getItem("wb-check-last")); } catch { S.last = null; }
const run = async () => {
  if (!ONE) { S.sty = $("#sty").value; S.pap = $("#pap").checked; }
  const sty = ONE ? "" : S.sty, paps = S.pap && !ONE ? PAPS.map((p) => p[0]) : [];
  const jobs = jobsOf(sty ? sty.split(",") : STYS.map((s) => s[0]), paps), t0 = performance.now();
  Object.assign(S, { on: true, stop: false, done: 0, all: jobs.length, pages: [], now: "" });
  draw();
  for (const j of jobs) {
    if (S.stop) break;
    S.now = `${j.p ? j.p.title : j.row.name} · ${nameOf[j.p ? j.pap : j.sty]}`;
    const r = await runOne(j);
    if (j.flow) { S.pages.push(...r.map((x) => ({ ...x, row: j.row.key }))); S.all += r.length - 1; S.done += r.length; } else { S.pages.push(r); S.done++; }
    if (j.flow || S.done % 5 === 0 || S.done === S.all) tick();
  }
  S.on = false; S.ms = Math.round(performance.now() - t0);
  const r = report();
  if (!ONE && !S.stop && !sty && paps.length) { try { localStorage.setItem("wb-check-last", JSON.stringify({ at: r.at, total: r.total })); } catch { /* 存不下就不比 */ } }
  window.__done = r;
  draw();
};
const tick = () => { const p = $("#prog"); if (p) { p.value = S.done; p.max = S.all; } const t = $("#now"); if (t) t.textContent = `正在排：${S.now}（${S.done} / ${S.all}）`; };

/* ---------- 画 ---------- */
const STEP = { 5: "选版式", 6: "出图", 7: "修改定稿" };
const when = (t) => new Date(t).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
const mb = (kb) => (kb / 1024).toFixed(1);
const speedLine = (e) => e.k === "open"
  ? `${when(e.at)} 打开“${STEP[e.step]}”，${e.pages} 张图，用了 ${(e.ms / 1000).toFixed(1)} 秒；从主机下载 ${mb(e.kb)} MB（字体 ${mb(e.fontKb)} MB、${e.fontN} 个文件，图片 ${mb(e.picKb)} MB）${e.stalls ? `；中间卡住 ${e.stalls} 次，最长 ${(e.worst / 1000).toFixed(1)} 秒` : ""}`
  : `${when(e.at)} 在“${STEP[e.step]}”待了 ${e.secs >= 90 ? Math.round(e.secs / 60) + " 分钟" : e.secs + " 秒"}，卡住超过 0.1 秒 ${e.stalls} 次，最长 ${(e.worst / 1000).toFixed(1)} 秒`;
const speedText = () => Sp.read().slice(-12).reverse().map(speedLine);
const cell = (n, of) => `<td class="n${n ? " bad" : ""}">${n ? `${n} 张` : "没有"}${n && of ? `<br><span class="mut">共 ${of} 张</span>` : ""}</td>`;
const rowHtml = (name, o, many) => `<tr><td>${name}</td><td class="n">${o.pages}</td><td class="n">${o.flow ? (many > 1 ? `平均 ${Math.round((o.flow / many) * 10) / 10}` : o.flow) : "不算"}</td><td class="n${o.gone ? " bad" : ""}">${o.all ? pct(o.gone, o.all) + "%" : "不算"}</td>${cell(o.torn)}${cell(o.pile)}${cell(o.over)}${cell(o.drift)}${cell(o.gap)}<td>${o.miss.size ? esc([...o.miss].join(" ")) : "没有"}</td></tr>`;
const HEAD = `<tr><th>资料</th><th class="n">排了几张</th><th class="n">整份连着排要几张</th><th class="n">没上图的字</th><th class="n">一道题拆成两张</th><th class="n">字叠在一起</th><th class="n">字跑到图外</th><th class="n">比排版多折行</th><th class="n">空四分之一以上</th><th>字体里没有的字</th></tr>`;
const result = () => {
  if (!S.pages.length) return "";
  const t = tally(S.pages), o = t.total, bad = S.pages.map((r, i) => [r, i, r.fail ? [r.fail] : Ck.say(r).slice(0, 3)]).filter((x) => x[2].length && (x[0].fail || x[0].pile || x[0].over || x[0].drift || x[0].miss.length || x[0].gone || x[0].torn));
  const was = S.last?.total;
  return `<p class="sum">一共排了 <b>${o.pages}</b> 张${S.ms ? `，用了 ${Math.round(S.ms / 1000)} 秒（平均每张 ${Math.round(S.ms / o.pages)} 毫秒）` : ""}。字叠在一起 <b class="${o.pile ? "bad" : "fine"}">${o.pile}</b> 张，字跑到图外 <b class="${o.over ? "bad" : "fine"}">${o.over}</b> 张，比排版时多折行 <b class="${o.drift ? "bad" : "fine"}">${o.drift}</b> 张，没排出来 <b class="${o.fail ? "bad" : "fine"}">${o.fail}</b> 张，空四分之一以上 ${o.gap} 张（每份资料的最后一张不算），一道题拆成两张 <b class="${o.torn ? "bad" : "fine"}">${o.torn}</b> 张，整份连着排下来有 <b class="${o.gone ? "bad" : "fine"}">${pct(o.gone, o.all)}%</b> 的字没上图。</p>
  ${was && !S.on ? `<p class="mut">上一次全查（${when(S.last.at)}）：字叠在一起 ${was.pile} 张，字跑到图外 ${was.over} 张，空四分之一以上 ${was.gap} 张，${pct(was.gone, was.all)}% 的字没上图。</p>` : ""}
  <table>${HEAD}${t.docs.map((d) => rowHtml(`${esc(d.name)}<br><span class="mut">${esc(d.kind)}</span>`, d.sum, d.by.size)).join("")}</table>
  <details><summary>按样式分开看</summary><table>${HEAD.replace("资料", "样式")}${[...new Set(S.pages.map((r) => r.sty))].map((k) => rowHtml(esc(nameOf[k]), S.pages.filter((r) => r.sty === k).reduce(add, zero()), 1)).join("")}</table></details>
  ${bad.length ? `<details open><summary>有毛病的图 ${bad.length} 张</summary><ol>${bad.slice(0, 80).map(([r, i, w]) => `<li>${esc(r.name)} · ${esc(nameOf[r.sty])} · ${esc(r.at)}：${esc(w.join("；"))} <button class="lk" data-a="see" data-v="${i}">看图</button></li>`).join("")}</ol>${bad.length > 80 ? `<p class="mut">只列了前 80 张，全部的在成绩表文件里。</p>` : ""}</details>` : ""}`;
};
/* ---------- 一份资料：哪几种样式最合适 ---------- */
const MODE = { F: "知识点", S: "时政速记", Q: "时政题" };
/** 有毛病的不推荐；剩下的先看空得多的张数，再看平均空多少 */
const rank = (pages) => STYS.map(([k, n]) => {
  const l = pages.filter((r) => r.sty === k), o = l.reduce(add, zero()), mid = l.filter((r) => !r.end && !r.fail);
  return { k, n, o, blank: mid.length ? Math.round(mid.reduce((t, r) => t + (r.gap || 0), 0) / mid.length) : 0, bad: o.fail + o.pile + o.over + o.drift + o.torn + (o.gone ? 1 : 0) };
}).filter((x) => x.o.pages).sort((a, b) => !!a.bad - !!b.bad || a.o.gap - b.o.gap || a.o.miss.size - b.o.miss.size || a.blank - b.blank);
const oneHtml = () => {
  const rows = B.kit().rows.filter((r) => r.src === ONE), back = `<p><button class="lk" data-a="back">回到这份资料</button></p>`;
  if (!rows.length) return `<div class="hd"><h2>哪几种样式最合适</h2></div><section><p>这份资料现在还不能拿去出图：可能还没核对完，或者已经收成卷子了（卷子用的是另外 ${PAPS.length} 种版式）。</p>${back}</section>`;
  const parts = rows.map((row) => {
    const l = S.pages.filter((r) => r.row === row.key), R = rank(l), fine = R.filter((x) => !x.bad && !x.o.gap && !x.o.miss.size), top = (fine.length ? fine : R.filter((x) => !x.bad)).slice(0, 3);
    if (!l.length) return "";
    const why = (x) => [x.o.fail && "有排不出来的", x.o.pile + x.o.over + x.o.drift && "字会叠或者出界", x.o.torn && "会把一道题拆开", x.o.gone && "有字上不了图", x.o.gap && `${x.o.gap} 张空了四分之一以上`, x.o.miss.size && `字体里没有 ${[...x.o.miss].join(" ")}`].filter(Boolean).join("，");
    const poor = R.filter((x) => !fine.includes(x));
    // 好几种一样好的时候照实说，不硬排名次
    const say = !top.length ? `<p class="sum bad">每种样式都有毛病，先看下面哪里不对。</p>`
      : fine.length > 3 ? `<p class="sum"><b>${fine.length} 种样式都排得好</b>，没有明显差别，按你喜欢的挑：${fine.map((x) => esc(x.n)).join("、")}。${poor.length ? `不太合适的：${poor.map((x) => `${esc(x.n)}（${esc(why(x))}）`).join("、")}。` : ""}下面画出其中 3 种的第 1 张。</p>`
      : `<p class="sum">最合适的是 <b>${top.map((x) => esc(x.n)).join("、")}</b>。${poor.length ? `其余的：${poor.filter((x) => !top.includes(x)).slice(0, 6).map((x) => `${esc(x.n)}（${esc(why(x))}）`).join("、")}。` : ""}</p>`;
    return `<section><h2>${esc(MODE[row.mode] || row.name)}${rows.length > 1 ? `（${esc(row.name)}）` : ""}</h2>
      ${S.on ? "" : `${say}${top.length ? `<div class="row tops">${top.map((x) => `<figure data-top="${row.key}~${x.k}"><figcaption>${esc(x.n)} 第 1 张</figcaption></figure>`).join("")}</div>` : ""}`}
      <table><tr><th>样式</th><th class="n">整份要几张</th><th class="n">空四分之一以上</th><th class="n">平均每张空</th><th class="n">一道题拆成两张</th><th class="n">字叠、出界、多折行</th><th class="n">没排出来</th><th>字体里没有的字</th></tr>
      ${R.map((x) => `<tr><td>${esc(x.n)}${fine.includes(x) ? ` <span class="fine">合适</span>` : ""}</td><td class="n">${x.o.flow}</td>${cell(x.o.gap)}<td class="n">${x.blank}%</td>${cell(x.o.torn)}${cell(x.o.pile + x.o.over + x.o.drift)}${cell(x.o.fail)}<td>${x.o.miss.size ? esc([...x.o.miss].join(" ")) : "没有"}</td></tr>`).join("")}</table></section>`;
  }).join("");
  return `<div class="hd"><h2>《${esc(rows[0].from)}》哪几种样式最合适</h2><p>把这份资料在 ${STYS.length} 种样式里从头到尾真排一遍，量的是最后下载的那张图。空得少、没毛病的排前面。${back}</p></div>
  ${S.on ? `<section><progress id="prog" value="${S.done}" max="${S.all}"></progress><p class="mut" id="now"></p></section>` : ""}${parts}`;
};
/** 推荐的那几种，把第一张画出来看看 */
const tops = async () => {
  for (const f of document.querySelectorAll("[data-top]")) {
    const [key, sty] = f.dataset.top.split("~"), row = B.kit().rows.find((r) => r.key === key);
    try { const s = await runFlow({ row, sty, flow: 1 }, 1); f.insertAdjacentHTML("beforeend", Sc.page(s, { px: 300 })); } catch (e) { f.insertAdjacentHTML("beforeend", `<p class="mut">${esc(e.message)}</p>`); }
  }
};
const draw = () => {
  if (ONE) { $("#main").innerHTML = oneHtml(); if (S.on) tick(); else tops(); return; }
  const sp = speedText(), rows = B.kit().rows.filter((r) => !r.past).length, paps = B.kit().papers.length;
  $("#main").innerHTML = `<div class="hd"><h2>体检</h2><p>把素材库里的资料在每种样式里真排一遍，量的是最后下载的那张图。只看不改，随时能停。</p></div>
  <section><h2>资料全部过一遍</h2><p class="mut">现在有 ${rows} 份资料、${paps} 份卷子。全查大约要几分钟，查的时候这一页别关。</p>
    <div class="row"><select id="sty" aria-label="查哪些样式" ${S.on ? "disabled" : ""}><option value="">知识点 ${STYS.length} 种样式全查</option>${STYS.map(([k, n]) => `<option value="${k}"${S.sty === k ? " selected" : ""}>只查 ${esc(n)}</option>`).join("")}</select>
    <label class="ck1"><input type="checkbox" id="pap" ${S.pap ? "checked" : ""} ${S.on ? "disabled" : ""}> 卷子的 ${PAPS.length} 种版式也查</label>
    ${S.on ? `<button class="gh" data-a="stop">停下</button>` : `<button class="btn" data-a="run">开始查</button>`}
    ${S.pages.length && !S.on ? `<button class="gh" data-a="save">下载成绩表</button>` : ""}</div>
    ${S.on ? `<progress id="prog" value="${S.done}" max="${S.all}"></progress><p class="mut" id="now"></p>` : ""}${result()}</section>
  <section><h2>这台电脑做图时的速度</h2><p class="mut">平常做图时自动记的，只存在这台电脑的浏览器里。觉得卡的时候，照常做一篇，再回来看这里。</p>
    ${sp.length ? `<ul>${sp.map((t) => `<li>${esc(t)}</li>`).join("")}</ul><div class="row" style="margin-top:12px"><button class="gh" data-a="copy">复制这些记录</button><button class="gh" data-a="wipe">清空</button></div>` : `<p>还没有记录。先去做一篇，走到“修改定稿”。</p>`}</section>`;
  if (S.sty.includes(",")) { const o = document.createElement("option"); o.value = S.sty; o.textContent = "只查指定的几种"; o.selected = true; $("#sty").append(o); }
  if (S.on) tick();
};
const see = async (i) => {
  const r = S.pages[i], j = jobsOf([r.sty], [r.sty]).find((q) => (q.p ? "Y" + q.p.id === r.id && q.pap === r.sty && `第 ${q.src} 题起` === r.at : q.row.mode + q.row.src === r.id && q.sty === r.sty && (q.flow ? !!r.flow : !r.flow && `第 ${q.i + 1} 张` === r.at)));
  if (!j) return;
  const d = $("#dlg");
  d.innerHTML = `<p>${esc(r.name)} · ${esc(nameOf[r.sty])} · ${esc(r.at)}</p><p class="mut">正在排…</p>`;
  d.showModal();
  try { const s = j.flow ? await runFlow(j, +/\d+/.exec(r.at)[0]) : await sceneOf(...lookOf(j)); d.lastElementChild.outerHTML = Sc.page(s, { px: 480 }); } catch (e) { d.lastElementChild.textContent = e.message; }
};
document.addEventListener("click", (e) => {
  if (e.target === $("#dlg")) return $("#dlg").close();
  const b = e.target.closest("[data-a]"); if (!b) return;
  const a = b.dataset.a;
  if (a === "run") run();
  if (a === "back") window.parent.location.href = "/content/" + encodeURIComponent(ONE);
  if (a === "stop") S.stop = true;
  if (a === "see") see(+b.dataset.v);
  if (a === "save") { const u = URL.createObjectURL(new Blob([JSON.stringify(report())], { type: "application/json" })), l = document.createElement("a"); l.href = u; l.download = `次图成绩 ${new Date().toLocaleDateString("zh-CN").replace(/\//g, "-")}.json`; l.click(); setTimeout(() => URL.revokeObjectURL(u), 3000); }
  if (a === "copy") navigator.clipboard.writeText(speedText().join("\n")).then(() => toast("复制好了，可以直接发给 Claude"), () => toast("没复制上，手动选中再复制"));
  if (a === "wipe") { Sp.clear(); draw(); }
});
draw();
if (ask.get("auto") || (ONE && B.kit().rows.some((r) => r.src === ONE))) run();
}
