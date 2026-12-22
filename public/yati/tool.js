import { W, H, SERIF, SANS, KAI, KL, HY, esc, fit, STICK, elHtml, families, fonts, toPng, zip } from "./engine.js";
import { readPaper, readKind, pairUp, join, setNo } from "./paper.js";
import { PAL, COV, mkCover, coverHtml, refill, plainT } from "./covers.js";
import { TH, S, FOR, TYPES, layoutInner, toBlocks, toText, joinLines } from "./blocks.js";
import { SAMPLE, TITLE, SAY } from "./samples.js";
import { VS, HF, POS, INK, cfg, base, layout, draw, canMeasure } from "./hand.js";

const $ = (s) => document.querySelector(s),
  app = $("#app"),
  J = (o) => JSON.parse(JSON.stringify(o)),
  ser4 = JSON.stringify,
  sleep = (t) => new Promise((r) => setTimeout(r, t));
/* 切到别的菜单时这个页面会被藏起来，量不了字。凡是要排版的地方都先等它显示 */
const shown = async () => {
    while (!canMeasure()) await sleep(150);
  },
  tick = () => sleep(0).then(shown);
/* ---------- 状态 ----------
   三个页面：cover 首图、inner 次图、done 做好的图。次图按 type 分五类。
   首图：cov 是左边填的文案。押题：paper 是正在用的试卷，h 是左边的选择，cur 是抽好的一批题，8 版都用它来排。其他次图：inn[类型] 是左边的文案和标题。
   doc 是正在改的那一套图（kind：cover 首图，inner 其他次图，没有 kind 的是押题），docId 是它存过以后的编号，last 是首图、次图各自放下没改完的那一套 */
const U = {
  me: null,
  papers: [],
  today: [],
  fams: new Set(),
  paper: null,
  used: {},
  view: "cover",
  type: "押题",
  cov: null,
  inn: {},
  tpls: [],
  exam: "",
  ticket: null,
  last: {},
  box: {}, // 每份卷子各做到哪一步
  batch: null, // 8 版预览上用到的题
  wait: [], // 传了、还没配上另一半的文件
  report: null, // 刚才这次上传的结果
  stale: false,
  dirty: false,
  h: null,
  cur: null,
  doc: null,
  docId: null,
  done: [],
  more: false,
  sel: null,
  edit: null,
  blk: null,
  line: null,
  page: 0,
  hist: [],
  fut: [],
};
const PH = "写在这里",
  LT = "ABCDE",
  AI = { run: null, ok: 0, bad: 0, all: 0 };

async function api(url, json, method) {
  const form = json instanceof FormData,
    r = await fetch(url, {
      method: method || (json ? "POST" : "GET"),
      headers: json && !form ? { "Content-Type": "application/json" } : undefined,
      body: form ? json : json ? ser4(json) : undefined,
    }).catch(() => {
      throw Error("连不上工作台，确认主机上的窗口还开着");
    });
  if (r.status === 401) {
    window.top.location.href = "/login";
    throw Error("登录过期了，请重新登录");
  }
  const j = await r.json().catch(() => ({ error: `出错了（${r.status}）` }));
  if (!r.ok) throw Error(j.error || `出错了（${r.status}）`);
  return j;
}

/* ---------- 小工具 ---------- */
let tt;
/** 底下的提示。stay 为 true 时一直留着，直到下一句来换掉 */
const toast = (t, stay) => {
  const e = $("#toast");
  e.textContent = t;
  e.hidden = false;
  clearTimeout(tt);
  if (!stay) tt = setTimeout(() => (e.hidden = true), 4200);
};
const th = (html) => `<div class="th"><div class="pg">${html}</div></div>`;
const scale = () => document.querySelectorAll(".th").forEach((t) => t.style.setProperty("--k", t.clientWidth / W));
const memo = new Map(),
  pagesOf = (d) => {
    const k = ser4(d);
    if (!memo.has(k)) {
      if (!canMeasure()) {
        U.stale = true;
        return { pages: [], warn: [], iss: [], used: [], hidden: true };
      }
      const r = d.kind === "cover" ? { pages: [coverHtml(d)], warn: [], used: [] } : d.kind === "inner" ? layoutInner(d) : layout(d);
      if (memo.size > 80) memo.clear();
      memo.set(k, r);
    }
    return memo.get(k);
  };
const withOv = (d, i, h) => {
  const o = d.ov?.[i];
  return o?.length ? h.replace(/<\/div>$/, o.map(elHtml).join("") + "</div>") : h;
};
/* 会被判成规避识别或者误导考生的说法 */
const BAD = [
  [/予测|蜜[压押]|籽料|资枓|时正|押提|烤试|烤点/, (t) => `“${t}”是谐音或错字，平台会当成规避识别`],
  [/必过|包过|保过|内部(?:资料|题)|泄题|原题|命中率?\s*(?:100|百分百)/, (t) => `“${t}”容易被判虚假宣传`],
  [/马上删|速看删|看完就删/, (t) => `“${t}”是在制造紧张感，建议换掉`],
  [/我[^。，]{0,14}(?:上岸|考过|考上)/, (t) => `“${t}”是个人经历，必须是真事`],
];
const words = (t) =>
  BAD.flatMap(([r, f]) => {
    const m = t.match(r);
    return m ? [f(m[0])] : [];
  });

/* ---------- 题目 ---------- */
const usable = () => U.paper.qs.filter((q) => !q.skip),
  secsOf = (p) => [...new Set(p.qs.map((q) => q.sec))];
const pickQ = (q) => ({ no: q.no, sec: q.sec, q: q.q, o: q.o, a: q.a });
/** 这道题被谁用过。正在改的这一套不算 */
const usedBy = (s) => {
  const u = (U.used[s] || []).find((x) => x.doc !== U.docId);
  return u && (u.uid === U.me.id ? "你" : u.who);
};
const typeOf = (d) => (d.kind === "cover" ? "首图" : d.type || "押题"),
  sideOf = (d) => (d.kind === "cover" ? "cover" : "inner"),
  styleOf = (d) => (d.kind === "cover" ? d.tpl : d.style),
  styleName = (d) => (d.kind === "cover" ? COV[d.tpl]?.n : d.kind === "inner" ? S[d.style]?.name : VS[d.style]?.n) || typeOf(d);
/** 这一类的第 i 版，今天有没有同事用过 */
const styleBy = (i, type = "押题") => U.today.find((t) => t.type === type && t.style === i && t.uid !== U.me.id)?.who;
/** 返回 true 表示和刚才不一样了 */
async function refreshUsed() {
  if (!U.paper) return false;
  const p = U.paper;
  try {
    const r = await api(`/api/yati/papers/${p.id}?used=1`);
    if (U.paper === p && ser4([U.used, U.today]) !== ser4([r.used, r.today])) {
      U.used = r.used;
      U.today = r.today;
      return true;
    }
  } catch {
    /* 查不到就先用上次的，存的时候还会再核对 */
  }
  return false;
}
/** 把这份卷子做到哪一步记下来，切回来时接着做 */
function putAway() {
  const id = U.paper?.id;
  if (!id || !U.cur) return;
  const l = U.last.inner,
    mine = l && l.doc.paper === id;
  delete U.box[id];
  U.box[id] = { h: U.h, cur: { ...U.cur, qs: 0, notes: 0 }, last: mine ? l : null, exam: U.exam };
  if (mine) delete U.last.inner;
  // 只记最近的 8 份
  for (const k of Object.keys(U.box).slice(0, -8)) delete U.box[k];
}
/** 接着上次的抽题和设置。题目被同事用掉了就重新抽 */
function resumePaper(o) {
  if (!o?.h || !o.cur) return;
  const { qs, notes } = U.cur;
  U.h = { ...U.h, ...o.h };
  U.cur = { ...U.cur, ...o.cur, qs, notes };
}
/** quiet：打开页面时恢复草稿用，不去动草稿里的文案 */
function setPaper(p, quiet) {
  AI.run?.abort();
  AI.run = null;
  aside();
  if (!quiet) putAway();
  U.paper = p;
  U.used = p.used;
  const was = !quiet && examWas();
  const old = U.box[p.id];
  U.exam = U.ticket?.exam_name || old?.exam || (p.exam === "没写考试名" ? "" : p.exam);
  if (was) renameExam(was);
  U.h = { secs: secsOf(p).filter((s) => p.qs.some((q) => q.sec === s && !q.skip)), pages: 3, mode: "auto", pick: [], marks: true, title: p.title };
  U.cur = null;
  drawQs();
  if (quiet || !old) return;
  resumePaper(old);
  if (U.h.mode === "auto" && U.cur.order.some(usedBy)) drawQs();
  if (old.last) U.last.inner = old.last;
}
function drawQs() {
  const h = U.h,
    p = U.paper,
    order = h.mode === "pick" ? h.pick.slice().sort((a, b) => a - b) : draw(p.qs, h.secs, usedBy);
  U.batch = null;
  U.cur = {
    paper: p.id,
    title: h.title,
    secs: secsOf(p),
    mode: h.mode,
    pages: h.pages,
    num: U.cur?.num || "orig",
    order,
    fix: [],
    nofill: [],
    qs: Object.fromEntries(usable().map((q) => [q.src, pickQ(J(q))])),
    notes: J(p.notes),
    marks: h.marks,
    seen: U.cur?.seen || [],
  };
}
/** 这一版的手写字没装上时，换一款装上的 */
const fontFor = (i) => {
  if (U.fams.has("WB Hand " + VS[i].font)) return "";
  const l = HF.filter(([k]) => U.fams.has("WB Hand " + k));
  return l.length ? l[i % l.length][0] : "";
};
const mkDoc = (i) => ({ style: i, font: fontFor(i), ans: "", ink: null, ...J(U.cur), ov: {} });
/** 存的时候只留图上的题，不把整份卷子带走 */
const packed = (d0) => {
  const d = J(d0),
    u = pagesOf(d0).used,
    on = new Set(u.flat()),
    only = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => on.has(+k)));
  d.qs = only(d.qs);
  d.notes = only(d.notes);
  d.seen = d.seen.filter((s) => on.has(s));
  if (d.mode === "pick") d.order = u.flat();
  else {
    d.fix = u;
    d.order = [];
  }
  delete d.out;
  return d;
};
const FAMS = [SANS, SERIF, KAI, KL, HY];
/** 图上加的字用了哪些字体 */
const elFonts = (l) => l.filter((e) => e.k === "t").map((e) => fonts(e.text, [e.ff]));
const docFonts = async (d) => {
  if (d.kind === "cover") {
    await Promise.all([...elFonts(d.els), fonts("密封线备忘录完成", [SERIF, SANS])]);
    return shown();
  }
  const ov = Object.values(d.ov || {}).flatMap(elFonts);
  if (d.kind === "inner") {
    await Promise.all([fonts(ser4([d.m, d.bs]) + "备忘录完成必看准考证号姓名第页共", [SANS, SERIF, KAI]), ...ov]);
    return shown();
  }
  const v = cfg(d),
    n =
      Object.entries(d.notes)
        .filter(([s]) => d.qs[s])
        .map((x) => ser4(x[1]))
        .join("") + "本页答案0123456789.";
  await Promise.all([...ov, fonts(ser4(d.qs) + d.title + d.secs.join("") + n, [v.pf, SANS, KAI]), U.fams.has("WB Hand " + v.font) && fonts(n, [`'WB Hand ${v.font}'`])]);
  await shown();
};

