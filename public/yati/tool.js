import { W, H, SERIF, SANS, KAI, esc, fit, STICK, elHtml, families, fonts, toPng, zip } from "./engine.js";
import { readPaper, parsePaper } from "./paper.js";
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
   paper 是正在用的试卷；h 是左边的选择；cur 是抽好的一批题，8 版都用它来排；doc 是正在改的那一套图，docId 是它存过以后的编号 */
const U = {
  me: null,
  papers: [],
  today: [],
  fams: new Set(),
  paper: null,
  used: {},
  view: "make",
  exam: "",
  ticket: null,
  last: null,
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
      const r = layout(d);
      if (r.hidden) {
        U.stale = true;
        return r;
      }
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
const styleBy = (i) => U.today.find((t) => t.style === i && t.uid !== U.me.id)?.who;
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
function setPaper(p) {
  AI.run?.abort();
  AI.run = null;
  U.paper = p;
  U.used = p.used;
  U.exam = U.ticket?.exam_name || p.exam;
  U.h = { secs: secsOf(p).filter((s) => p.qs.some((q) => q.sec === s && !q.skip)), pages: 3, mode: "auto", pick: [], marks: true, title: p.title };
  U.cur = null;
  if (U.doc && U.dirty) U.last = { doc: U.doc, id: U.docId };
  U.doc = null;
  U.docId = null;
  drawQs();
}
function drawQs() {
  const h = U.h,
    p = U.paper,
    order = h.mode === "pick" ? h.pick.slice().sort((a, b) => a - b) : draw(p.qs, h.secs, usedBy);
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
const docFonts = async (d) => {
  const v = cfg(d),
    n =
      Object.entries(d.notes)
        .filter(([s]) => d.qs[s])
        .map((x) => ser4(x[1]))
        .join("") + "本页答案0123456789.";
  await Promise.all([fonts(ser4(d.qs) + d.title + d.secs.join("") + n, [v.pf, SANS, KAI]), U.fams.has("WB Hand " + v.font) && fonts(n, [`'WB Hand ${v.font}'`])]);
  await shown();
};

/* ---------- 上传试卷 ---------- */
async function readFile(f) {
  toast("正在读取文件", true);
  try {
    let lines;
    const n = f.name;
    if (/\.pdf$/i.test(n)) lines = await readPaper(new Uint8Array(await f.arrayBuffer()));
    else if (/\.docx$/i.test(n)) {
      const b = new FormData();
      b.append("file", f);
      lines = (await api("/api/yati/docx", b)).lines;
    } else if (/\.txt$/i.test(n)) lines = (await f.text()).split("\n");
    else return toast("只能读 PDF、.docx 和 .txt。老的 .doc 请先另存为 .docx。");
    lines = lines.map((x) => x.trim()).filter(Boolean);
    if (!lines.length) return toast("没有读到文字。这份可能是扫描件，现在还不支持。");
    const p = parsePaper(lines),
      ok = p.qs.filter((q) => !q.skip).length;
    if (!ok)
      return toast(
        /\.docx$/i.test(n) ? "没有认出能用的题目。Word 里自动编的题号读不出来，另存为 PDF 再传一次。" : "读到了文字，但没有认出能用的题目。每道题要有题号、A 到 D 选项和答案。",
      );
    const r = await api("/api/yati/papers", { title: p.title || n.replace(/\.\w+$/, ""), exam: p.exam || U.ticket?.exam_name || "", qs: p.qs });
    U.papers = r.papers;
    setPaper(r.paper);
    shell();
    const w = Object.keys(r.paper.notes).length;
    toast(r.existed ? `这份卷子以前传过${w ? `，${w} 道题的批注直接用上了` : ""}。` : `读到 ${p.qs.length} 道题，${ok} 道能用。接着让 AI 写批注，或者先用基本标记。`);
  } catch (e) {
    console.error(e);
    toast(e.message && /[一-龥]/.test(e.message) ? e.message : "这份文件没有读出来，换一份试试。");
  }
}

/* ---------- 顶上一条 ---------- */
const bar = () =>
  `<header><nav aria-label="做次图">${[
    ["make", "做图"],
    ["done", "做好的图"],
  ]
    .map(([k, n]) => `<button data-a="view" data-v="${k}" ${U.view === k ? 'aria-current="page"' : ""}>${n}</button>`)
    .join("")}</nav>${U.ticket ? `<a href="/tickets/${U.ticket.id}#inner" target="_top">回到选题单：${esc(U.ticket.exam_name)}</a>` : ""}</header>`;
const shell = () => {
  if (U.view === "done") shellDone();
  else if (U.doc) shellEdit();
  else shellPick();
  keep();
};

/* ---------- 左边：试卷、批注、选题 ---------- */
function paperBox() {
  const p = U.paper,
    one = U.papers.find((x) => x.id === p?.id);
  return `<div><label for="paper">带答案的试卷</label>${U.papers.length ? `<select id="paper">${p ? "" : '<option value="">选一份传过的</option>'}${U.papers.map((x) => `<option value="${x.id}" ${x.id === p?.id ? "selected" : ""}>${esc(x.title)}${x.who ? `（${esc(x.who)}传的）` : ""}</option>`).join("")}</select>` : ""}<div class="row" style="margin-top:8px"><button data-a="file" ${p ? "" : 'class="go"'}>上传试卷 PDF 或 Word</button>${one?.can_delete ? '<button data-a="delpaper" class="txt">删掉这份</button>' : ""}</div>`;
}
function leftBox() {
  const p = U.paper;
  if (!p) return paperBox() + '<p class="mut" style="margin-top:8px">要带答案和逐题解析。传一次全组都能用。</p></div>';
  const h = U.h,
    ok = usable(),
    bad = {},
    cnt = (s) => ok.filter((q) => q.sec === s).length,
    free = ok.filter((q) => !usedBy(q.src)).length;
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
<div><button class="go" data-a="redraw" style="width:100%">换一批题</button><p class="mut" style="margin-top:6px">还有 ${free} 道没人用过，抽题时会避开同事和你用过的。</p></div>`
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
function aiBox() {
  const h = U.h,
    ok = usable(),
    n = ok.filter((q) => U.paper.notes[q.src]).length,
    left = ok.length - n;
  if (AI.run)
    return `<p><b>AI 正在把解析压缩成批注</b></p><div class="prog"><i style="width:${Math.round(((AI.ok + AI.bad) / AI.all) * 100)}%"></i></div><p>写好 ${AI.ok} 道，共 ${AI.all} 道。先写图上用到的题，写好一道换一道，可以边写边看。</p><button data-a="aistop">停下</button>`;
  return `<label class="ck"><input type="checkbox" id="hmarks" ${h.marks ? "checked" : ""}>显示批注</label><p>${left ? `${n} 道有批注，还差 ${left} 道。没有批注的题只圈关键词、标答案。` : `${n} 道题的批注都写好了，全组都能用。`}</p>${left ? `<button class="go" data-a="airun">让 AI 写这 ${left} 道</button>` : `<button data-a="aiagain">让 AI 全部重写</button>`}`;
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
  app.innerHTML = `${bar()}<div class="body"><aside class="left" aria-label="试卷和选题"><div id="hbox">${leftBox()}</div></aside><section class="mid"><h1>挑一版手写批注</h1><p class="mut" id="hint">同一批题排成 8 版，每人挑不同的一版。手写字、答案位置、笔色进去后还能再换。</p>${missing()}${U.last ? `<p class="again">刚才那套“${VS[U.last.doc.style]?.n || "押题"}”还留着。<button data-a="resume">接着改</button></p>` : ""}<div class="grid" id="grid"></div></section></div>`;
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
  }
}

/* ---------- 改图 ---------- */
/** dirty：这套图改过，返回时要留着让人接着改 */
const openDoc = (d, id, dirty) => {
  for (const k in d.ov) d.ov[k] = d.ov[k].filter(Boolean);
  U.doc = d;
  U.docId = id || null;
  U.dirty = !!dirty;
  U.sel = U.edit = U.blk = null;
  U.page = 0;
  U.hist = [];
  U.fut = [];
  U.view = "make";
  U.last = null;
  // 浏览器的后退键也能从改图回到挑版式
  if (!history.state?.edit) history.pushState({ edit: 1 }, "");
  shell();
};
function shellEdit() {
  app.innerHTML = `${bar()}<div class="body"><nav class="pages" id="pages" aria-label="每一张"></nav><section class="work"><div class="bar"><button data-a="back">← 返回挑版式</button><button data-a="undo" id="undo">撤销</button><button data-a="redo" id="redo">重做</button><span class="mut grow">印刷字和手写字都能点开改。选中几个字，可以圈、划线、划掉。</span></div><div class="desk" id="desk"><div id="stage"></div></div></section><aside class="right" id="right" aria-label="调整"></aside></div>`;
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
  $("#pages").innerHTML = r.pages.map((p, i) => `<button data-a="page" data-v="${i}" aria-current="${i === U.page}">${th(withOv(d, i, p))}第 ${i + 1} 张</button>`).join("");
  $("#undo").disabled = !U.hist.length;
  $("#redo").disabled = !U.fut.length;
  scale();
  place();
}
const els = () => ((U.doc.ov ??= {})[U.page] ??= []),
  cur = () => els().find((e) => e.id === U.sel);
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
  const n = U.blk != null && $(`#stage .q[data-b="${U.blk}"]`);
  if (!n) return;
  const R = n.getBoundingClientRect(),
    K = k.getBoundingClientRect();
  k.insertAdjacentHTML(
    "beforeend",
    `<div id="tool">${[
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
  if (p[0] === "h") return (p[1] === "title" ? d.title : d.qs[p[1]]?.[p[2]][p[3]]) ?? "";
  const n = d.notes[p[1]];
  if (!n) return "";
  return (p[2] === "m" ? n.m?.[p[3]]?.[4] : p[2] === "side" ? n.side?.[p[3]]?.[1] : n.block?.[p[3]]?.[2][p[4]]) ?? "";
};
const setF = (k, v) => {
  const d = U.doc,
    p = k.split("|");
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
    f = n && n.closest?.("[data-t]");
  if (!f || s.isCollapsed) return toast("先选中要突出的几个字，再点“标重点”。");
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
const FONTS = () => [["黑体", SANS], ["宋体", SERIF], ["楷体", KAI], ...HF.filter(([k]) => U.fams.has("WB Hand " + k)).map(([k, n]) => [n, `'WB Hand ${k}'`])];
const COLS = ["#161616", "#FFFFFF", "#D91F38", "#1F6FC4", "#1F8049", "#FFD84D", "#E8487F", "#C4500C"];
const colors = (a, v, none) =>
  `<div class="dots">${none ? `<button data-a="${a}" data-v="" aria-pressed="${!v}">无</button>` : ""}${COLS.map((c) => `<button class="dot" data-a="${a}" data-v="${c}" aria-pressed="${c === v}" aria-label="${c}" style="background:${c}"></button>`).join("")}<input type="color" data-c="${a}" value="${/^#\w{6}$/.test(v) ? v : "#888888"}" aria-label="自选颜色"></div>`;
const opts = (l, v) => l.map(([k, n]) => `<option value="${esc(k)}" ${String(k) === String(v) ? "selected" : ""}>${n}</option>`).join("");
function right() {
  const d = U.doc,
    e = cur(),
    el = $("#right");
  if (!el || !d) return;
  if (e) {
    el.innerHTML = elPanel(e);
    return;
  }
  const v = cfg(d);
  el.innerHTML = `<div><h2>换一版，改过的内容会保留</h2><div class="strip">${VS.map((s, i) => `<button data-a="style" data-v="${i}" aria-pressed="${i === d.style}" title="${s.n}" aria-label="${s.n}"><div class="th"></div></button>`).join("")}</div></div>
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
<div><span class="lb">题号</span><div class="seg"><button data-a="num" data-v="orig" aria-pressed="${d.num === "orig"}">按原卷</button><button data-a="num" data-v="seq" aria-pressed="${d.num === "seq"}">从 1 开始</button></div></div>
<div><h2>加东西</h2><div class="seg"><button data-a="addt">文字</button><button data-a="addr">色块</button><button data-a="pic">图片</button>${STICK.map((s, i) => `<button data-a="adds" data-v="${i}">${s[0]}</button>`).join("")}</div></div>
<div><h2>检查</h2><ul class="chk" id="chk"></ul></div>
<div class="row">${U.ticket ? '<button class="go" data-a="put">放进这篇的次图</button>' : ""}<button class="${U.ticket ? "" : "go"}" data-a="save">存好</button><button data-a="png">下载这张</button><button data-a="zip">下载全套</button><p class="mut">放进选题单和下载时会自动存一份，这些题就算用过了。</p></div>`;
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
    u = pagesOf(d).used[0] || [];
  for (const b of document.querySelectorAll(".strip [data-a=style]")) {
    const i = +b.dataset.v,
      x = { ...d, style: i, font: fontFor(i), ans: "", ink: null, pages: 1, mode: "auto", fix: [u], order: [], num: "orig" };
    await docFonts(x);
    await tick();
    if (g !== sg || !b.isConnected) return;
    b.firstChild.innerHTML = `<div class="pg">${layout(x).pages[0] || ""}</div>`;
    scale();
  }
}
const unseen = (d) =>
  d.marks
    ? pagesOf(d)
        .used.flat()
        .filter((s) => d.notes[s] && !d.seen.includes(s))
    : [];
const allSeen = () => {
  const n = unseen(U.doc).length;
  if (n) toast(`有 ${n} 道题的批注还没人看过。对一遍，再点右边的“批注我看过了”。`);
  return !n;
};
const dups = (d) => pagesOf(d).used.flat().filter(usedBy);
function checks() {
  const el = $("#right #chk");
  if (!el || !U.doc) return;
  const d = U.doc,
    r = pagesOf(d),
    on = r.used.flat(),
    dup = dups(d),
    n = unseen(d).length,
    bare = on.filter((s) => !d.notes[s]).length,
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
  if (bare && d.marks) w.push(`${bare} 道题还没有批注，只圈了关键词、标了答案`);
  if (dup.length) w.push(`第 ${dup.map((s) => d.qs[s].no).join("、")} 题${[...new Set(dup.map(usedBy))].join("、")}用过，点题目可以换一道`);
  else ok.push("题目和同事不重复");
  if (u) w.push(`${u}今天也用了“${VS[d.style].n}”，换一版更稳`);
  if (!r.warn.length) ok.push("没有字被切掉，批注都放下了");
  if (!bad.length) ok.push("没有谐音字和夸大的说法");
  if (!n && d.marks) ok.push("批注有人看过了");
  el.innerHTML =
    (n ? `<li class="w">${n} 道题的批注是 AI 写的，还没人看过<br><button data-a="seen" style="margin-top:6px">批注我看过了</button></li>` : "") +
    w.map((t) => `<li class="w">${esc(t)}</li>`).join("") +
    ok.map((t) => `<li>${esc(t)}</li>`).join("");
}

/* ---------- AI 写批注：一次 5 道，三批一起写，先写图上用到的 ---------- */
const ask = (p, srcs, again, keep) => api(`/api/yati/papers/${p.id}/notes`, { srcs, again, keep }).then((r) => r.notes);
async function aiRun(again) {
  const p = U.paper,
    c = { stop: false },
    first = U.doc?.paper === p.id ? pagesOf(U.doc).used.flat() : U.cur.order.slice(0, U.h.mode === "pick" ? 99 : U.h.pages * 8),
    rank = (q) => {
      const i = first.indexOf(q.src);
      return i < 0 ? 999 + q.src : i;
    },
    todo = usable()
      .filter((q) => again || !p.notes[q.src])
      .sort((a, b) => rank(a) - rank(b))
      .map((q) => q.src),
    jobs = [];
  for (let i = 0; i < todo.length; i += 5) jobs.push(todo.slice(i, i + 5));
  if (!jobs.length) return;
  AI.run = {
    abort() {
      c.stop = true;
    },
  };
  const run = AI.run;
  Object.assign(AI, { ok: 0, bad: 0, all: todo.length });
  refreshLeft();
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
      if (AI.run === run && $("#ai")) $("#ai").innerHTML = aiBox();
    }
  };
  await Promise.all([work(), work(), work()]);
  if (AI.run !== run) return;
  AI.run = null;
  refreshLeft();
  if (U.doc) checks();
  toast(err && !AI.ok ? err : err ? `写好 ${AI.ok} 道，都留着。没写完是因为：${err}` : `写好 ${AI.ok} 道${AI.bad ? `，${AI.bad} 道没通过核对，可以再点一次` : ""}。导出前对一遍。`);
}

/* ---------- 存、下载、放进选题单 ---------- */
/** 存一份，图上的题就算用过了。同事刚好抢先用了同一道题时不存，提醒换题 */
async function saveDoc() {
  await shown();
  const d = U.doc,
    r = await api("/api/yati/docs", { id: U.docId, paper_id: d.paper, exam: U.exam, style: d.style, srcs: pagesOf(d).used.flat(), known: dups(d), doc: packed(d) });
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
  return allSeen() && (await saveDoc());
};
const nameOf = (i) => `${U.exam}-押题${i + 1}.png`.replace(/[\\/:*?"<>|]/g, "");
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
const once = (f) => async () => {
  if (busy) return;
  if (U.doc) commit();
  busy = true;
  app.inert = true;
  try {
    await f();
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
  download(zip(files), `${U.exam}-押题.zip`.replace(/[\\/:*?"<>|]/g, ""));
  toast(`${n} 张下载好了，也存了一份。`);
}
/** 放进选题单：再放一次会换掉上次放的那几张，不会越放越多 */
async function putTicket() {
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
    if (!old[i]) await api(url, { image_id: id, role: "押题" }, "PATCH");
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
        `<section class="set"><h2>${esc(e)}</h2><div class="items">${l.map(([d, i]) => `<div><div class="ths" data-doc="${i}"><div class="th"></div><div class="th"></div></div><p style="margin-top:8px"><b>${VS[d.doc.style]?.n || "押题"}</b><br><span class="mut">${esc(d.who)}，${esc(d.at.slice(5, 16))}</span></p><div class="row" style="margin-top:6px"><button data-a="reopen" data-v="${i}">${d.mine ? "继续改" : "复制一份改"}</button>${d.can_delete ? `<button data-a="deldoc" data-v="${i}" class="txt">删除</button>` : ""}</div></div>`).join("")}</div></section>`,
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
const later = (f) => {
  clearTimeout(later.t);
  later.t = setTimeout(f, 350);
};
const A = {
  async view(v) {
    // 正在改图时点“做图”，就是回去挑版式
    if (v === "make" && U.view === "make" && U.doc) return A.back();
    if (U.doc) commit();
    if (v === "done") await loadDone();
    U.view = v;
    U.sel = U.blk = null;
    shell();
  },
  file() {
    $("#file").click();
  },
  async delpaper() {
    const p = U.paper;
    if (!confirm(`删掉“${p.title}”和它的批注？做好的图不受影响。`)) return;
    await api(`/api/yati/papers/${p.id}`, null, "DELETE");
    U.papers = U.papers.filter((x) => x.id !== p.id);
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
  async open(v) {
    const d = mkDoc(+v);
    await docFonts(d);
    openDoc(d);
    refreshUsed().then(checks);
  },
  back() {
    if (!U.doc) return;
    commit();
    const d = U.doc;
    if (U.dirty || U.docId) U.last = { doc: d, id: U.docId };
    if (history.state?.edit) history.replaceState(null, "");
    if (d.paper === U.paper?.id && U.cur) {
      for (const k in U.cur) if (k !== "qs" && k !== "notes") U.cur[k] = J(d[k]);
      Object.assign(U.cur.qs, J(d.qs));
      Object.assign(U.cur.notes, J(d.notes));
      Object.assign(U.h, { title: d.title, marks: d.marks, pages: d.pages });
    }
    U.doc = null;
    U.sel = U.blk = null;
    shell();
  },
  async resume() {
    const l = U.last;
    if (!l) return;
    await docFonts(l.doc);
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
    aiRun();
  },
  aiagain() {
    aiRun(true);
  },
  aistop() {
    AI.run?.abort();
    AI.run = null;
    refreshLeft();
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
    const d = U.doc,
      to = { style: +v, font: fontFor(+v), ans: "", ink: null };
    await docFonts({ ...d, ...to });
    if (U.doc !== d) return;
    change(() => Object.assign(d, to));
  },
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
    U.doc = null;
    U.docId = null;
    if (history.state?.edit) history.replaceState(null, "");
    U.view = "done";
    U.sel = U.blk = null;
    await refreshUsed();
    if (U.paper && U.cur) drawQs();
    shell();
    toast("存好了，全组都能看到。");
  }),
  png: once(() => savePng(false)),
  zip: once(() => savePng(true)),
  put: once(putTicket),
  async reopen(v) {
    const x = U.done[v],
      d = J(x.doc);
    if (U.paper?.id !== x.paper_id) {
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
    if (U.last?.id === x.id) U.last.id = null;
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
  if (b.closest("#tool") && !U.doc?.qs[U.blk]) return frame();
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
  if ((t.id === "etext" || t.id === "efs" || t.id === "erot" || t.dataset.c) && !c()) return;
  if (t.id === "htitle") {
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
    const f = t.files[0];
    t.value = "";
    if (t.id === "file") readFile(f);
    else picture(f, (src, r) => put({ k: "i", src, x: 240, y: 480, w: 600, h: Math.round(600 / r), rad: 12 }));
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
  if (!desk || !desk.contains(e.target) || e.target.closest("#tool")) return;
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
    const q = !f && e.target.closest("#stage .q");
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
  const c = cur(),
    o = J(c),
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
  if (!history.state?.edit && U.doc) A.view("make");
  else if (history.state?.edit && !U.doc && U.last) A.resume();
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
  try {
    localStorage.setItem(
      draftKey(),
      ser4({ paper: U.paper?.id, h: U.h, cur: U.cur && { ...U.cur, qs: 0, notes: 0 }, doc: U.doc, docId: U.docId, dirty: U.dirty, last: U.last, exam: U.exam }),
    );
  } catch {
    /* 贴了大图放不下，就不留草稿 */
  }
};
const keep = () => {
  clearTimeout(keep.t);
  keep.t = setTimeout(keepNow, 300);
};
async function start() {
  const tid = new URLSearchParams(location.search).get("ticket");
  const [r, fams, t] = await Promise.all([api("/api/yati/papers"), families(), tid ? api(`/api/tickets/${encodeURIComponent(tid)}`).catch(() => null) : null]);
  Object.assign(U, { me: r.me, papers: r.papers, today: r.today, fams, ticket: t?.item && t.item.status === "making" ? { id: t.item.id, exam_name: t.item.exam_name } : null });
  const raw = localStorage.getItem(draftKey());
  try {
    await boot(JSON.parse(raw) || {});
  } catch (e) {
    // 草稿打不开也不能挡住整个页面。留一份底，方便以后找回
    if (!raw) throw e;
    console.error(e);
    localStorage.setItem(draftKey() + ":bad", raw);
    U.doc = U.docId = U.last = null;
    await boot({});
    toast("上次做到一半的内容打不开了，请重新挑一版。存过的都在“做好的图”里。");
  }
}
/** old 是上次留下的草稿 */
async function boot(old) {
  const fit = U.ticket && U.papers.find((p) => p.exam && (U.ticket.exam_name.includes(p.exam) || p.exam.includes(U.ticket.exam_name))),
    want = (old.doc && old.paper) || fit?.id || old.paper || U.papers[0]?.id;
  if (U.papers.some((p) => p.id === want)) {
    setPaper((await api(`/api/yati/papers/${want}`)).paper);
    if (old.paper === want && old.h && old.cur) {
      const { qs, notes } = U.cur;
      U.h = { ...U.h, ...old.h };
      U.cur = { ...U.cur, ...old.cur, qs, notes };
      if (U.h.mode === "auto" && !old.doc && U.cur.order.some(usedBy)) drawQs();
    }
  }
  await shown();
  U.last = old.last?.doc ? old.last : null;
  if (!old.doc) return shell();
  U.exam = U.ticket?.exam_name || old.exam || U.exam;
  await docFonts(old.doc);
  if (!pagesOf(old.doc).pages.length) throw Error("草稿里没有题目");
  openDoc(old.doc, old.docId, old.dirty);
}
start().catch((e) => {
  console.error(e);
  app.innerHTML = `<div class="load"><p>${/[一-龥]/.test(e.message) ? esc(e.message) : "这一页没有打开。"}</p><p style="margin-top:14px"><button data-a="retry">重新打开</button></p></div>`;
});