/* ---------- 上传：可以一次选几份，题目和答案分开的自动配成一套 ---------- */
async function linesOf(f) {
  const n = f.name;
  let l;
  if (/\.pdf$/i.test(n)) l = await readPaper(new Uint8Array(await f.arrayBuffer()));
  else if (/\.docx$/i.test(n)) {
    const b = new FormData();
    b.append("file", f);
    l = (await api("/api/yati/docx", b)).lines;
  } else if (/\.txt$/i.test(n)) l = (await f.text()).split("\n");
  else throw Error("只能读 PDF、.docx 和 .txt。老的 .doc 请先另存为 .docx");
  l = l.map((x) => x.trim()).filter(Boolean);
  if (!l.length) throw Error("没有读到文字。这份可能是扫描件，现在还不支持");
  return l;
}
const readFiles = (files) => once(readAll)(files);
async function readAll(files) {
  const type = U.type,
    got = [],
    notes = [];
  files = [...files].sort((a, b) => a.name.localeCompare(b.name, "zh", { numeric: true }));
  for (const [i, f] of files.entries()) {
    toast(files.length > 1 ? `正在读第 ${i + 1} 份，共 ${files.length} 份` : "正在读取文件", true);
    try {
      got.push([f.name, await linesOf(f)]);
    } catch (e) {
      console.warn(e);
      notes.push(`“${f.name}”${/[一-龥]/.test(e.message) ? e.message : "没有读出来，换一份试试"}`);
    }
  }
  if (type !== "押题") {
    if (!got.length) return toast(notes[0]);
    setText(type, got.flatMap(([n, l]) => (/\.pdf$/i.test(n) ? joinLines(l) : l)).join("\n"));
    if (U.type === type && !U.doc) shell();
    if (U.inn[type].text.length < MAX) toast(notes[0] || "读进来了，左边的文字可以再改。");
    return;
  }
  // 上次没配上的，和这次传的一起配
  const names = got.map(([n]) => n),
    kinds = got.map(([n, l]) => readKind(n, l)),
    r = pairUp([...U.wait.filter((x) => !names.includes(x.name)), ...kinds]);
  notes.push(...r.notes.map((t) => (/没有认出/.test(t) && /\.docx/i.test(t) ? `${t}。Word 里自动编的题号读不出来，另存为 PDF 再传一次` : t)));
  U.wait = r.left;
  await saveSets(r.sets, notes);
}
/** 把读好的卷子存进来，再把每一份读得怎么样写在左边 */
async function saveSets(sets, notes) {
  const done = [];
  let first = null;
  // 按第几套排；同一次传的，有一份写了考试名，别的也用它
  sets.sort((a, b) => (setNo(a.title) || 99) - (setNo(b.title) || 99));
  const exam = U.ticket?.exam_name || sets.find((s) => s.exam)?.exam || "";
  for (const s of sets) {
    const lack = s.qs.filter((q) => q.skip === "没找到答案").map((q) => q.no),
      ok = s.qs.filter((q) => !q.skip).length;
    try {
      if (!ok) throw Error("没有认出能用的题目。每道题要有题号、A 到 D 选项和答案");
      const r = await api("/api/yati/papers", { title: s.title, exam: s.exam || exam, qs: s.qs });
      U.papers = r.papers;
      first ??= r.paper;
      const w = Object.keys(r.paper.notes).length;
      done.push(
        `${r.paper.title}：${s.qs.length} 道题${s.from.length > 1 ? `，答案对上 ${s.qs.length - lack.length} 道` : ""}，${ok} 道能用${lack.length ? `。第 ${lack.join("、")} 题没找到答案` : ""}${r.existed ? `。以前传过${w ? `，${w} 道批注直接用上了` : ""}` : ""}`,
      );
    } catch (e) {
      notes.push(`“${s.from.join("”和“")}”${/[一-龥]/.test(e.message) ? e.message : "没有存进去，再传一次试试"}`);
    }
  }
  U.report = { done, notes };
  if (first) setPaper(first);
  if (!U.doc) shell();
  const n = done.length;
  toast(n > 1 ? `${n} 份卷子都传好了，在左边切换。` : n ? "传好了。" : U.wait.length && !notes.length ? "还差另一半，见左边的提示。" : notes[0] || "没有读到能用的内容。");
}
const KIND = { q: "只有题目", a: "只有答案" };
/** 刚才传得怎么样，还有哪几份没配上 */
function reportBox() {
  const { done = [], notes = [] } = U.report || {},
    qs = U.wait.filter((f) => f.kind === "q"),
    as = U.wait.filter((f) => f.kind === "a");
  if (!done.length && !notes.length && !U.wait.length) return "";
  const both = qs.length && as.length;
  return `<div class="box" id="report" style="margin-top:10px">${done.map((t) => `<p>${esc(t)}。</p>`).join("")}${notes.map((t) => `<p class="used">${esc(t)}。</p>`).join("")}${
    U.wait.length
      ? `<p><b>${both ? "这几份没法自动配对，你来选一下" : qs.length ? "还差答案，再传答案文件就会自动配上" : "还差题目，再传题目文件就会自动配上"}</b></p>${U.wait.map((f, i) => `<p>${esc(f.name)}<br><span class="mut">${KIND[f.kind]}，${f.n} 道</span>${f.kind === "q" && as.length ? `<select data-pair="${i}" aria-label="${esc(f.name)}的答案"><option value="">选它的答案</option>${U.wait.map((a, j) => (a.kind === "a" ? `<option value="${j}">${esc(a.name)}</option>` : "")).join("")}</select>` : ""}<button data-a="drop" data-v="${i}" class="txt">不要这份</button></p>`).join("")}`
      : ""
  }${U.wait.length ? "" : '<button data-a="okay" class="txt">知道了</button>'}</div>`;
}

/* ---------- 顶上一条 ---------- */
const bar = () =>
  `<header><nav aria-label="做图">${[
    ["cover", "首图"],
    ["inner", "次图"],
    ["done", "做好的图"],
  ]
    .map(([k, n]) => `<button data-a="view" data-v="${k}" ${U.view === k ? 'aria-current="page"' : ""}>${n}</button>`)
    .join(
      "",
    )}</nav>${U.ticket ? `<a href="/tickets/${U.ticket.id}#${U.view === "cover" ? "cover" : "inner"}" target="_top">回到选题单：${esc(U.ticket.exam_name)}</a>` : ""}<label for="exam">在做的考试</label><input id="exam" maxlength="30" value="${esc(U.exam)}" placeholder="填考试名"></header>`;
const shell = () => {
  // 换页了，上一页还没排完的缩略图不再排
  gen++;
  if (U.view === "done") shellDone();
  else if (U.doc && sideOf(U.doc) === U.view) shellEdit();
  else shellPick();
  keep();
};
/** 把正在改的那套放到一边，改过的留着让人接着改 */
function aside() {
  if (U.doc && (U.dirty || U.docId)) U.last[sideOf(U.doc)] = { doc: U.doc, id: U.docId };
  U.doc = U.docId = null;
  U.sel = U.edit = U.blk = null;
  if (history.state?.edit) history.replaceState(null, "");
}

/* ---------- 左边：首图和其他次图的文案 ---------- */
const MAX = 15000;
const chkHtml = (w) => (w.length ? w.map((t) => `<li class="w">${esc(t)}</li>`).join("") : "<li>没有谐音字和夸大的说法</li>");
/** 换了考试：没手动改过的首图大字和标题跟着换 */
function syncExam() {
  if (U.cov?.say != null) sayCover(U.cov.say);
  for (const k in U.inn) if (U.inn[k].auto) U.inn[k].title = TITLE[k](examOr());
}
/** 手动改过的文案里写着原来的考试名，也换成现在的。从开始改之前的样子算起，一个字一个字打也不会换乱 */
const examWas = () => ({ name: examOr(), cov: { ...U.cov }, inn: J(Object.fromEntries(Object.entries(U.inn).map(([k, o]) => [k, { title: o.title, sub: o.sub, auto: o.auto }]))) });
function renameExam(was) {
  const f = (t) => (t || "").replaceAll(was.name, () => examOr());
  if (U.cov.say == null) for (const k of ["big", "key", "small"]) U.cov[k] = f(was.cov[k]);
  for (const k in was.inn) if (U.inn[k]) Object.assign(U.inn[k], was.inn[k].auto ? {} : { title: f(was.inn[k].title) }, { sub: f(was.inn[k].sub) });
  syncExam();
}
const examOr = () => U.exam.trim() || "考试名称";
/** 首图文案。say 记着用的是哪一句现成的说法，换考试时跟着换；自己改过就不动 */
const sayCover = (i) => Object.assign(U.cov, SAY[i](examOr()), { say: i });
const coverLeft = () => {
  const c = U.cov;
  return `<div><label for="big">首图大字，一行一句</label><textarea id="big" rows="4" maxlength="200">${esc(c.big)}</textarea></div>
<div><label for="key">要突出的词</label><input id="key" value="${esc(c.key)}" maxlength="20" placeholder="比如 10篇"></div>
<div><label for="small">小字，可以不填</label><input id="small" value="${esc(c.small)}" maxlength="40"></div>
<div><span class="lb">颜色</span><div class="dots">${PAL.map((p, i) => `<button class="dot" data-a="pal" data-v="${i}" aria-pressed="${!c.mix && i === c.pal}" aria-label="${p.n}色" style="background:${p.bg}"></button>`).join("")}</div></div>
<div><span class="lb">换个说法</span><div class="seg">${SAY.map((f, i) => `<button data-a="say" data-v="${i}">${esc(f(examOr()).big.replace(/\n/g, " "))}</button>`).join("")}</div></div>
<ul class="chk" id="lchk">${chkHtml(words(c.big + c.small))}</ul>`;
};
/** 这一类次图的文案。第一次打开先放一份示例，看得到样子 */
const innOf = (t) => (U.inn[t] ??= { title: TITLE[t](examOr()), auto: true, sub: SAMPLE[t].sub, text: SAMPLE[t].text, sample: true, th: 0, bs: toBlocks(t, SAMPLE[t].text) });
const setText = (t, v) => {
  const o = innOf(t);
  if (v.length >= MAX) toast(`文字太长，一套图放不下，先用前 ${MAX} 个字。`);
  o.text = v.slice(0, MAX);
  o.sample = false;
  o.bs = toBlocks(t, o.text);
};
const typeSeg = () =>
  `<div><span class="lb">内容类型</span><div class="seg">${TYPES.map((x) => `<button data-a="type" data-v="${x}" aria-pressed="${x === U.type}">${x}</button>`).join("")}</div></div>`;
const innLeft = () => {
  const o = innOf(U.type);
  return `<div><label for="text">${U.type === "考情" ? "粘贴考情" : "粘贴文案"}</label>${o.sample ? '<p class="used" id="smp">现在是示例，换成你的内容。</p>' : ""}<textarea id="text" rows="10">${esc(o.text)}</textarea><div class="row" style="margin-top:8px"><button data-a="file">上传 PDF 或 Word</button></div>
<p class="mut" style="margin-top:6px">${U.type === "考情" ? "时间写成“12月26日 笔试”，表格写成“行测｜数量关系｜10题”。" : "“一、”开头是小标题，**两个星号**中间的字会突出。"}</p></div>
<div><label for="title">图上的标题</label><input id="title" value="${esc(o.title)}" maxlength="40"></div><div><label for="sub">副标题</label><input id="sub" value="${esc(o.sub)}" maxlength="40"></div>`;
};

/* ---------- 左边：试卷、批注、选题 ---------- */
function paperBox() {
  const p = U.paper,
    one = U.papers.find((x) => x.id === p?.id);
  return `<div><label for="paper">带答案的试卷</label>${U.papers.length ? `<select id="paper">${p ? "" : '<option value="">选一份传过的</option>'}${U.papers.map((x) => `<option value="${x.id}" ${x.id === p?.id ? "selected" : ""}>${esc(x.title)}（还剩 ${x.id === p?.id ? usable().filter((q) => !usedBy(q.src)).length : x.left} 道${x.who ? `，${esc(x.who)}传的` : ""}）</option>`).join("")}</select>` : ""}<div class="row" style="margin-top:8px"><button data-a="file" ${p ? "" : 'class="go"'}>上传试卷 PDF 或 Word</button>${one?.can_delete ? '<button data-a="delpaper" class="txt">删掉这份</button>' : ""}</div><p class="mut" style="margin-top:6px">可以一次选几份。题目和答案分开的，两个文件一起选。</p>${reportBox()}`;
}
/** 这份卷子做过几套、还能做几套 */
function leftLine() {
  const free = usable().filter((q) => !usedBy(q.src)).length,
    sets = new Set(Object.values(U.used).flatMap((l) => l.map((x) => x.doc))).size,
    per = U.batch?.length,
    more = per ? Math.floor(free / per) : 0;
  return `${sets ? `这份卷子全组做过 ${sets} 套，` : ""}还有 ${free} 道没人用过${per ? (more ? `，按 ${U.h.pages} 张一套，大约还能做 ${more} 套` : "，不够再做一整套，可以传新卷子") : ""}。存好或下载以后，用过的题不会再抽到。`;
}
function leftBox() {
  const p = U.paper;
  if (!p) return paperBox() + '<p class="mut" style="margin-top:8px">要带答案和逐题解析。传一次全组都能用。</p></div>';
  const h = U.h,
    ok = usable(),
    bad = {},
    cnt = (s) => ok.filter((q) => q.sec === s).length;
  p.qs.forEach((q) => {
    if (q.skip) (bad[q.skip] ??= []).push(q.no);
  });
  return (
    paperBox() +
    `<p style="margin:8px 0 0">读到 ${p.qs.length} 道题，${ok.length} 道能用。</p>${
      Object.keys(bad).length
        ? `<details><summary>${p.qs.length - ok.length} 道先不用，看原因</summary><p class="mut">${Object.entries(bad)
            .map(([k, l]) => `${esc(k)}：第 ${l.join("、")} 题`)
            .join("<br>")}</p></details>`
        : ""
    }</div>
<div><label for="htitle">每张图上的标题</label><input id="htitle" value="${esc(h.title)}" maxlength="40"></div>
<div class="box" id="ai">${aiBox()}</div>
<div><span class="lb">选题</span><div class="seg"><button data-a="mode" data-v="auto" aria-pressed="${h.mode === "auto"}">随机抽</button><button data-a="mode" data-v="pick" aria-pressed="${h.mode === "pick"}">自己选</button></div></div>
${
  h.mode === "auto"
    ? `<div><span class="lb">从哪些模块抽</span><div class="seg">${secsOf(p)
        .map(
          (s) =>
            `<button data-a="sec" data-v="${esc(s)}" aria-pressed="${h.secs.includes(s)}" ${cnt(s) ? "" : 'disabled title="这个模块的题都要带材料，先不支持"'}>${esc(s)} ${cnt(s)}</button>`,
        )
        .join("")}</div></div>
<div><span class="lb">做几张</span><div class="seg">${[1, 2, 3, 4, 5, 6].map((n) => `<button data-a="pages" data-v="${n}" aria-pressed="${n === h.pages}" aria-label="${n} 张">${n}</button>`).join("")}</div></div>
<div><button class="go" data-a="redraw" style="width:100%">换一批题</button><p class="mut" id="left" style="margin-top:6px">${leftLine()}</p></div>`
    : `<div><p style="margin:0 0 6px">已选 ${h.pick.length} 道</p><div class="ql">${secsOf(p)
        .map(
          (s) =>
            `<div class="h">${esc(s)}</div>` +
            p.qs
              .filter((q) => q.sec === s)
              .map(
                (q) =>
                  `<label class="${q.skip ? "off" : ""}"><input type="checkbox" data-hq="${q.src}" ${h.pick.includes(q.src) ? "checked" : ""} ${q.skip ? "disabled" : ""}><span>${q.no}. ${esc(q.q[0].slice(0, 32))}${q.q[0].length > 32 ? "…" : ""}${q.skip ? `<br><span class="mut">${esc(q.skip)}</span>` : usedBy(q.src) ? `<br><span class="used">${esc(usedBy(q.src))}用过</span>` : ""}</span></label>`,
              )
              .join(""),
        )
        .join("")}</div></div>`
}`
  );
}
/** 图上用到的题里，还没有批注、又有解析可以压缩的 */
const lacking = (srcs, notes) => srcs.filter((s) => !notes[s] && U.paper.qs[s - 1]?.e);
const aiBar = () =>
  `<p><b>AI 正在把解析压缩成批注</b></p><div class="prog"><i style="width:${Math.round(((AI.ok + AI.bad) / AI.all) * 100)}%"></i></div><p>写好 ${AI.ok} 道，共 ${AI.all} 道。</p><button data-a="aistop">停下</button>`;
function aiBox() {
  if (AI.run) return aiBar();
  const { notes } = U.paper,
    b = U.batch,
    n = b?.length,
    left = b && lacking(b, notes).length,
    none = b?.filter((s) => !notes[s] && !U.paper.qs[s - 1]?.e).length;
  let t = "正在排版";
  if (!b) t = U.cur.order.length || U.cur.fix.length ? t : "还没有选题。";
  else if (left) t = `这一批 ${n} 道题，${n - left - none ? `${n - left - none} 道已经有批注，` : ""}还差 ${left} 道。没写的只圈关键词、标答案。`;
  else t = n > none ? `这一批 ${n - none} 道题的批注都有了。` : "";
  return `<label class="ck"><input type="checkbox" id="hmarks" ${U.h.marks ? "checked" : ""}>显示批注</label><p>${t}${none ? `${t ? "另外" : "这一批"}有 ${none} 道没有解析，AI 不写。` : ""}</p>${b && left ? `<button class="go" data-a="airun">让 AI 写这 ${left} 道</button>` : b && n > none ? '<button data-a="aiagain">重写这一批</button>' : ""}<p class="mut" style="margin-top:8px">只写排在图上的题。写过的全组共用，不会重复写。</p>`;
}
const typing = () => document.activeElement?.isContentEditable,
  inBox = () => $("#hbox")?.contains(document.activeElement?.closest?.("input:not([type=checkbox]),textarea"));
const refreshLeft = () => {
  const b = $("#hbox");
  if (b && !inBox()) {
    const y = $(".ql")?.scrollTop;
    b.innerHTML = leftBox();
    if (y && $(".ql")) $(".ql").scrollTop = y;
  } else if ($("#ai")) $("#ai").innerHTML = aiBox();
  if (U.doc && !typing()) frame();
};
const redraw = () => {
  drawQs();
  refreshLeft();
  grid();
};

/* ---------- 中间：8 版预览 ---------- */
function shellPick() {
  const cover = U.view === "cover",
    hand = !cover && U.type === "押题",
    l = U.last[U.view],
    tools = cover
      ? '<button data-a="mix">每款换个颜色</button>'
      : hand
        ? ""
        : `<div class="row"><span class="mut">颜色</span><div class="dots">${TH.map((p, i) => `<button class="dot" data-a="th" data-v="${i}" aria-pressed="${i === innOf(U.type).th}" aria-label="${p.k}色" style="background:${p.a}"></button>`).join("")}</div></div>`,
    hint = cover
      ? `${COV.length} 种版式，每种 ${PAL.length} 个颜色。点一款进去改字、拖动、换图。`
      : hand
        ? "同一批题排成 8 版，每人挑不同的一版。手写字、答案位置、笔色进去后还能再换。"
        : "同一份内容排出 8 个版本。点一种进去，直接在图上改字。";
  app.innerHTML = `${bar()}<div class="body"><aside class="left" aria-label="放内容">${cover ? coverLeft() : `${typeSeg()}${hand ? `<div id="hbox">${leftBox()}</div>` : innLeft()}`}</aside><section class="mid"><div class="row sp"><h1>${cover ? "挑一款首图" : hand ? "挑一版手写批注" : "挑一种排版"}</h1>${tools}</div><p class="mut" id="hint">${hint}</p>${hand ? missing() : ""}${l ? `<p class="again">刚才那套“${typeOf(l.doc)} ${styleName(l.doc)}”还留着。<button data-a="resume">接着改</button></p>` : ""}<div class="grid" id="grid"></div></section></div>`;
  grid();
}
const missing = () => {
  const l = HF.filter(([k]) => !U.fams.has("WB Hand " + k)).map((x) => x[1]);
  return l.length ? `<p class="used" style="margin-top:8px">有 ${l.length} 款手写字没装上（${l.join("、")}），先用别的代替。主机上关掉工作台窗口再打开，会重新装一次。</p>` : "";
};
let gen = 0;
async function grid() {
  const g = ++gen,
    el = $("#grid");
  if (!el) return;
  if (U.view === "cover") return coverGrid(g, el);
  if (U.type !== "押题") return innGrid(g, el);
  if (!U.paper) {
    el.innerHTML = '<p class="mut">先在左边上传一份带答案的试卷，这里会自动排出 8 版。</p>';
    return;
  }
  if (!U.cur.order.length && !U.cur.fix.length) {
    el.innerHTML = `<p class="mut">${U.h.mode === "pick" ? "在左边勾上要用的题，这里就会排出 8 版。" : "没人用过的题已经抽完了。换几个模块，或者改成“自己选”。"}</p>`;
    return;
  }
  el.innerHTML = VS.map((v, i) => `<button class="card" data-a="open" data-v="${i}"><div class="th"></div><b>${v.n}</b><span class="mut">正在排版</span></button>`).join("");
  scale();
  const on = new Set();
  for (const i of VS.keys()) {
    const d = mkDoc(i);
    await docFonts(d);
    await tick();
    if (g !== gen) return;
    const r = pagesOf(d),
      c = el.children[i],
      u = styleBy(i),
      s = c.lastElementChild;
    c.querySelector(".th").innerHTML = `<div class="pg">${r.pages[0]}</div>`;
    s.textContent = `${r.pages.length} 张，${r.used.flat().length} 道题${u ? `，${u}今天用过` : ""}`;
    s.classList.toggle("used", !!u);
    scale();
    r.used.flat().forEach((x) => on.add(x));
  }
  // 8 版用的是同一批题，AI 写一次，8 版都有
  U.batch = [...on];
  if ($("#ai") && !AI.run) $("#ai").innerHTML = aiBox();
  if ($("#left")) $("#left").textContent = leftLine();
}

/** 右下角的字：谁今天用过这一版 */
const usedLine = (t, u) => `<span class="mut${u ? " used" : ""}">${esc(u ? `${t}，${u}今天用过` : t)}</span>`;
async function coverGrid(g, el) {
  const c = U.cov;
  await Promise.all([fonts(c.big + c.small + "必看密封线备忘录完成考前备头条月", FAMS), shown()]);
  if (g !== gen) return;
  const mine = U.tpls.map(
      (t, i) =>
        `<div><button class="card" data-a="mine" data-v="${i}">${th(coverHtml(refill(t.doc, c)))}<b>${esc(COV[t.doc.tpl]?.n || "模板")}</b><span class="mut">${esc(t.who)}存的模板</span></button>${t.can_delete ? `<button data-a="deltpl" data-v="${i}" class="txt">删掉模板</button>` : ""}</div>`,
    ),
    all = COV.map((t, i) => {
      const p = c.mix ? (i * 5 + c.off) % PAL.length : c.pal;
      return `<button class="card" data-a="open" data-v="${i}" data-p="${p}">${th(coverHtml(mkCover(i, p, c)))}<b>${t.n}</b>${usedLine(PAL[p].n + "色", styleBy(i, "首图"))}</button>`;
    });
  el.innerHTML = [...mine, ...all].join("");
  scale();
}
const innDoc = (style) => {
  const o = innOf(U.type);
  return { kind: "inner", type: U.type, style, th: o.th, dz: 0, sample: o.sample, m: { title: o.title, sub: o.sub, info: [U.type, examOr(), "建议收藏"] }, bs: J(o.bs), ov: {} };
};
async function innGrid(g, el) {
  if (!innOf(U.type).bs.length) {
    el.innerHTML = '<p class="mut">还没有内容。粘贴文案，或者上传一份资料。</p>';
    return;
  }
  const t = U.type,
    list = FOR[t];
  el.innerHTML = list.map((i) => `<button class="card" data-a="open" data-v="${i}"><div class="th"></div><b>${S[i].name}</b><span class="mut">正在排版</span></button>`).join("");
  scale();
  await docFonts(innDoc(list[0]));
  for (const [k, i] of list.entries()) {
    await tick();
    if (g !== gen) return;
    const r = pagesOf(innDoc(i)),
      c = el.children[k];
    c.querySelector(".th").innerHTML = `<div class="pg">${r.pages[0]}</div>`;
    c.lastElementChild.outerHTML = usedLine(`${r.pages.length} 张`, styleBy(i, t));
    scale();
  }
}

/* ---------- 改图 ---------- */
/** dirty：这套图改过，返回时要留着让人接着改 */
const openDoc = (d, id, dirty) => {
  for (const k in d.ov) d.ov[k] = d.ov[k].filter(Boolean);
  if (d.els) d.els = d.els.filter(Boolean);
  U.doc = d;
  U.docId = id || null;
  U.dirty = !!dirty;
  U.sel = U.edit = U.blk = null;
  U.page = 0;
  U.hist = [];
  U.fut = [];
  U.view = sideOf(d);
  if (U.view === "inner") U.type = typeOf(d);
  delete U.last[U.view];
  // 浏览器的后退键也能从改图回到挑版式
  if (!history.state?.edit) history.pushState({ edit: 1 }, "");
  shell();
};
function shellEdit() {
  const k = U.doc.kind;
  app.innerHTML = `${bar()}<div class="body">${k === "cover" ? "" : '<nav class="pages" id="pages" aria-label="每一张"></nav>'}<section class="work"><div class="bar"><button data-a="back">← 返回挑版式</button><button data-a="undo" id="undo">撤销</button><button data-a="redo" id="redo">重做</button><span class="mut grow">${k === "cover" ? "点一下选中，再点一下改字。可以拖动，拉圆点改大小。" : k === "inner" ? "点图上的字就能改，改完自动重新排版。" : "印刷字和手写字都能点开改。选中几个字，可以圈、划线、划掉。"}</span></div><div class="desk" id="desk"><div id="stage"></div></div></section><aside class="right" id="right" aria-label="调整"></aside></div>`;
  stage();
  right();
}
const place = () => {
  const k = $("#desk"),
    s = $("#stage");
  if (!s) return;
  const z = Math.min((k.clientWidth - 36) / W, (k.clientHeight - 36) / H);
  U.z = z;
  U.ox = (k.clientWidth - W * z) / 2;
  U.oy = (k.clientHeight - H * z) / 2;
  if (z <= 0) return;
  s.style.transform = `translate(${U.ox}px,${U.oy}px) scale(${z})`;
  frame();
};
function stage() {
  const d = U.doc;
  if (!d || !$("#stage")) return;
  const r = pagesOf(d);
  if (r.hidden) return;
  U.page = Math.max(0, Math.min(U.page, r.pages.length - 1));
  U.busy = true;
  $("#stage").innerHTML = withOv(d, U.page, r.pages[U.page] || "<div></div>");
  U.busy = false;
  $("#stage")
    .querySelectorAll("[data-f]")
    .forEach((e) => {
      e.contentEditable = "true";
      e.spellcheck = false;
    });
  if ($("#pages"))
    $("#pages").innerHTML = r.pages.map((p, i) => `<button data-a="page" data-v="${i}" aria-current="${i === U.page}">${th(withOv(d, i, p))}第 ${i + 1} 张</button>`).join("");
  $("#undo").disabled = !U.hist.length;
  $("#redo").disabled = !U.fut.length;
  scale();
  place();
}
const els = () => (U.doc.kind === "cover" ? U.doc.els : ((U.doc.ov ??= {})[U.page] ??= [])),
  cur = () => (U.doc && U.sel ? els().find((e) => e.id === U.sel) : undefined);
/** 图上的一道题或一段 */
const blkSel = (b) => (U.doc.kind === "inner" ? `#stage [data-b="${b}"]` : `#stage .q[data-b="${b}"]`),
  blkOk = () => !!(U.doc && U.blk != null && (U.doc.kind === "inner" ? U.doc.bs[U.blk] : U.doc.qs?.[U.blk]));
const push = () => {
  U.dirty = true;
  U.hist.push(ser4(U.doc));
  if (U.hist.length > 50) U.hist.shift();
  U.fut = [];
};
const change = (f, part) => {
  if (!U.doc) return;
  push();
  f(U.doc);
  stage();
  if (part) checks();
  else right();
};
/* 选中框和题目上的浮动按钮 */
function frame() {
  document.querySelectorAll("#sel,#tool,.gl").forEach((e) => e.remove());
  const k = $("#desk");
  if (!k) return;
  if (U.sel) {
    const n = $(`#stage [data-e="${U.sel}"]`),
      e = cur();
    if (!n || !e) {
      U.sel = null;
      right();
      return;
    }
    k.insertAdjacentHTML(
      "beforeend",
      `<div id="sel" style="left:${U.ox + n.offsetLeft * U.z}px;top:${U.oy + n.offsetTop * U.z}px;width:${n.offsetWidth * U.z}px;height:${n.offsetHeight * U.z}px;transform:rotate(${e.rot || 0}deg)"><i data-h="e"></i><i data-h="se"></i></div>`,
    );
    return;
  }
  const n = U.blk != null && U.doc.kind !== "cover" && $(blkSel(U.blk));
  if (!n) return;
  const R = n.getBoundingClientRect(),
    K = k.getBoundingClientRect();
  k.insertAdjacentHTML(
    "beforeend",
    U.doc.kind === "inner"
      ? '<div id="tool"><button data-a="bold">标重点</button><button data-a="up">上移</button><button data-a="down">下移</button><button data-a="add">下面加一段</button><button data-a="delb">删掉</button></div>'
      : `<div id="tool">${[
          ["o", "圈"],
          ["u", "划线"],
          ["s", "划掉"],
          ["h", "荧光"],
          ["", "擦掉笔迹"],
        ]
          .map(([v, t]) => `<button data-a="mark" data-v="${v}">${t}</button>`)
          .join(
            "",
          )}<i class="sep"></i><button data-a="note">加批注</button><button data-a="aione">AI 重写</button><i class="sep"></i><button data-a="swap">换一道</button><button data-a="del">删掉</button></div>`,
  );
  const t = $("#tool");
  t.style.left = Math.max(6, Math.min(k.clientWidth - t.offsetWidth - 6, R.left - K.left)) + "px";
  t.style.top = Math.max(6, R.top - K.top - t.offsetHeight - 14) + "px";
}
/* 图上的文字变回文案，粗体变回两个星号 */
const ser = (n) =>
  [...n.childNodes]
    .map((c) =>
      c.nodeType === 3
        ? c.data
        : c.nodeName === "BR"
          ? "\n"
          : c.nodeName === "B" && c.dataset.r
            ? c.textContent
              ? `**${ser(c).replace(/\*\*/g, "")}**`
              : ""
            : (/DIV|P/.test(c.nodeName) ? "\n" : "") + ser(c),
    )
    .join("");
const clean = (t) => {
  t = t.replace(/\n/g, "").replace(/\u00a0/g, " ");
  return t === PH ? "" : t;
};
/* 印刷字 h|题|q或o|第几行，标题 h|title；手写字 n|题|m或side或block|第几条|第几行 */
const getF = (k) => {
  const d = U.doc,
    p = k.split("|");
  if (!d) return "";
  if (d.kind === "inner") return innF(d, k) ?? "";
  if (p[0] === "h") return (p[1] === "title" ? d.title : d.qs[p[1]]?.[p[2]][p[3]]) ?? "";
  const n = d.notes[p[1]];
  if (!n) return "";
  return (p[2] === "m" ? n.m?.[p[3]]?.[4] : p[2] === "side" ? n.side?.[p[3]]?.[1] : n.block?.[p[3]]?.[2][p[4]]) ?? "";
};
/* 其他次图上的字：m.title、m.info.0、b.段.t、b.段.part.从哪.多长、b.段.rows.行.列、b.段.items.个.列。给了 v 就是改 */
const innF = (d, k, v) => {
  const p = k.split("."),
    set = (o, i) => (v === undefined || !o ? o?.[i] : (o[i] = v));
  if (p[0] === "m") return p[1] === "info" ? set(d.m.info, p[2]) : set(d.m, p[1]);
  const b = d.bs[p[1]];
  if (!b) return "";
  if (p[2] === "part") {
    const a = +p[3],
      z = a + +p[4];
    if (v !== undefined) b.t = b.t.slice(0, a) + v + b.t.slice(z);
    return b.t.slice(a, z);
  }
  if (p[2] === "items") return set(b.items[p[3]], p[4]);
  if (p[2] !== "rows") return set(b, p[2]);
  // 合并的格子要一起改
  if (v !== undefined && p[4] === "g") {
    const g = b.rows[p[3]].g;
    for (let i = +p[3]; b.rows[i]?.g === g; i++) b.rows[i].g = v;
    return v;
  }
  return set(b.rows[p[3]], p[4]);
};
const setF = (k, v) => {
  const d = U.doc,
    p = k.split("|");
  if (d.kind === "inner") {
    d.sample = false;
    innF(d, k, v);
    return;
  }
  if (p[0] === "h") {
    if (p[1] === "title") d.title = v;
    else if (d.qs[p[1]]) d.qs[p[1]][p[2]][p[3]] = v;
    return;
  }
  const n = d.notes[p[1]];
  if (!(p[2] === "m" ? n?.m : p[2] === "side" ? n?.side : n?.block)?.[p[3]]) return;
  v = v.trim();
  if (p[2] === "m") {
    if (v) n.m[p[3]][4] = v;
    else n.m[p[3]].length = 4;
  } else if (p[2] === "side") {
    if (v) n.side[p[3]][1] = v;
    else n.side.splice(p[3], 1);
  } else {
    const b = n.block[p[3]];
    if (v) b[2][p[4]] = v;
    else {
      b[2].splice(p[4], 1);
      if (!b[2].length) n.block.splice(p[3], 1);
    }
  }
};
const openNote = (e, k) => {
  const v = getF(k) || PH;
  document.querySelectorAll("#stage .hw").forEach((x) => {
    if (x !== e && x.dataset.f === k) x.style.visibility = "hidden";
  });
  if (e.textContent !== v || e.children.length) {
    e.textContent = v;
    const s = getSelection();
    s.selectAllChildren(e);
    if (v !== PH) s.collapseToEnd();
  }
};
/** 把正在改的字存下来。返回 true 表示有改动 */
function commit() {
  const a = document.activeElement;
  if (a?.dataset?.f && $("#stage")?.contains(a)) {
    const k = a.dataset.f,
      v = clean(ser(a));
    if (v !== getF(k)) {
      change(() => setF(k, v), true);
      return true;
    }
  }
  if (U.edit) {
    const n = $(`#stage [data-e="${U.edit}"] [data-t]`),
      id = U.edit;
    U.edit = null;
    if (n) {
      const v = ser(n).replace(/^\n|\n$/g, ""),
        e = els().find((x) => x.id === id);
      if (e && v !== e.text) {
        change(() => {
          e.text = v;
          shrink(e);
        });
        return true;
      }
      n.removeAttribute("contenteditable");
    }
  }
  return false;
}
/* 字写多了先缩小，不让一行断成两行 */
const shrink = (e) => {
  e.fs = Math.min(
    e.fs,
    ...e.text.split("\n").map((t) => fit(t.replace(/\*\*/g, "") || "一", `font-weight:${e.fw};font-family:${e.ff}`, e.w - (e.pad || 0) * 2 - 8, Math.ceil(e.fs), 40)),
  );
};
/* 标重点：选中的字套一层粗体，再选一次就取消 */
function bold() {
  const s = getSelection(),
    n = s.rangeCount && s.anchorNode && (s.anchorNode.nodeType === 3 ? s.anchorNode.parentElement : s.anchorNode),
    f = n && n.closest?.(U.doc?.kind === "inner" ? "[data-f],[data-t]" : "[data-t]");
  if (!f || s.isCollapsed) return toast("先选中要突出的几个字，再点“标重点”。");
  if (f.dataset.f && (!/^b\.\d+\.(t|part|v|rows\.\d+\.[cn])/.test(f.dataset.f) || U.doc.bs[f.dataset.f.split(".")[1]]?.type === "h"))
    return toast("标题和表头不用标重点，正文里的字可以标。");
  const old = n.closest("b[data-r]");
  if (old && f.contains(old)) old.replaceWith(...old.childNodes);
  else {
    const r = s.getRangeAt(0),
      b = document.createElement("b");
    b.dataset.r = "1";
    b.append(r.extractContents());
    r.insertNode(b);
  }
  commit();
}
/* 第一次在这道题上动笔时，把基本标记变成可以改的批注 */
const own = (d, s) => {
  d.marks = true;
  if (!d.notes[s]) d.seen.push(s);
  const n = (d.notes[s] ??= J(base(d.qs[s])));
  n.m ??= [];
  n.side ??= [];
  return n;
};
const focusF = (k) => {
  const n = $(`#stage [data-f="${k}"]`);
  if (n) n.focus();
  return !!n;
};
/* 换题、删题之前先把每一张放了哪些题定下来，别的题不跟着动 */
const freeze = (d) => {
  if (d.mode === "auto") {
    const u = pagesOf(d).used,
      on = u.flat();
    d.order = d.order.filter((s) => !on.includes(s)).concat(d.fix.flat().filter((s) => !on.includes(s)));
    d.fix = J(u);
  }
};

/* ---------- 右边 ---------- */
const FONTS = () => [
  ["黑体", SANS],
  ["宋体", SERIF],
  ["楷体", KAI],
  ...[
    ["快乐体", KL],
    ["黄油体", HY],
  ].filter((x) => U.fams.has(x[1].slice(1, -1))),
  ...HF.filter(([k]) => U.fams.has("WB Hand " + k)).map(([k, n]) => [n, `'WB Hand ${k}'`]),
];
const COLS = ["#161616", "#FFFFFF", "#D91F38", "#1F6FC4", "#1F8049", "#FFD84D", "#E8487F", "#C4500C"];
const colors = (a, v, none) =>
  `<div class="dots">${none ? `<button data-a="${a}" data-v="" aria-pressed="${!v}">无</button>` : ""}${COLS.map((c) => `<button class="dot" data-a="${a}" data-v="${c}" aria-pressed="${c === v}" aria-label="${c}" style="background:${c}"></button>`).join("")}<input type="color" data-c="${a}" value="${/^#\w{6}$/.test(v) ? v : "#888888"}" aria-label="自选颜色"></div>`;
const opts = (l, v) => l.map(([k, n]) => `<option value="${esc(k)}" ${String(k) === String(v) ? "selected" : ""}>${n}</option>`).join("");
const stripBox = (l, on) =>
  `<div class="strip">${l.map(([i, n]) => `<button data-a="style" data-v="${i}" aria-pressed="${i === on}" title="${n}" aria-label="${n}"><div class="th"></div></button>`).join("")}</div>`;
const coverPanel = (
  d,
) => `<div><h2>配色</h2><div class="dots">${PAL.map((p, i) => `<button class="dot" data-a="repal" data-v="${i}" aria-pressed="${i === d.pal}" aria-label="${p.n}色" style="background:${p.bg}"></button>`).join("")}</div></div>
<div><h2>只换背景</h2><div class="row"><input type="color" data-c="docbg" value="${/^#\w{6}$/.test(d.bg) ? d.bg : "#ffffff"}" aria-label="背景颜色"><button data-a="bgpic">用图片做背景</button>${d.bgi ? '<button data-a="nobg">去掉背景图</button>' : ""}</div></div>`;
const innPanel = (d) => `<div><h2>换样式，改过的字会保留</h2>${stripBox(
  FOR[d.type].map((i) => [i, S[i].name]),
  d.style,
)}</div>
<div><h2>颜色</h2><div class="dots">${TH.map((p, i) => `<button class="dot" data-a="dth" data-v="${i}" aria-pressed="${i === d.th}" aria-label="${p.k}色" style="background:${p.a}"></button>`).join("")}</div></div>
<div><h2>字号</h2><div class="seg">${[
  [-1, "小一点"],
  [0, "合适"],
  [1, "大一点"],
]
  .map(([v, n]) => `<button data-a="dz" data-v="${v}" aria-pressed="${v === d.dz}">${n}</button>`)
  .join("")}</div></div>`;
const handPanel = (d, v) => `<div><h2>换一版，改过的内容会保留</h2>${stripBox(
  VS.map((x, i) => [i, x.n]),
  d.style,
)}</div>
<div><label for="hfont">手写字</label><select id="hfont">${opts(
  HF.filter(([k]) => k === v.font || U.fams.has("WB Hand " + k)),
  v.font,
)}</select></div>
<div><label for="hans">答案写在哪</label><select id="hans">${opts(
  Object.entries(POS).map(([k, p]) => [k, p.n]),
  v.ans,
)}</select></div>
<div><label for="hink">笔的颜色</label><select id="hink">${opts(
  INK.map((p, i) => [i, p.n]),
  v.ink,
)}</select></div>
<div><span class="lb">题号</span><div class="seg"><button data-a="num" data-v="orig" aria-pressed="${d.num === "orig"}">按原卷</button><button data-a="num" data-v="seq" aria-pressed="${d.num === "seq"}">从 1 开始</button></div></div>`;
function right() {
  const d = U.doc,
    e = cur(),
    el = $("#right");
  if (!el || !d) return;
  if (e) {
    el.innerHTML = elPanel(e);
    return;
  }
  const v = d.kind ? null : cfg(d);
  el.innerHTML = `${d.kind === "cover" ? coverPanel(d) : d.kind === "inner" ? innPanel(d) : handPanel(d, v)}
<div><h2>加东西</h2><div class="seg"><button data-a="addt">文字</button><button data-a="addr">色块</button><button data-a="pic">图片</button>${STICK.map((s, i) => `<button data-a="adds" data-v="${i}">${s[0]}</button>`).join("")}</div></div>
<div><h2>检查</h2><ul class="chk" id="chk"></ul></div>
<div class="row">${U.ticket ? `<button class="go" data-a="put">${d.kind === "cover" ? "用作这篇的封面" : "放进这篇的次图"}</button>` : ""}<button class="${U.ticket ? "" : "go"}" data-a="save">存好</button>${d.kind === "cover" ? '<button data-a="png">下载图片</button><button data-a="tpl">存成模板</button>' : '<button data-a="png">下载这张</button><button data-a="zip">下载全套</button>'}<p class="mut">放进选题单和下载时会自动存一份${d.kind ? "" : "，这些题就算用过了"}。</p></div>`;
  checks();
  strip();
}
const elPanel = (e) => `<div class="row sp"><h2 style="margin:0">${{ t: "文字", r: "色块", s: "图形", i: "图片" }[e.k]}</h2><button data-a="none">选好了</button></div>
${
  e.k === "t"
    ? `<div><label for="etext">内容</label><textarea id="etext" rows="3">${esc(e.text)}</textarea><div class="row" style="margin-top:8px"><button data-a="bold">标重点</button></div></div><div class="row"><div class="grow"><label for="eff">字体</label><select id="eff">${opts(
        FONTS().map(([n, v]) => [v, n]),
        e.ff,
      )}</select></div><div style="width:92px"><label for="efs">字号</label><input id="efs" type="number" min="16" max="700" value="${Math.round(e.fs)}"></div></div>
<div><span class="lb">颜色</span>${colors("color", e.color)}</div><div><span class="lb">重点怎么突出</span><div class="seg">${[
        ["line", "划线"],
        ["color", "变色"],
        ["block", "底色"],
      ]
        .map(([k, n]) => `<button data-a="hl" data-v="${k}" aria-pressed="${e.hl === k}">${n}</button>`)
        .join("")}</div></div>${e.hl ? `<div><span class="lb">重点颜色</span>${colors("hc", e.hc)}</div>` : ""}
<div><span class="lb">位置和效果</span><div class="seg">${[
        ["left", "靠左"],
        ["center", "居中"],
        ["right", "靠右"],
      ]
        .map(([k, n]) => `<button data-a="al" data-v="${k}" aria-pressed="${e.al === k}">${n}</button>`)
        .join(
          "",
        )}<button data-a="fw" aria-pressed="${e.fw >= 700}">加粗</button><button data-a="st" aria-pressed="${!!e.st}">描边</button><button data-a="sh" aria-pressed="${!!e.sh}">阴影</button></div></div><div><span class="lb">文字底色</span>${colors("bg", e.bg || "", 1)}</div>`
    : e.k === "i"
      ? ""
      : `<div><span class="lb">颜色</span>${colors(e.k === "r" ? "bg" : "color", e.k === "r" ? e.bg : e.color)}</div>`
}
<div><label for="erot">旋转 ${Math.round(e.rot || 0)} 度</label><input id="erot" type="range" min="-45" max="45" value="${e.rot || 0}"></div><div class="seg"><button data-a="zu">往上一层</button><button data-a="zd">往下一层</button><button data-a="dup">复制</button><button data-a="rm">删掉</button></div>`;
let sg = 0;
async function strip() {
  if (!U.doc) return;
  const g = ++sg,
    d = J(U.doc),
    u = d.kind ? [] : pagesOf(d).used[0] || [];
  for (const b of document.querySelectorAll(".strip [data-a=style]")) {
    const i = +b.dataset.v,
      x = d.kind ? { ...d, style: i } : { ...d, style: i, font: fontFor(i), ans: "", ink: null, pages: 1, mode: "auto", fix: [u], order: [], num: "orig" };
    await docFonts(x);
    await tick();
    if (g !== sg || !b.isConnected) return;
    b.firstChild.innerHTML = `<div class="pg">${pagesOf(x).pages[0] || ""}</div>`;
    scale();
  }
}
const unseen = (d) =>
  !d.kind && d.marks
    ? pagesOf(d)
        .used.flat()
        .filter((s) => d.notes[s] && !d.seen.includes(s))
    : [];
const allSeen = () => {
  const n = unseen(U.doc).length;
  if (n) toast(`有 ${n} 道题的批注还没人看过。对一遍，再点右边的“批注我看过了”。`);
  return !n;
};
const dups = (d) => (d.kind ? [] : pagesOf(d).used.flat().filter(usedBy));
const liChecks = (w, ok) => w.map((t) => `<li class="w">${esc(t)}</li>`).join("") + ok.map((t) => `<li>${esc(t)}</li>`).join("");
/** 图上的字里有没有写着正在做的考试 */
const examIn = (t) => !U.exam.trim() || t.replace(/\s/g, "").includes(U.exam.trim());
function coverChecks(d) {
  const t = d.els.map((e) => e.text || "").join(" "),
    w = words(t),
    ok = w.length ? [] : ["没有谐音字和夸大的说法"],
    big = d.els.filter((e) => /^big/.test(e.role || "")),
    u = styleBy(d.tpl, "首图");
  if (big.some((e) => e.fs < 80)) w.push("大字太小，手机上看不清，少写几个字");
  else ok.push("手机上看得清");
  if (!examIn(plainT(t))) w.push(`图上没有“${U.exam.trim()}”，看看是不是上一个考试的`);
  if (/考试名称/.test(t)) w.push("“考试名称”还没换成真的考试名");
  if (u) w.push(`${u}今天也用了“${COV[d.tpl].n}”，换一款更稳`);
  else ok.push("同事今天没用过这一款");
  return liChecks(w, ok);
}
function innChecks(d) {
  const r = pagesOf(d),
    t = ser4([d.m, d.bs, d.ov]),
    w = words(t),
    ok = w.length ? [] : ["没有谐音字和夸大的说法"],
    n = d.m.title.match(/(\d+)\s*[篇条道]/),
    c = d.bs.filter((b) => b.type === "li" || b.type === "pt").length,
    u = styleBy(d.style, d.type);
  if (d.sample) w.push("图上还是示例内容，换成你的再发");
  w.push(...r.warn);
  if (!r.warn.length) ok.push("没有字被切掉");
  if (!d.m.title.trim()) w.push("没有写标题");
  if (r.pages.length > 17) w.push(`有 ${r.pages.length} 张，小红书一篇最多 18 张图，要删短一点`);
  if (n && c && +n[1] !== c) w.push(`标题写了 ${n[0]}，图里有 ${c} 条`);
  else if (n && c) ok.push(`标题写的 ${n[0]} 对得上`);
  if (!examIn(d.m.title)) w.push(`标题里没有“${U.exam.trim()}”，看看是不是上一个考试的`);
  if (/考试名称/.test(d.m.title)) w.push("“考试名称”还没换成真的考试名");
  if (u) w.push(`${u}今天也用了“${S[d.style].name}”，换一种更稳`);
  else ok.push("同事今天没用过这种样式");
  if (d.type === "考情") w.push("日期和题量对着公告再核一遍");
  return liChecks(w, ok);
}
function checks() {
  const el = $("#right #chk");
  if (!el || !U.doc) return;
  if (U.doc.kind) {
    el.innerHTML = (U.doc.kind === "cover" ? coverChecks : innChecks)(U.doc);
    return;
  }
  const d = U.doc,
    r = pagesOf(d),
    on = r.used.flat(),
    dup = dups(d),
    n = unseen(d).length,
    bare = on.filter((s) => !d.notes[s]).length,
    can = d.paper === U.paper?.id ? on.filter((s) => !d.notes[s] && U.paper.qs[s - 1]?.e).length : 0,
    ovt = Object.values(d.ov || {})
      .flat()
      .map((e) => e.text || "")
      .join(" "),
    bad = words([d.title, ovt, ...on.map((s) => ser4(d.notes[s] || ""))].join(" ")),
    u = styleBy(d.style),
    w = [...bad, ...r.warn],
    ok = [];
  if (!d.title.trim()) w.push("没有写标题");
  if (d.mode === "auto" && r.pages.length < d.pages) w.push(`没人用过的题只够排 ${r.pages.length} 张`);
  if (bare && d.marks && !AI.run && !can) w.push(`${bare} 道题没有批注，只圈了关键词、标了答案`);
  if (dup.length) w.push(`第 ${dup.map((s) => d.qs[s].no).join("、")} 题${[...new Set(dup.map(usedBy))].join("、")}用过，点题目可以换一道`);
  else ok.push("题目和同事不重复");
  if (u) w.push(`${u}今天也用了“${VS[d.style].n}”，换一版更稳`);
  if (!r.warn.length) ok.push("没有字被切掉，批注都放下了");
  if (!bad.length) ok.push("没有谐音字和夸大的说法");
  if (!n && d.marks) ok.push("批注有人看过了");
  el.innerHTML =
    (AI.run
      ? `<li class="w">AI 正在写批注，写好 ${AI.ok} 道，共 ${AI.all} 道<br><button data-a="aistop" style="margin-top:6px">停下</button></li>`
      : can && d.marks
        ? `<li class="w">${can} 道题还没有批注，只圈了关键词、标了答案<br><button data-a="airun" style="margin-top:6px">让 AI 写这 ${can} 道</button></li>`
        : "") +
    (n ? `<li class="w">${n} 道题的批注是 AI 写的，还没人看过<br><button data-a="seen" style="margin-top:6px">批注我看过了</button></li>` : "") +
    w.map((t) => `<li class="w">${esc(t)}</li>`).join("") +
    ok.map((t) => `<li>${esc(t)}</li>`).join("");
}

/* ---------- AI 写批注：只写排在图上的题，一次 5 道，三批一起写 ---------- */
const ask = (p, srcs, again, keep) => api(`/api/yati/papers/${p.id}/notes`, { srcs, again, keep }).then((r) => r.notes);
/** srcs：要写的题。again：已经有批注的也重写 */
async function aiRun(srcs, again) {
  const p = U.paper,
    c = { stop: false },
    todo = again ? srcs.filter((s) => p.qs[s - 1]?.e) : lacking(srcs, p.notes),
    jobs = [];
  if (AI.run) return toast("AI 还在写，等这一批写完。");
  for (let i = 0; i < todo.length; i += 5) jobs.push(todo.slice(i, i + 5));
  if (!jobs.length) return;
  AI.run = {
    abort() {
      c.stop = true;
    },
  };
  const run = AI.run;
  Object.assign(AI, { ok: 0, bad: 0, all: todo.length });
  const tell = () => {
    if ($("#ai")) $("#ai").innerHTML = aiBox();
    if (U.doc) checks();
  };
  refreshLeft();
  if (U.doc) checks();
  let err = "",
    streak = 0,
    gt;
  const land = (out) => {
    const put = (o) => {
      for (const s in out)
        if (again || !o.notes[s]) {
          o.notes[s] = J(out[s]);
          if (o.seen) o.seen = o.seen.filter((x) => x !== +s);
        }
    };
    put(p);
    if (U.paper !== p) return;
    put(U.cur);
    if (U.doc) {
      const d = U.doc;
      if (d.paper !== p.id) return;
      const mine = Object.fromEntries(Object.entries(out).filter(([s]) => d.qs[s]));
      out = mine;
      put(d);
      if (!typing())
        docFonts(d).then(() => {
          if (U.doc === d && !typing() && $("#stage")) {
            stage();
            checks();
          }
        });
    } else {
      clearTimeout(gt);
      gt = setTimeout(grid, 300);
    }
    keep();
  };
  const work = async () => {
    while (jobs.length && !c.stop) {
      const b = jobs.shift();
      try {
        const o = await ask(p, b, again, true),
          n = Object.keys(o).length;
        AI.ok += n;
        AI.bad += b.length - n;
        streak = 0;
        land(o);
      } catch (e) {
        AI.bad += b.length;
        err = e.message;
        if (/设置|余额|连不上|额度|登录/.test(err) || ++streak >= 3) c.stop = true;
      }
      if (AI.run === run) tell();
    }
  };
  await Promise.all([work(), work(), work()]);
  if (AI.run !== run) return;
  AI.run = null;
  refreshLeft();
  if (U.doc) checks();
  // 有了批注，个别版会多排进一道题，顺手补上
  if (!err && !AI.bad && !c.stop && !again && !U.doc && U.view === "inner") {
    await grid();
    if (U.batch && !AI.run && U.paper === p && lacking(U.batch, p.notes).length && lacking(U.batch, p.notes).length < 5) return aiRun(U.batch);
  }
  toast(err && !AI.ok ? err : err ? `写好 ${AI.ok} 道，都留着。没写完是因为：${err}` : `写好 ${AI.ok} 道${AI.bad ? `，${AI.bad} 道没通过核对，可以再点一次` : ""}。导出前对一遍。`);
}

/* ---------- 存、下载、放进选题单 ---------- */
/** 存一份，图上的题就算用过了。同事刚好抢先用了同一道题时不存，提醒换题 */
async function saveDoc() {
  await shown();
  const d = U.doc,
    r = await api("/api/yati/docs", {
      id: U.docId,
      kind: d.kind || "hand",
      type: typeOf(d),
      paper_id: d.paper || "",
      exam: U.exam,
      style: styleOf(d),
      srcs: d.kind ? [] : pagesOf(d).used.flat(),
      known: dups(d),
      doc: d.kind ? d : packed(d),
    });
  if (r.clash) {
    U.used = r.used;
    checks();
    const one = r.clash[0];
    U.blk = one.src;
    U.page = Math.max(
      0,
      pagesOf(d).used.findIndex((p) => p.includes(one.src)),
    );
    stage();
    toast(`第 ${r.clash.map((c) => d.qs[c.src]?.no).join("、")} 题刚刚被${[...new Set(r.clash.map((c) => c.who))].join("、")}用了。点“换一道”再存；一定要用的话，再点一次。`);
    return false;
  }
  U.docId = r.id;
  keep();
  return true;
}
const ready = async () => {
  commit();
  // 示例是编的，一个字没改就不能当成品
  const eg = U.doc.sample ? "图上还是示例内容，先换成你的。" : /考试名称/.test(ser4([U.doc.m, U.doc.els])) ? "图上的“考试名称”还没换成真的考试名，先改一下。" : "";
  if (eg) return toast(eg);
  return allSeen() && (await saveDoc());
};
const nameOf = (i) => `${U.exam.trim() || "图"}-${typeOf(U.doc)}${U.doc.kind === "cover" ? "" : i + 1}.png`.replace(/[\\/:*?"<>|]/g, "");
/** 要导出的每一张，先一次排好，导出途中切走也不受影响 */
const sheets = async () => {
  await docFonts(U.doc);
  return pagesOf(U.doc).pages.map((p, i) => withOv(U.doc, i, p));
};
const download = (blob, name) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};
let busy = false;
const once =
  (f) =>
  async (...a) => {
    if (busy) return;
    if (U.doc) commit();
    busy = true;
    app.inert = true;
    try {
      await f(...a);
    } catch (e) {
      console.error(e);
      toast(e.message && /[一-龥]/.test(e.message) ? e.message : "没有成功，再点一次试试。");
    } finally {
      busy = false;
      app.inert = false;
    }
  };
async function savePng(all) {
  if (!(await ready())) return;
  toast("正在出图", true);
  const ps = await sheets(),
    n = ps.length;
  if (!all) {
    download(await toPng(ps[U.page]), nameOf(U.page));
    toast("下载好了，也存了一份。");
    return;
  }
  const files = [];
  for (let i = 0; i < n; i++) files.push({ name: nameOf(i), data: new Uint8Array(await (await toPng(ps[i])).arrayBuffer()) });
  download(zip(files), `${U.exam.trim() || "图"}-${typeOf(U.doc)}.zip`.replace(/[\\/:*?"<>|]/g, ""));
  toast(`${n} 张下载好了，也存了一份。`);
}
const ROLE = { 押题: "押题", 考情: "题型题量", 范文: "目录", 笔记: "重点页", 经验: "其他" };
/** 用作选题单的封面 */
async function putCover() {
  if (!(await ready())) return;
  const t = U.ticket,
    f = new FormData();
  toast("正在放进选题单", true);
  f.append("kind", "cover");
  f.append("file", new File([await toPng((await sheets())[0])], nameOf(0), { type: "image/png" }));
  await api(`/api/tickets/${t.id}/files`, f);
  U.doc = U.docId = null;
  keepNow();
  window.top.location.href = `/tickets/${t.id}#cover`;
}
/** 放进选题单：再放一次会换掉上次放的那几张，不会越放越多 */
async function putTicket() {
  if (U.doc.kind === "cover") return putCover();
  if (!(await ready())) return;
  const t = U.ticket,
    url = `/api/tickets/${t.id}/files`,
    ps = await sheets(),
    n = ps.length,
    was = U.doc.put?.ticket === t.id ? U.doc.put.ids : [];
  let item = (await api(`/api/tickets/${t.id}`)).item;
  const old = was.filter((id) => item.images.some((x) => x.id === id)),
    ids = [];
  for (let i = 0; i < n; i++) {
    toast(`正在放第 ${i + 1} 张，共 ${n} 张`, true);
    const f = new FormData();
    f.append("kind", "inner");
    if (old[i]) f.append("image_id", old[i]);
    f.append("file", new File([await toPng(ps[i])], nameOf(i), { type: "image/png" }));
    item = (await api(url, f)).item;
    const id = old[i] || item.images.at(-1).id;
    ids.push(id);
    U.doc.put = { ticket: t.id, ids: [...ids, ...old.slice(i + 1)] };
    if (!old[i]) await api(url, { image_id: id, role: ROLE[typeOf(U.doc)] }, "PATCH");
  }
  for (const id of old.slice(n)) await api(`${url}?image=${id}`, null, "DELETE");
  U.doc.put.ids = ids;
  await saveDoc();
  U.doc = null;
  U.docId = null;
  keepNow();
  window.top.location.href = `/tickets/${t.id}#inner`;
}

/* ---------- 做好的图 ---------- */
async function loadDone(more) {
  const r = await api(`/api/yati/docs?skip=${more ? U.done.length : 0}`);
  U.done = more ? [...U.done, ...r.docs] : r.docs;
  U.more = r.more;
}
function shellDone() {
  const g = {};
  U.done.forEach((d, i) => (g[d.exam] ??= []).push([d, i]));
  app.innerHTML = `${bar()}<div class="body"><section class="mid"><h1>做好的图</h1><p class="mut">按考试放在一起，全组都能看到，也能复制一份再改。</p>${U.done.length ? "" : '<p style="margin-top:16px">还没有做好的图。</p>'}${Object.entries(
    g,
  )
    .map(
      ([e, l]) =>
        `<section class="set"><h2>${esc(e)}</h2><div class="items">${l.map(([d, i]) => `<div><div class="ths" data-doc="${i}"><div class="th"></div>${d.doc.kind === "cover" ? "" : '<div class="th"></div>'}</div><p style="margin-top:8px"><b>${typeOf(d.doc)}，${styleName(d.doc)}</b><br><span class="mut">${esc(d.who)}，${esc(d.at.slice(5, 16))}</span></p><div class="row" style="margin-top:6px"><button data-a="reopen" data-v="${i}">${d.mine ? "继续改" : "复制一份改"}</button>${d.can_delete ? `<button data-a="deldoc" data-v="${i}" class="txt">删除</button>` : ""}</div></div>`).join("")}</div></section>`,
    )
    .join("")}${U.more ? '<button data-a="more" style="margin-top:22px">看更早的</button>' : ""}</section></div>`;
  // 滚到了再画，不一次全排
  const io = new IntersectionObserver((l) =>
    l.forEach(async (x) => {
      if (!x.isIntersecting) return;
      io.unobserve(x.target);
      const d = U.done[x.target.dataset.doc].doc;
      await docFonts(d);
      const p = pagesOf(d).pages;
      [...x.target.children].forEach((t, j) => {
        if (p[j]) t.innerHTML = `<div class="pg">${withOv(d, j, p[j])}</div>`;
        else t.style.visibility = "hidden";
      });
      scale();
    }),
  );
  document.querySelectorAll("[data-doc]").forEach((e) => io.observe(e));
}

/* ---------- 点击 ---------- */
let uid = 0;
const put = (e) => {
  if (!U.doc) return;
  const id = "n" + Date.now() + uid++;
  change(() => els().push({ id, rot: 0, ...e }), true);
  U.sel = id;
  U.blk = null;
  frame();
  right();
};
const eset = (f) => cur() && change(() => f(cur()));
const lay = (k) => {
  const l = els(),
    i = l.findIndex((e) => e.id === U.sel),
    j = i + k;
  if (i < 0 || j < 0 || j >= l.length) return;
  change(() => {
    [l[i], l[j]] = [l[j], l[i]];
  });
};
/* 其他次图：条目重新编号；挪动或加了一段以后，翻到它所在的那一张 */
const renum = (d) => {
    let n = 0;
    d.bs.forEach((b) => {
      if (b.type === "li" || b.type === "pt") b.n = ++n;
    });
  },
  follow = (i) => {
    U.blk = i;
    const p = pagesOf(U.doc).pages.findIndex((h) => h.includes(`data-b="${i}"`));
    if (p >= 0) U.page = p;
    stage();
    checks();
  },
  move = (k) => {
    commit();
    const i = U.blk,
      j = i + k;
    if (!blkOk() || j < 0 || j >= U.doc.bs.length) return;
    change((d) => {
      [d.bs[i], d.bs[j]] = [d.bs[j], d.bs[i]];
      renum(d);
    }, true);
    follow(j);
  };
const later = (f) => {
  clearTimeout(later.t);
  later.t = setTimeout(f, 350);
};
const A = {
  async view(v) {
    if (U.doc) commit();
    // 正在改首图时点“首图”，就是回去挑版式
    if (U.doc && U.view === v && v !== "done") return A.back();
    if (v === "done") await loadDone();
    else if (U.doc && sideOf(U.doc) !== v) aside();
    U.view = v;
    U.sel = U.blk = null;
    shell();
  },
  type(v) {
    U.type = v;
    shell();
  },
  pal(v) {
    Object.assign(U.cov, { pal: +v, mix: false });
    shell();
  },
  mix() {
    U.cov.mix = true;
    U.cov.off++;
    shell();
  },
  say(v) {
    sayCover(+v);
    shell();
  },
  th(v) {
    innOf(U.type).th = +v;
    shell();
  },
  async mine(v) {
    const d = refill(U.tpls[v].doc, U.cov);
    await docFonts(d);
    openDoc(d);
  },
  async deltpl(v) {
    const x = U.tpls[v];
    if (!confirm("删掉这个模板？用它做好的图不受影响。")) return;
    await api(`/api/yati/docs/${x.id}`, null, "DELETE");
    U.tpls = U.tpls.filter((t) => t !== x);
    grid();
  },
  file() {
    $("#file").click();
  },
  okay() {
    U.report = null;
    refreshLeft();
  },
  drop(v) {
    U.wait.splice(v, 1);
    if (!U.wait.length) U.report = null;
    refreshLeft();
  },
  async delpaper() {
    const p = U.paper;
    if (!confirm(`删掉“${p.title}”和它的批注？做好的图不受影响。`)) return;
    await api(`/api/yati/papers/${p.id}`, null, "DELETE");
    U.papers = U.papers.filter((x) => x.id !== p.id);
    delete U.box[p.id];
    U.paper = U.cur = U.h = null;
    shell();
  },
  mode(v) {
    U.h.mode = v;
    redraw();
  },
  sec(v) {
    const h = U.h,
      i = h.secs.indexOf(v);
    if (i >= 0) {
      if (h.secs.length < 2) return toast("至少留一个模块。");
      h.secs.splice(i, 1);
    } else h.secs.push(v);
    redraw();
  },
  pages(v) {
    U.h.pages = +v;
    redraw();
  },
  async redraw() {
    await refreshUsed();
    redraw();
  },
  async open(v, b) {
    const side = U.view,
      d = side === "cover" ? mkCover(+v, +b.dataset.p, U.cov) : U.type === "押题" ? mkDoc(+v) : innDoc(+v);
    await docFonts(d);
    if (U.view !== side || U.doc) return;
    openDoc(d);
    refreshUsed().then(checks);
  },
  back() {
    if (!U.doc) return;
    commit();
    const d = U.doc;
    // 在图上改过的文案带回左边，换一版时接着用
    if (d.kind === "cover") {
      const one = d.els.find((e) => e.role === "big"),
        t = one
          ? one.text
          : d.els
              .filter((e) => /^big\d/.test(e.role || ""))
              .map((e) => e.text)
              .join("\n"),
        x = d.els.find((e) => e.role === "small");
      if (U.dirty && t.trim() && plainT(t) !== plainT(U.cov.big)) Object.assign(U.cov, { big: plainT(t), key: t.match(/\*\*(.+?)\*\*/)?.[1] || "", say: null });
      if (U.dirty && x) U.cov.small = x.text.trim();
    } else if (d.kind === "inner") {
      const o = innOf(d.type);
      if (U.dirty && !d.sample) Object.assign(o, { bs: J(d.bs), text: toText(d.bs), sample: false });
      if (d.m.title !== o.title) Object.assign(o, { title: d.m.title, auto: false });
      Object.assign(o, { sub: d.m.sub, th: d.th });
    } else if (d.paper === U.paper?.id && U.cur) {
      for (const k in U.cur) if (k !== "qs" && k !== "notes") U.cur[k] = J(d[k]);
      Object.assign(U.cur.qs, J(d.qs));
      Object.assign(U.cur.notes, J(d.notes));
      Object.assign(U.h, { title: d.title, marks: d.marks, pages: d.pages });
    }
    aside();
    shell();
  },
  async resume() {
    const l = U.last[U.view];
    if (!l) return;
    await docFonts(l.doc);
    if (U.doc) return;
    openDoc(l.doc, l.id, true);
  },
  retry() {
    location.reload();
  },
  undo() {
    commit();
    if (!U.hist.length) return;
    U.fut.push(ser4(U.doc));
    U.doc = JSON.parse(U.hist.pop());
    stage();
    right();
  },
  redo() {
    if (!U.fut.length) return;
    U.hist.push(ser4(U.doc));
    U.doc = JSON.parse(U.fut.pop());
    stage();
    right();
  },
  page(v) {
    commit();
    U.page = +v;
    U.sel = U.blk = null;
    stage();
    right();
  },
  num(v) {
    commit();
    change((d) => (d.num = v));
  },
  seen() {
    const l = unseen(U.doc);
    change((d) => (d.seen = [...new Set([...d.seen, ...l])]));
  },
  airun() {
    const d = U.doc;
    if (d && d.paper !== U.paper?.id) return toast("这份卷子已经删掉了，不能写批注。");
    aiRun(d ? pagesOf(d).used.flat() : U.batch || []);
  },
  aiagain() {
    aiRun(U.batch || [], true);
  },
  aistop() {
    AI.run?.abort();
    AI.run = null;
    refreshLeft();
    if (U.doc) checks();
    toast("停下了，写好的都留着。");
  },
  async aione() {
    commit();
    const d = U.doc,
      s = U.blk;
    if (d.paper !== U.paper?.id) return toast("这份卷子已经删掉了，不能重写。");
    toast("AI 正在重写这一道");
    const o = await ask(U.paper, [s], true, false);
    if (!o[s]) return toast("AI 写的没通过核对，原来的批注还在。");
    if (U.doc !== d) return;
    await docFonts({ ...d, notes: { [s]: o[s] } });
    change(() => {
      d.notes[s] = o[s];
      d.marks = true;
      d.seen = d.seen.filter((x) => x !== s);
    });
    toast("重写好了，不满意可以撤销。");
  },
  mark(v) {
    const s = getSelection(),
      n = s.anchorNode,
      f = n && (n.nodeType === 3 ? n.parentElement : n).closest?.('[data-f^="h|"]'),
      k = f?.dataset.f.split("|");
    if (!f || !k[2]) return toast("先在题目或选项里选中几个字，再点这个按钮。");
    const l = k[2] === "q" ? (+k[3] ? k[3] : "q") : LT[k[3]],
      r = s.getRangeAt(0),
      a = document.createRange();
    a.selectNodeContents(f);
    a.setEnd(r.startContainer, r.startOffset);
    const from = a.toString().length,
      t = s.toString(),
      src = +k[1];
    if (!t && v) return toast("先选中几个字，再点这个按钮。");
    if (f.textContent !== getF(f.dataset.f)) commit();
    if (!v) {
      const all = getF(f.dataset.f);
      change((d) => {
        const n = own(d, src);
        n.m = n.m.filter((m) => {
          if (m[0] !== l) return true;
          const i = all.indexOf(m[1]);
          return i + m[1].length <= from || i >= from + Math.max(1, t.length);
        });
      });
      return;
    }
    let i;
    change((d) => {
      const n = own(d, src);
      n.m = n.m.filter((m) => !(m[0] === l && m[1] === t && m[2] === v));
      i = n.m.push(v === "s" ? [l, t, v, "r", PH] : [l, t, v, "b"]) - 1;
    });
    if (v === "s" && !focusF(`n|${src}|m|${i}`)) {
      delete U.doc.notes[src].m[i][4];
      stage();
    }
  },
  note() {
    commit();
    const d = U.doc,
      s = U.blk,
      q = d.qs[s],
      has = (l) => d.notes[s]?.side?.some((x) => x[0] === l),
      lines = [U.line, "q", ...q.o.map((_, i) => LT[i]), ...q.q.slice(1).map((_, i) => String(i + 1))].filter((l, i, z) => l && !has(l) && z.indexOf(l) === i);
    for (const l of lines) {
      const x = J(d),
        i = own(x, s).side.push([l, PH, "r"]) - 1;
      if (!layout(x).pages.some((p) => p.includes(`data-f="n|${s}|side|${i}"`))) continue;
      change((d) => own(d, s).side.push([l, PH, "r"]));
      focusF(`n|${s}|side|${i}`);
      return;
    }
    toast("这道题旁边没有空位了，先删掉一条批注。");
  },
  swap() {
    commit();
    const d = U.doc,
      s = U.blk,
      p = U.paper;
    if (d.paper !== p?.id) return toast("这份卷子已经删掉了，没有题可以换。");
    const on = pagesOf(d).used.flat(),
      pool = usable().filter((q) => !on.includes(q.src) && !usedBy(q.src) && !(d.out || []).includes(q.src)),
      sec = d.qs[s].sec,
      mix = (l) =>
        l
          .map((x) => [Math.random(), x])
          .sort((a, b) => a[0] - b[0])
          .map((x) => x[1]),
      list = [...mix(pool.filter((q) => q.sec === sec)), ...mix(pool.filter((q) => q.sec !== sec))].slice(0, 16);
    const make = (q) => {
      const x = J(d),
        t = q.src;
      x.out = [...(x.out || []), s];
      x.qs[t] ??= pickQ(q);
      if (p.notes[t]) x.notes[t] ??= J(p.notes[t]);
      freeze(x);
      x.order = x.order.filter((o) => o !== t && o !== s);
      if (x.mode === "pick") x.order = x.order.concat(t).sort((a, b) => a - b);
      else x.fix = x.fix.map((l) => l.map((o) => (o === s ? t : o)).sort((a, b) => a - b));
      return x;
    };
    for (const q of list) {
      const x = make(q),
        u = layout(x).used.flat();
      if (u.includes(q.src) && on.every((o) => o === s || u.includes(o))) {
        docFonts(x).then(() => {
          if (U.doc !== d) return;
          change(() => {
            U.doc = x;
          });
          U.blk = q.src;
          const i = pagesOf(x).used.findIndex((l) => l.includes(q.src));
          if (i >= 0) U.page = i;
          stage();
          // 换进来的题，还有因为空出位置多排进来的题
          const more = pagesOf(x)
            .used.flat()
            .filter((o) => !on.includes(o) && !x.notes[o] && p.qs[o - 1]?.e);
          if (d.marks && more.length && on.some((o) => o !== s && x.notes[o])) {
            if (AI.run) return toast("换好了。AI 写完手上的，再点右边补写这一道。");
            aiRun(more);
          }
        });
        return;
      }
    }
    toast("没有合适的题可以换：要么都用过了，要么这一页放不下。");
  },
  del() {
    commit();
    const s = U.blk,
      d = U.doc,
      on = pagesOf(d).used;
    if (on.flat().length < 2) return toast("至少留一道。");
    change(() => {
      freeze(d);
      const p = on.findIndex((x) => x.includes(s));
      d.nofill = [...new Set([...d.nofill, p])];
      d.out = [...(d.out || []), s];
      d.order = d.order.filter((o) => o !== s);
      d.fix = d.fix.map((x) => x.filter((o) => o !== s)).filter((x) => x.length);
    }, true);
    U.blk = null;
    frame();
    right();
  },
  async style(v) {
    commit();
    U.blk = null;
    if (U.doc.kind) return change((d) => (d.style = +v));
    const d = U.doc,
      to = { style: +v, font: fontFor(+v), ans: "", ink: null };
    await docFonts({ ...d, ...to });
    if (U.doc !== d) return;
    change(() => Object.assign(d, to));
  },
  dth(v) {
    commit();
    change((d) => (d.th = +v));
  },
  dz(v) {
    commit();
    change((d) => (d.dz = +v));
  },
  up() {
    move(-1);
  },
  down() {
    move(1);
  },
  add() {
    commit();
    const i = U.blk;
    if (!blkOk()) return;
    change((d) => {
      d.bs.splice(i + 1, 0, { type: "p", t: "点这里写字" });
      renum(d);
    }, true);
    follow(i + 1);
    // 光标直接放进去，整句选中，打字就换掉
    if (focusF(`b.${i + 1}.t`)) getSelection().selectAllChildren(document.activeElement);
  },
  delb() {
    commit();
    if (!blkOk()) return;
    if (U.doc.bs.length < 2) return toast("至少留一段。");
    const i = U.blk;
    U.blk = null;
    change((d) => {
      d.bs.splice(i, 1);
      renum(d);
    }, true);
  },
  /** 换配色：照当时的文案重排一遍，把同一个东西的颜色换过去，位置和改过的字不动 */
  repal(v) {
    commit();
    change((d) => {
      const n = mkCover(d.tpl, +v, d.src);
      for (const e of d.els) {
        const m = n.els.find((x) => x.id === e.id && x.k === e.k);
        if (m) for (const k of ["color", "bg", "hc", "bd"]) if (k in m) e[k] = m[k];
      }
      d.bg = n.bg;
      d.pal = +v;
    });
  },
  bgpic() {
    $("#bgpic").click();
  },
  nobg() {
    change((d) => delete d.bgi);
  },
  tpl: once(async () => {
    await api("/api/yati/docs", { kind: "tpl", type: "首图", exam: U.exam, style: U.doc.tpl, doc: U.doc });
    U.tpls = (await api("/api/yati/papers")).tpls;
    toast("存成模板了。挑首图时排在最前面，全组都能用。");
  }),
  none() {
    commit();
    U.sel = null;
    frame();
    right();
  },
  color(v) {
    eset((e) => (e.color = v));
  },
  hc(v) {
    eset((e) => (e.hc = v));
  },
  bg(v) {
    eset((e) => {
      e.bg = v;
      if (e.k === "t") {
        e.pad = v ? Math.max(e.pad || 0, 18) : 0;
        e.rad = v ? e.rad || 12 : 0;
      }
    });
  },
  hl(v) {
    eset((e) => {
      e.hl = v;
      e.hc ??= "#D91F38";
    });
  },
  al(v) {
    eset((e) => (e.al = v));
  },
  fw() {
    eset((e) => (e.fw = e.fw >= 700 ? 400 : 800));
  },
  st() {
    eset((e) => (e.st = e.st ? "" : e.color === "#FFFFFF" ? "#161616" : "#FFFFFF"));
  },
  sh() {
    eset((e) => (e.sh = e.sh ? 0 : 1));
  },
  bold() {
    if (cur() && !U.edit) {
      const t = $("#etext"),
        a = t.selectionStart,
        b = t.selectionEnd;
      if (a === b) return toast("先选中要突出的几个字，再点“标重点”。");
      const s = t.value;
      eset((e) => {
        e.text = s.slice(0, a) + "**" + s.slice(a, b).replace(/\*\*/g, "") + "**" + s.slice(b);
        e.hl ??= "color";
        e.hc ??= "#D91F38";
      });
      return;
    }
    bold();
  },
  zu() {
    lay(1);
  },
  zd() {
    lay(-1);
  },
  dup() {
    if (!cur()) return;
    const e = J(cur());
    delete e.id;
    delete e.role;
    put({ ...e, x: e.x + 40, y: e.y + 40 });
  },
  rm() {
    if (!cur()) return;
    const id = U.sel;
    U.sel = null;
    change(() => {
      const l = els();
      l.splice(
        l.findIndex((e) => e.id === id),
        1,
      );
    });
  },
  addt() {
    fonts("点两下改字", [SANS]).then(() => put({ k: "t", text: "点两下改字", x: 200, y: 640, w: 680, fs: 80, ff: SANS, fw: 800, lh: 1.3, color: "#161616", al: "center" }));
  },
  addr() {
    put({ k: "r", x: 340, y: 660, w: 400, h: 120, bg: "#FFD84D", rad: 16 });
  },
  adds(v) {
    const s = STICK[v];
    put({ k: "s", s: +v, x: Math.round(540 - s[3] / 2), y: 640, w: s[3], h: s[4], color: "#D91F38" });
  },
  pic() {
    $("#pic").click();
  },
  save: once(async () => {
    if (!(await ready())) return;
    await loadDone();
    const { kind } = U.doc,
      next = kind === "cover" && !U.done.some((x) => x.mine && x.exam === U.exam && x.doc.kind !== "cover");
    U.doc = null;
    U.docId = null;
    if (history.state?.edit) history.replaceState(null, "");
    U.view = next ? "inner" : "done";
    U.sel = U.blk = null;
    U.today = (await api("/api/yati/papers")).today;
    await refreshUsed();
    if (!kind && U.paper && U.cur) drawQs();
    shell();
    toast(next ? "首图存好了，接着做次图。" : "存好了，全组都能看到。");
  }),
  png: once(() => savePng(false)),
  zip: once(() => savePng(true)),
  put: once(putTicket),
  async reopen(v) {
    const x = U.done[v],
      d = J(x.doc);
    if (U.doc) aside();
    if (d.kind) {
      /* 首图和其他次图不用试卷 */
    } else if (U.paper?.id !== x.paper_id) {
      const p = await api(`/api/yati/papers/${x.paper_id}`).catch(() => null);
      if (p) setPaper(p.paper);
    } else await refreshUsed();
    U.exam = x.exam;
    d.out = [];
    await docFonts(d);
    openDoc(d, x.mine ? x.id : null);
  },
  async deldoc(v) {
    const x = U.done[v];
    if (!confirm("删掉这套图？用过的题会放出来，别人可以再抽到。")) return;
    await api(`/api/yati/docs/${x.id}`, null, "DELETE");
    if (U.docId === x.id) U.docId = null;
    for (const l of Object.values(U.last)) if (l.id === x.id) l.id = null;
    U.done.splice(v, 1);
    await refreshUsed();
    shellDone();
  },
  async more() {
    await loadDone(true);
    const y = $(".mid").scrollTop;
    shellDone();
    $(".mid").scrollTop = y;
  },
};
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-a]");
  if (!b || b.disabled || busy) return;
  // 图上的浮动按钮：对应的题已经不在了，就只收起按钮
  if (b.closest("#tool") && !blkOk()) return frame();
  try {
    await A[b.dataset.a]?.(b.dataset.v, b);
  } catch (x) {
    console.error(x);
    toast(/[一-龥]/.test(x.message) ? x.message : "刚才这一步没成功，再点一次试试。");
  }
  keep();
});
/* 按下按钮到松开之间，页面刚好重画，按钮换成了新的，浏览器就不算点了一下。这时替它补上 */
let press = null;
document.addEventListener("pointerdown", (e) => (press = e.target.closest?.("[data-a]")), true);
document.addEventListener(
  "pointerup",
  (e) => {
    const was = press;
    press = null;
    if (!was || was.isConnected) return;
    const now = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-a]");
    if (now && now.dataset.a === was.dataset.a && now.dataset.v === was.dataset.v) now.click();
  },
  true,
);
/* 浮动按钮不抢焦点，不然选中的字会丢 */
document.addEventListener("mousedown", (e) => {
  if (e.target.closest("#tool,[data-a=bold]")) e.preventDefault();
});

/* ---------- 输入 ---------- */
const first = (t) => {
  if (!t.dataset.on) {
    push();
    t.dataset.on = 1;
  }
};
document.addEventListener("input", (e) => {
  keep();
  const t = e.target,
    v = t.value,
    c = cur;
  if (t.dataset.c === "docbg") {
    first(t);
    U.doc.bg = v;
    delete U.doc.bgi;
    stage();
    return;
  }
  if ((t.id === "etext" || t.id === "efs" || t.id === "erot" || t.dataset.c) && !c()) return;
  if (t.id === "exam") {
    const was = (t.was ??= examWas());
    U.exam = v;
    renameExam(was);
    later(() => {
      if (U.doc) return checks();
      for (const k of ["big", "key", "small"]) if ($("#" + k)) $("#" + k).value = U.cov[k];
      for (const b of document.querySelectorAll(".left [data-a=say]")) b.textContent = SAY[+b.dataset.v](examOr()).big.replace(/\n/g, " ");
      if ($("#title")) $("#title").value = innOf(U.type).title;
      if ($("#sub")) $("#sub").value = innOf(U.type).sub;
      grid();
    });
  } else if (["big", "key", "small"].includes(t.id)) {
    U.cov[t.id] = v;
    U.cov.say = null;
    later(() => {
      if ($("#lchk")) $("#lchk").innerHTML = chkHtml(words(U.cov.big + U.cov.small));
      grid();
    });
  } else if (t.id === "title" || t.id === "sub") {
    const o = innOf(U.type);
    o[t.id] = v;
    if (t.id === "title") o.auto = false;
    later(grid);
  } else if (t.id === "text") {
    const type = U.type;
    $("#smp")?.remove();
    later(() => {
      setText(type, v);
      grid();
    });
  } else if (t.id === "htitle") {
    U.h.title = U.cur.title = v;
    later(grid);
  } else if (t.id === "etext") {
    first(t);
    c().text = v;
    shrink(c());
    $("#efs").value = Math.round(c().fs);
    stage();
  } else if (t.id === "efs") {
    first(t);
    c().fs = Math.max(16, Math.min(700, +v || 16));
    stage();
  } else if (t.id === "erot") {
    first(t);
    c().rot = +v;
    t.previousElementSibling.textContent = `旋转 ${v} 度`;
    stage();
  } else if (t.dataset.c) {
    first(t);
    c()[t.dataset.c] = v;
    stage();
  }
});
const picture = (f, cb) => {
  const r = new FileReader();
  r.onload = () => {
    const i = new Image();
    i.onload = () => {
      const z = Math.min(1, 1440 / Math.max(i.width, i.height)),
        c = document.createElement("canvas");
      c.width = i.width * z;
      c.height = i.height * z;
      c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
      cb(c.toDataURL(f.type === "image/png" ? "image/png" : "image/jpeg", 0.9), i.width / i.height);
    };
    i.src = r.result;
  };
  r.readAsDataURL(f);
};
document.addEventListener("change", async (e) => {
  const t = e.target,
    v = t.value;
  if (t.id === "paper") {
    if (!v) return;
    try {
      setPaper((await api(`/api/yati/papers/${v}`)).paper);
      shell();
    } catch (x) {
      toast(x.message);
    }
  } else if (t.id === "hmarks") {
    U.h.marks = U.cur.marks = t.checked;
    grid();
  } else if (t.dataset.hq) {
    const s = +t.dataset.hq,
      h = U.h;
    h.pick = t.checked ? [...h.pick, s] : h.pick.filter((x) => x !== s);
    redraw();
  } else if (["hfont", "hans", "hink"].includes(t.id)) {
    commit();
    const k = t.id.slice(1),
      to = k === "ink" ? +v : v,
      d = U.doc;
    await docFonts({ ...d, [k]: to });
    if (U.doc !== d) return;
    change(() => (d[k] = to));
  } else if (t.id === "eff") {
    const c = cur();
    await fonts(c.text, [v]);
    if (cur() === c) eset((x) => (x.ff = v));
  } else if (t.type === "file" && t.files[0]) {
    const fs = [...t.files],
      f = fs[0];
    t.value = "";
    if (t.id === "file") readFiles(fs);
    else if (t.id === "bgpic") picture(f, (src) => change((d) => d.kind === "cover" && (d.bgi = src)));
    else picture(f, (src, r) => put({ k: "i", src, x: 240, y: 480, w: 600, h: Math.round(600 / r), rad: 12 }));
  } else if (t.dataset.pair) {
    const q = U.wait[t.dataset.pair],
      a = U.wait[v];
    if (!q || !a) return;
    U.wait = U.wait.filter((x) => x !== q && x !== a);
    await saveSets([join(q, a)], []);
  } else if (t.dataset.on) {
    delete t.dataset.on;
    right();
  }
  keep();
});

/* ---------- 图上操作：选中、拖动、拉大小、改字 ---------- */
const edit = (id, ev) => {
  const n = $(`#stage [data-e="${id}"] [data-t]`);
  if (!n) return;
  U.edit = id;
  n.contentEditable = "true";
  n.spellcheck = false;
  n.focus();
  const s = getSelection(),
    r = document.caretRangeFromPoint?.(ev.clientX, ev.clientY);
  if (r && n.contains(r.startContainer)) {
    s.removeAllRanges();
    s.addRange(r);
    return;
  }
  s.selectAllChildren(n);
  s.collapseToEnd();
};
document.addEventListener("pointerdown", (e) => {
  const desk = $("#desk");
  if (!U.doc || !desk || !desk.contains(e.target) || e.target.closest("#tool")) return;
  const h = e.target.closest("[data-h]"),
    n = e.target.closest("[data-e]"),
    f = e.target.closest("[data-f]");
  if (U.edit && n?.dataset.e === U.edit) return;
  if (U.edit) commit();
  if (!h && !n) {
    if (U.sel) {
      U.sel = null;
      frame();
      right();
    }
    const q = !f && U.doc.kind !== "cover" && e.target.closest(U.doc.kind === "inner" ? "#stage [data-b]" : "#stage .q");
    if (q) {
      commit();
      U.blk = +q.dataset.b;
      U.line = e.target.closest("[data-l]")?.dataset.l;
      document.activeElement?.blur?.();
      frame();
      return;
    }
    if (!f && U.blk != null) {
      commit();
      U.blk = null;
      frame();
      document.activeElement?.blur?.();
    }
    return;
  }
  const id = h ? U.sel : n.dataset.e,
    was = U.sel === id;
  if (!was) {
    if (document.activeElement?.dataset?.f) commit();
    U.sel = id;
    U.blk = null;
    frame();
    right();
  }
  e.preventDefault();
  const c = cur();
  if (!c) {
    // 按下的那一刻它刚好没了（比如字被清空）
    U.sel = null;
    frame();
    right();
    return;
  }
  const o = J(c),
    before = ser4(U.doc),
    x0 = e.clientX,
    y0 = e.clientY;
  let moved = false;
  const move = (ev) => {
    const dx = (ev.clientX - x0) / U.z,
      dy = (ev.clientY - y0) / U.z;
    if (!moved && Math.hypot(dx, dy) * U.z < 4) return;
    moved = true;
    const nd = $(`#stage [data-e="${id}"]`);
    if (!nd) return;
    let g = "";
    if (h) {
      const w = Math.max(40, o.w + dx),
        k = w / o.w;
      c.w = Math.round(w);
      if (h.dataset.h === "se") {
        if (c.k === "t") c.fs = Math.max(16, Math.round(o.fs * k));
        else c.h = Math.max(6, Math.round(o.h * k));
      }
    } else {
      c.x = Math.round(o.x + dx);
      c.y = Math.round(o.y + dy);
      const hh = nd.offsetHeight;
      if (Math.abs(c.x + c.w / 2 - W / 2) < 10) {
        c.x = Math.round(W / 2 - c.w / 2);
        g += `<div class="gl" style="left:${U.ox + (W / 2) * U.z}px;top:${U.oy}px;width:1px;height:${H * U.z}px"></div>`;
      }
      if (Math.abs(c.y + hh / 2 - H / 2) < 10) {
        c.y = Math.round(H / 2 - hh / 2);
        g += `<div class="gl" style="top:${U.oy + (H / 2) * U.z}px;left:${U.ox}px;height:1px;width:${W * U.z}px"></div>`;
      }
    }
    nd.outerHTML = elHtml(c);
    frame();
    desk.insertAdjacentHTML("beforeend", g);
  };
  const up = () => {
    removeEventListener("pointermove", move);
    removeEventListener("pointerup", up);
    removeEventListener("pointercancel", up);
    if (moved && U.doc) {
      U.dirty = true;
      U.hist.push(before);
      U.fut = [];
      stage();
      right();
    } else if (was && c.k === "t" && !h) edit(id, e);
    keep();
  };
  addEventListener("pointermove", move);
  addEventListener("pointerup", up);
  addEventListener("pointercancel", up);
});
document.addEventListener("focusin", (e) => {
  if (e.target.id === "exam") e.target.was = null;
  const f = e.target.dataset?.f;
  if (!f || !$("#stage")?.contains(e.target)) return;
  if (U.sel) {
    U.sel = null;
    right();
  }
  const b = e.target.closest("[data-b]");
  U.blk = b ? +b.dataset.b : null;
  if (f.startsWith("n|")) openNote(e.target, f);
  else U.line = e.target.closest("[data-l]")?.dataset.l;
  frame();
});
/* 离开一处字：先记住新光标在哪，重新排版后放回去 */
document.addEventListener("focusout", (e) => {
  keep();
  const t = e.target,
    k = t.dataset?.f;
  if (U.busy || !U.doc || !k || !$("#stage")?.contains(t) || t.dataset.skip) return;
  const v = clean(ser(t));
  if (v === getF(k) && !k.startsWith("n|")) return;
  const doc = U.doc;
  t.dataset.skip = 1;
  if (v !== getF(k) || !v) {
    push();
    setF(k, v);
  }
  setTimeout(async () => {
    await docFonts(doc);
    if (U.doc !== doc || !t.isConnected) return;
    const a = document.activeElement,
      nk = a?.dataset?.f,
      s = getSelection();
    let off = null;
    if (nk && s.rangeCount) {
      const r = document.createRange();
      r.selectNodeContents(a);
      r.setEnd(s.anchorNode, s.anchorOffset);
      off = r.toString().length;
    }
    stage();
    checks();
    strip();
    const n = off != null && $(`#stage [data-f="${nk}"]`);
    if (!n) return;
    n.focus();
    const w = document.createTreeWalker(n, 4);
    let x;
    while ((x = w.nextNode())) {
      if (off <= x.length) {
        getSelection().collapse(x, off);
        break;
      }
      off -= x.length;
    }
  });
});
document.addEventListener("keydown", (e) => {
  const a = document.activeElement,
    inField = a?.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(a?.tagName);
  if (!U.doc || U.view === "done" || busy) return;
  if (a?.dataset?.f && (e.key === "Enter" || e.key === "Escape") && !e.isComposing) {
    e.preventDefault();
    a.blur();
    return;
  }
  if (U.edit && e.key === "Escape") {
    commit();
    return;
  }
  if (U.edit && e.key === "Enter" && !e.isComposing) {
    e.preventDefault();
    document.execCommand("insertLineBreak");
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !inField) {
    e.preventDefault();
    if (e.shiftKey) A.redo();
    else A.undo();
    return;
  }
  if (inField || !U.sel) return;
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (d) {
    e.preventDefault();
    const k = e.shiftKey ? 20 : 4;
    change(() => {
      const c = cur();
      c.x += d[0] * k;
      c.y += d[1] * k;
    }, true);
  }
  if (e.key === "Delete" || e.key === "Backspace") {
    e.preventDefault();
    A.rm();
  }
});
document.addEventListener("paste", (e) => {
  if (!document.activeElement?.isContentEditable) return;
  e.preventDefault();
  const t = e.clipboardData.getData("text/plain");
  document.execCommand("insertText", false, U.edit ? t : t.replace(/\s*\n\s*/g, ""));
});
addEventListener("resize", () => {
  if (!canMeasure()) return;
  // 藏着的时候有东西没排成，显示出来就补上
  if (U.stale) {
    U.stale = false;
    shell();
    return;
  }
  scale();
  place();
});
addEventListener("popstate", () => {
  if (busy) return;
  if (!history.state?.edit && U.doc && U.view !== "done") A.back();
  else if (!history.state?.edit && U.doc) A.view(sideOf(U.doc));
  else if (history.state?.edit && !U.doc && U.last[U.view]) A.resume();
});
/* 万一还有没想到的错误，说一声，不留白屏 */
addEventListener("unhandledrejection", (e) => {
  console.error(e.reason);
  toast(/[一-龥]/.test(e.reason?.message) ? e.reason.message : "刚才这一步没成功，再试一次。做到一半的内容都留着。");
});
/* 从别处回到这个页面时，看看同事又用了哪些题。点进来的那一下也会触发，
   所以要等鼠标松开、点击生效以后再换左边的内容，不然按钮会在按下时被换掉，点了没反应 */
let down = false;
addEventListener("pointerdown", () => (down = true), true);
for (const k of ["pointerup", "pointercancel"]) addEventListener(k, () => (down = false), true);
addEventListener("focus", async () => {
  if (!U.me || !(await refreshUsed())) return;
  while (down) await new Promise((r) => setTimeout(r, 100));
  await tick();
  refreshLeft();
  if (U.doc && U.view !== "done") checks();
});

/* ---------- 刷新后接着做：没存的草稿留在这台电脑的浏览器里，按账号分开 ---------- */
const draftKey = () => `yati:${U.me.id}:${U.ticket?.id || ""}`;
const keepNow = () => {
  if (!U.me) return;
  const d = {
    view: U.view,
    type: U.type,
    cov: U.cov,
    inn: U.inn,
    paper: U.paper?.id,
    h: U.h,
    cur: U.cur && { ...U.cur, qs: 0, notes: 0 },
    doc: U.doc,
    docId: U.docId,
    dirty: U.dirty,
    last: U.last,
    exam: U.exam,
    box: U.box,
  };
  // 贴了大图放不下时，先舍掉别的卷子的进度，保住手上这套
  for (const x of [d, { ...d, box: {} }])
    try {
      return localStorage.setItem(draftKey(), ser4(x));
    } catch {
      /* 还放不下，就不留草稿 */
    }
};
const keep = () => {
  clearTimeout(keep.t);
  keep.t = setTimeout(() => {
    keep.t = 0;
    keepNow();
  }, 300);
};
// 刚改完就关页面或刷新，也要留住
addEventListener("pagehide", () => {
  if (keep.t) keepNow();
});
async function start() {
  const at = new URLSearchParams(location.search),
    tid = at.get("ticket");
  const [r, fams, t] = await Promise.all([api("/api/yati/papers"), families(), tid ? api(`/api/tickets/${encodeURIComponent(tid)}`).catch(() => null) : null]);
  const { me, papers, today, tpls } = r,
    item = t?.item?.status === "making" ? t.item : null;
  Object.assign(U, {
    me,
    papers,
    today,
    tpls,
    fams,
    ticket: item && { id: item.id, exam_name: item.exam_name, say: item.cover_spec?.main || "", small: item.cover_spec?.sub || "" },
  });
  const raw = localStorage.getItem(draftKey()),
    to = at.get("view");
  try {
    await boot(JSON.parse(raw) || {}, to);
  } catch (e) {
    // 草稿打不开也不能挡住整个页面。留一份底，方便以后找回
    if (!raw) throw e;
    console.error(e);
    localStorage.setItem(draftKey() + ":bad", raw);
    U.doc = U.docId = null;
    await boot({}, to);
    toast("上次做到一半的内容打不开了，请重新挑一版。存过的都在“做好的图”里。");
  }
}
/** old 是上次留下的草稿；to 是从选题单点进来时要去的那一页 */
async function boot(old, to) {
  const { ticket } = U,
    fit = ticket && U.papers.find((p) => p.exam && (ticket.exam_name.includes(p.exam) || p.exam.includes(ticket.exam_name))),
    want = (old.doc?.paper && old.paper) || fit?.id || old.paper || U.papers[0]?.id;
  U.exam = ticket?.exam_name || old.exam || "";
  U.inn = {};
  for (const k of TYPES) if (Array.isArray(old.inn?.[k]?.bs)) U.inn[k] = old.inn[k];
  U.cov = { big: "", key: "", small: "考前最后看一遍", pal: 0, mix: true, off: 0, say: 0 };
  if (old.cov) Object.assign(U.cov, old.cov);
  else if (ticket?.say) Object.assign(U.cov, { big: ticket.say, small: ticket.small, say: null });
  U.type = TYPES.includes(old.type) ? old.type : "押题";
  U.box = {};
  for (const [k, o] of Object.entries(old.box || {})) if (o?.h && o.cur && U.papers.some((p) => p.id === k)) U.box[k] = { ...o, last: o.last?.doc ? o.last : null };
  if (U.papers.some((p) => p.id === want)) {
    setPaper((await api(`/api/yati/papers/${want}`)).paper, true);
    if (old.paper === want && old.h && old.cur) {
      resumePaper(old);
      if (U.h.mode === "auto" && !old.doc && U.cur.order.some(usedBy)) drawQs();
    }
  }
  if (old.exam && !ticket) U.exam = old.exam;
  syncExam();
  await shown();
  // 以前的草稿只有押题一种，last 直接就是那一套
  U.last = {};
  for (const l of old.last?.doc ? [old.last] : Object.values(old.last || {})) if (l?.doc) U.last[sideOf(l.doc)] = l;
  const side = old.doc ? sideOf(old.doc) : null;
  U.view = ["cover", "inner"].includes(to) ? to : ["cover", "inner"].includes(old.view) ? old.view : side || "cover";
  if (side && side !== U.view) {
    U.last[side] = { doc: old.doc, id: old.docId };
    return shell();
  }
  if (!side) return shell();
  await docFonts(old.doc);
  if (!pagesOf(old.doc).pages.length) throw Error("草稿里没有内容");
  openDoc(old.doc, old.docId, old.dirty);
}
start().catch((e) => {
  console.error(e);
  app.innerHTML = `<div class="load"><p>${/[一-龥]/.test(e.message) ? esc(e.message) : "这一页没有打开。"}</p><p style="margin-top:14px"><button data-a="retry">重新打开</button></p></div>`;
});
