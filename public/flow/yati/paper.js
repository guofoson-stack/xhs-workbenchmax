/* ---------- 整份卷子：题目、答案、解析、模块 ----------
   这里只认题，不读文件。PDF 读成一行行字只有一套读法：src/lib/reader（素材库和做笔记时传的都走它） */
const CJ = "[^\\x00-\\x7f]",
  tidy = (s) =>
    s
      .replace(/\u3000/g, "  ")
      .replace(/ {3,}/g, "  ")
      .replace(new RegExp(`(?<=${CJ}) (?=${CJ})`, "g"), "")
      .replace(new RegExp(`(?<=${CJ}) {1,2}(?=[\\x21-\\x7e])|(?<=[\\x21-\\x7e]) {1,2}(?=${CJ})`, "g"), "")
      .replace(/（\s*）|\(\s*\)/g, "（　　）")
      .trim();
/** 判断题：没有选项，答案写正确、错误，或者 A（正确）。当成两个选项的题 */
const JUDGE = ["正确", "错误"],
  judge = (a) => (/^(正确|对|√|A)$/.test(a) ? "A" : /^(错误|错|×|B)$/.test(a) ? "B" : a);
export const isJudge = (o) => o.length === 2 && /^(正确|对|√)$/.test(o[0]) && /^(错误|错|×)$/.test(o[1]);
/** 答案在图上怎么写。判断题原卷没有选项，不印“A.正确 B.错误”，答案写成 √ 或 × */
/** 一段材料最多多少字。再长，材料加一道题一张图就放不下了 */
export const MAT_MAX = 900;
/** 带材料的题：材料印在这张图里这组题的第一道前面。mg 是这组题的记号，同一组挨着的只印一次 */
export const showMat = (qs, on, i) => !!qs[on[i]].m?.length && (!i || qs[on[i - 1]].mg !== qs[on[i]].mg);
/* 下面留的空用外面一层的内边距：用外边距的话量高度时量不到，排出来会比算的高 */
export const matHtml = (q, esc, pad = 0, w = 0, grid = false, cw = 900, lhs = {}) => {
  // 连着的几行表格（用 Tab 隔开格子的）画成一张表
  let h = "",
    rows = [];
  const out = () => {
    // 不用网页的表格：画布那一版会自己重算表格的列宽和折行，高度和排版时对不上，后面的手写批注就全错位了。
    // 用一格一格对齐的字（和选项一样的排法），字不折行。横线纸上行高和正文一样，每行都落在线上
    const n = Math.max(...rows.map((r) => r.length)),
      /* 表比这一栏宽（双栏试卷、左题右解析那种窄栏）：整张表的字和列距一起缩到放得下，最多缩到六成。不缩就会伸到栏外面去 */
      wide = (t) => [...t].reduce((a, c) => a + (c.charCodeAt(0) < 256 ? 0.55 : 1), 0),
      em = grid ? 1 : 0.88,
      need = Array.from({ length: n }, (_, i) => Math.max(...rows.map((r) => wide(r[i] ?? "")))).reduce((a, c) => a + c, 0) * em * (lhs.fs || 0) * 1.04 + 24 * (n - 1),
      k = lhs.fs && need > (w || cw) - 17 ? Math.max(0.6, ((w || cw) - 17) / need) : 1;
    if (rows.length)
      h += `<div style="display:grid;grid-template-columns:repeat(${n},max-content);column-gap:${Math.round(24 * k)}px;white-space:nowrap;${grid ? (k < 1 ? `font-size:${k.toFixed(3)}em;` : "") : `font-size:${(em * k).toFixed(3)}em;line-height:1.5;`}">${rows
        .map((r) => Array.from({ length: n }, (_, i) => `<div${i ? ' style="text-align:right"' : ""}>${esc(r[i] ?? "")}</div>`).join(""))
        .join("")}</div>`;
    rows = [];
  };
  for (const t of q.m)
    if (t.includes("\t")) rows.push(t.split("\t"));
    else if (IMG.test(t)) {
      // 材料里的图表，居中。左边有一条线和缩进，能用的宽度少 17
      const [, p, pw, ph] = t.match(IMG);
      out();
      h += picHtml({ p, w: +pw || 1200, h: +ph || 600 }, (w || cw) - 17, { ...lhs, mid: true });
    } else {
      out();
      h += `<div>${esc(t)}</div>`;
    }
  out();
  return `<div style="padding-bottom:${pad}px;${w ? `width:${w}px;` : ""}"><div class="mt" style="border-left:3px solid #9a9a9a;padding-left:14px;color:#333"><div><b>材料</b></div>${h}</div></div>`;
};
export const said = (q) => (isJudge(q.o) ? ({ A: "√", B: "×" }[q.a] ?? q.a) : q.a);
/** 选项够不够：四个，或者是判断题 */
export const fullOpt = (o) => (o.length >= 4 || isJudge(o)) && o.every(Boolean);
/** 题里原来有图的地方，只从存着的资料转成卷子时才有 */
export const PIC = "\uFFFC";
/** 一行只有记号加地址的，是一张存下来了的图（原卷里单独占一块的图）。后面的宽高是主机存的时候补上的 */
const IMG = /^\uFFFC(资料\/[^|\s]+)(?:\|(\d+)\|(\d+))?$/;
/** 一张图抵多少字的材料 */
const MAT_PIC = 300;
/** 选项全在图里（图形推理）：选项是空的，不印选项那一行，答案写在括号里 */
export const picOpt = (o) => o.length >= 4 && o.every((t) => !t);
/** 不印选项的题：判断题，和选项在图里的 */
export const noOpt = (o) => isJudge(o) || picOpt(o);
/**
 * 图印多大。原卷一行大约 470 磅宽，图在原卷上占一行的几成，这里也占几成；栏窄的时候不跟着缩得太小。
 * 太高的缩一点。lh 给了就把占的高度凑成整行：横线纸、方格纸上，图后面的字还落在线上
 */
export const picHtml = (m, cw, { lh = 0, lh0 = lh, mid = false, blend = false } = {}) => {
  const HMAX = 430;
  let w = Math.min(cw, (m.w / 4) * Math.max(cw / 470, 1.3)),
    h = (w * m.h) / m.w;
  if (h > HMAX) [w, h] = [(w * HMAX) / h, HMAX];
  [w, h] = [Math.round(w), Math.round(h)];
  /* 占几行按原来的行高 lh0 算，高度按这一张实际的行高 lh 给：一张图上行高会略微拉开一点把页面铺满 */
  const H = lh ? Math.ceil((h + 10) / lh0) * lh : h + 14,
    top = Math.round((H - h) / 2);
  /* blend：纸有底色、有横线的版式，图的白底透出纸来，不盖成一块白 */
  return `<div class="pic" style="height:${H}px;box-sizing:border-box;padding-top:${top}px${blend ? ";mix-blend-mode:multiply" : ""}${mid ? `;padding-left:${Math.round((cw - w) / 2)}px` : ""}"><img src="/api/cover-original?path=${encodeURIComponent(m.p)}" width="${w}" height="${h}" style="display:block;width:${w}px;height:${h}px"></div>`;
};
/** 一道题的图，印在题干后面 */
export const picsHtml = (q, cw, o) => (q.im || []).map((m) => picHtml(m, cw, o)).join("");
export const NEG = /错误|不正确|不符|不属于|不能|不恰当|不准确|不合适|不包括|不是|有误|违反|违法/;
/** 从第 i 行起读答案和解析：先收答案表，再收逐题解析；题号重新从 1 开始时按顺序对应 */
export function parseKey(lines, i = 0) {
  const tab = [],
    ex = [],
    // 一行里连着几段的答案表：“1-5 BADCB 6-10 ACDBA”“1.B 2.A 3.D”
    SEG = /(\d{1,3})\s*(?:[~～—–\-至]+\s*(\d{1,3}))?\s*[题:：.．、]*\s*((?:[A-E]{1,5}(?![a-z])[\s,，、]*)+)/g;
  let c = null;
  for (; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!c && /^\d/.test(t) && !t.replace(SEG, "").replace(/[\s;；,，、.。|]/g, "")) {
      const segs = [...t.matchAll(SEG)],
        out = [];
      for (const [, a, b, v] of segs) {
        const k = v.replace(/[\s,，、]+/g, " ").trim(),
          l = !b ? [k.replace(/ /g, "")] : / /.test(k) ? k.split(" ") : [...k];
        if (b && l.length !== +b - +a + 1) break;
        l.forEach((x, j) => out.push([+a + j, x]));
      }
      if (out.length > 1 && segs.length && out.length >= segs.length) {
        tab.push(...out);
        continue;
      }
    }
    const m =
        t.match(
          /^(\d{1,3})\s*[.．、:：]?\s*(?:【(?:参考|正确)?答案】|(?:参考|正确)?答案\s*[:：]?)?\s*([A-E]{1,5}|正确|错误|√|×)(?![A-Za-z、])\s*(?:[（(]\s*(?:正确|错误|对|错)\s*[)）])?\s*[。．.、,，]?\s*(?:【解析】|解析\s*[:：])?\s*(.*)$/,
        ) || t.match(/^(\d{1,3})\s*[.．、:：]\s*(【(?:解析|详解|考点|答案)[^】]*】|解析\s*[:：])\s*(.*)$/),
      n = m && +m[1],
      mark = /^\d+\s*[.．、:：]?\s*(【|答案|参考答案|正确答案|解析)/.test(t);
    // 中间有一道没认出来，也接着往后读
    if (m && (n === (c ? c.no + 1 : 1) || (n === 1 && c) || (mark && c && n > c.no && n <= c.no + 6))) {
      c = { no: n, a: /^[【解]/.test(m[2]) ? "" : m[2], e: m[3] };
      ex.push(c);
      continue;
    }
    if (/^[一二三四五六七八九十]+\s*、/.test(t) && t.length < 30) {
      if (/申论|作文|写作/.test(t)) break;
      continue;
    }
    if (c && !/^(常识判断|言语理解与表达|数量关系|判断推理|资料分析)$/.test(t)) c.e += (/^([A-E]([、，和][A-E])*\s*项|[①-⑨])/.test(t) ? "\n" : "") + t;
  }
  // 答案只写在解析末尾：“故本题选 B”“答案为 B”
  for (const x of ex)
    if (!x.a)
      x.a = [...x.e.matchAll(/(?:答案(?:为|是|选)?\s*[:：]?|故(?:本题)?(?:应)?选(?:择)?|本题(?:应)?选(?:择)?|因此选(?:择)?)\s*([A-E]{1,5})(?![A-Za-z])/g)].at(-1)?.[1] || "";
  return { tab, ex: ex.filter((x) => x.a || x.e) };
}
/** 大题标题后面的括号太长，折成了两三行的，接回一行：“一、判断题（本大题共 20 小题……正确” “的选 A）” */
const whole = (l) => {
  const out = [];
  const open = (t) => (t.match(/[（(]/g) || []).length > (t.match(/[)）]/g) || []).length;
  for (let i = 0; i < l.length; i++) {
    let t = l[i].trim();
    if (/^[一二三四五六七八九十]+\s*、\s*[^，。？！：（(]{2,14}\s*[（(]/.test(t) && open(t)) {
      let k = i + 1,
        s = t;
      while (k < l.length && k <= i + 3 && open(s) && !/^(\d{1,3}\s*[.．、]|[A-E]\s*[.．、]|[一二三四五六七八九十]+\s*、)/.test(l[k].trim())) s += l[k++].trim();
      if (!open(s)) [t, i] = [s, k - 1];
    }
    out.push(t);
  }
  return out;
};
/** key：题目和答案分成两个文件时，另一个文件里读出来的答案 */
export function parsePaper(raw, key) {
  const lines = whole(raw);
  const SEC = /^[一二三四五六七八九十]+\s*、\s*([^，。？！：]{2,14}?)\s*([（(].*[）)])?$/,
    OPT = /^[A-E]\s*[.．、]/,
    ANS = /^(?:【(?:参考|正确)?答案】|(?:参考|正确)?答案\s*[:：])\s*([A-E]{1,5}|正确|错误|√|×)/;
  let qs = [],
    q = null,
    last = null,
    sec = "",
    mat = [],
    /* 正在收的那段材料：“回答第 X～Y 题”后面、第一道题前面的字 */ mcur = null,
    title = "",
    exam = "",
    i = 0,
    stop = false;
  const isAns = (t) => /^[\s一二三四五六七八九十、第部分附件：:]*(参考)?答案(\s*(与|及|和)?\s*(详细)?(解析|详解))?\s*$|答案速查|答案与解析$|答案及解析$/.test(t);
  for (; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t) continue;
    if (qs.filter((x) => x.o.length || /判断(?!推理)|是非/.test(x.sec)).length > 2 && isAns(t)) break;
    if (/^第[二三四]部分.*(申论|主观|写作|案例)|^(申论|主观题|案例分析题|作文)\s*$/.test(t)) {
      stop = true;
      q = null;
      continue;
    }
    if (!title && !qs.length && /(卷|试题|真题|模拟)/.test(t) && t.length < 40 && !/^\d{1,3}\s*[.．、]/.test(t)) {
      title = tidy(t).replace(/\s/g, "");
      const up = (i ? lines[i - 1] : "").replace(/\s/g, ""),
        w = (title.match(/^(.{2,24}?)(?:\d{4}年)?(?:事业单位|公务员|公开|统一)?(?:招聘|招录|考试)/) ||
          up.match(/^(.{2,24}?)(?:\d{4}年)?(?:事业单位|公务员|公开|统一)?(?:招聘|招录|考试)/) ||
          [])[1];
      if (w) {
        exam = w.replace(/^20\d\d年?/, "");
        if (!title.includes(exam)) title = exam + title;
      }
    }
    const r = t.match(/(?:回答|完成|作答)\s*第?\s*(\d+)\s*[~～—–\-至到]+\s*(\d+)/);
    if (r) {
      mcur = [+r[1], +r[2], []];
      mat.push(mcur);
      // 这句话里除了“回答第几题”还带着正文的，正文留下
      const rest = t.replace(/[^。；]*(?:回答|完成|作答)\s*第?\s*\d+\s*[~～—–\-至到]+\s*\d+\s*题?[。：:]?/, "").trim();
      if (rest.length > 12) mcur[2].push(rest);
      q = null;
      continue;
    }
    const s = t.match(SEC);
    if (s && !OPT.test(t)) {
      mcur = null;
      if (stop && /申论|资料|要求|材料/.test(s[1])) continue;
      sec = s[1].trim();
      q = null;
      continue;
    }
    if (stop) continue;
    if ((last === "o" || last === "i") && /^（[一二三四五六七八九十]+）\s*[^，。？]{2,12}\s*([（(].*[）)])?$/.test(t)) {
      q = null;
      continue;
    }
    // 单独一块的图：题干、选项后面的跟着这道题；材料里的留在材料里。解析里的不要
    const pic = t.match(IMG);
    if (pic) {
      if (q && last !== "e") {
        (q.im ||= []).push(pic[1]);
        // i：题干后面已经跟了图。再往下不是选项的字，是下一节的标题或者题干接着说，不能直接接到题干那句话后面
        if (last === "q") last = "i";
      } else if (!q && mcur) mcur[2].push(t);
      continue;
    }
    const m = t.match(/^(\d{1,3})\s*[.．、]\s*(.*)$/);
    if (m) {
      const n = +m[1],
        prev = qs.at(-1);
      // 选项还没出现过，又从 1 开始：前面那几条是注意事项。前面是判断题的不算
      const tf = !!prev && /判断(?!推理)|是非/.test(prev.sec);
      if (n === 1 && !(prev && (tf ? prev.sec !== sec : qs.some((x) => x.o.length)))) qs = [];
      if (!qs.length ? n === 1 : n === prev.no + 1 || (n === 1 && (prev.o.length || tf) && prev.sec !== sec)) {
        q = { no: n, sec, q: [m[2]], o: [], a: "", e: "" };
        mcur = null;
        qs.push(q);
        last = "q";
        continue;
      }
    }
    if (!q) {
      // 材料里的表格：读出来是一行行、格子之间隔两个空格。留着前面的空格，空着的格子才对得上列
      if (mcur) mcur[2].push(lines[i].replace(/\s+$/, "").split("  ").length >= 3 ? lines[i].replace(/\s+$/, "") : t);
      continue;
    }
    const an = t.match(ANS);
    if (an) {
      q.a = an[1];
      q.e = t
        .replace(ANS, "")
        .replace(/^[。.\s]+/, "")
        .replace(/^【?解析】?[:：]?/, "");
      last = "e";
      continue;
    }
    if (last === "e") {
      q.e += "\n" + t.replace(/^【?解析】?[:：]?/, "");
      continue;
    }
    if (OPT.test(t)) {
      for (const o of t.split(/\s+(?=[A-E]\s*[.．、])/)) q.o.push(o.replace(/^[A-E]\s*[.．、]\s*/, ""));
      last = "o";
      continue;
    }
    if ((last === "q" && /^([①-⑨]|[a-e][.．、])/.test(t)) || last === "i") {
      // 图下面单独一行的“A B C D”是图里选项的记号，不是题干
      if (/^[A-E](\s+[A-E]){2,4}$/.test(t)) continue;
      q.q.push(t);
      last = "q";
      continue;
    }
    const A = q[last];
    A[A.length - 1] += (/[\x21-\x7e]$/.test(A.at(-1)) && /^[A-Za-z]/.test(t) ? " " : "") + t;
  }
  const { tab, ex } = key || parseKey(lines, i);
  const seqOk = ex.length === qs.length;
  qs.forEach((x, j) => {
    const e = seqOk ? ex[j] : ex.find((y) => y.no === x.no),
      k = tab.length === qs.length ? tab[j] : tab.find((y) => y[0] === x.no);
    if (!x.a) x.a = e?.a || k?.[1] || "";
    if (!x.e) x.e = e?.e || "";
    if (e && k && e.a !== k[1]) x.bad = "答案表和解析写的答案不一样";
  });
  const out = qs.map((x, j) => {
    const im = x.im || [];
    // 判断题没印选项的，补上正确、错误
    if (!x.o.length && x.a && (/判断(?!推理)|是非/.test(x.sec) || /^(正确|错误|√|×)$/.test(x.a)) && /^[AB]$/.test(judge(x.a))) x.o = [...JUDGE];
    // 没有文字选项、题干后面跟着图的：选项在图里。留出几个空的选项，答案照样能对上
    else if (!x.o.length && im.length && /^[A-E]+$/.test(x.a)) x.o = Array(Math.max(4, "ABCDE".indexOf(x.a.at(-1)) + 1)).fill("");
    if (isJudge(x.o)) x.a = judge(x.a);
    const pic = [...x.q, ...x.o].some((t) => t.includes(PIC));
    for (const k of ["q", "o"]) x[k] = x[k].map((t) => t.replaceAll(PIC, ""));
    x.e = x.e.replaceAll(PIC, "").replace(/^[（(](正确|错误|对|错)[)）]\s*(【解析】)?/, "");
    const q = x.q.flatMap((t) => t.split(/(?=将以上\s*\d+\s*[个句])/)).map(tidy),
      o = x.o.map(tidy),
      s = q.join("");
    let no = "";
    const mt = mat.find(([a, b]) => x.no >= a && x.no <= b),
      /* 表格的一行存成用 Tab 隔开的格子，印的时候画成表。格子里的字不能挤到一起（15103 和 －4.6 挤成 15103－4.6 就读错了） */
      ml = mt
        ? mt[2]
            .map((t) => (IMG.test(t) ? t : t.replaceAll(PIC, "")))
            .map((t) => (IMG.test(t) ? t : t.split("  ").length >= 3 ? t.split("  ").map(tidy).join("\t") : tidy(t)))
            .filter((t) => t.trim())
            // 一段话正好跨了两页，读出来是两段：前半截没有收尾的标点，就接回去
            .reduce((l, t) => {
              const p = l.at(-1),
                text = (x) => !IMG.test(x) && !x.includes("\t");
              if (p && text(p) && text(t) && p.length >= 60 && !/[。！？；：:.!?”’）)》\]]$/.test(p)) l[l.length - 1] = p + t;
              else l.push(t);
              return l;
            }, [])
        : [],
      mp = ml.filter((t) => IMG.test(t)).length,
      mn = ml.filter((t) => !IMG.test(t)).join("").replace(/\t/g, "").length + mp * MAT_PIC;
    // 材料跟着题走，里面单独一块的图表也跟着；夹在字中间的小图没存下来、没读到字、太长的还是用不了。
    // 早先带图的一律记“有图片”“材料里有图”；现在读过还用不了的换一个说法，素材库就不再提示“重新读”
    if (mt && mt[2].some((t) => t.includes(PIC) && !IMG.test(t))) no = "材料里的图没存下来";
    else if (mt && !ml.length) no = "要带材料";
    else if (mt && mn > MAT_MAX) no = "材料太长，一张图放不下";
    else if (pic || (!im.length && !mp && /图形|问号处|下图|如图|左图|右图|所给.{0,8}图|立体图|折成|展开图/.test(s))) no = "题里的图没存下来";
    else if (/[A-Za-z]{26,}/.test(s + o.join(""))) no = "英文挤在一起了";
    else if (!fullOpt(o) && !(picOpt(o) && im.length)) no = "选项没读全";
    else if (!/^[A-E]+$/.test(x.a)) no = "没找到答案";
    else if (x.bad) no = x.bad;
    return {
      src: j + 1,
      no: x.no,
      sec: x.sec || "题目",
      q,
      o,
      a: x.a,
      e: tidy(x.e.replace(/\n/g, "\u0001"))
        .replace(/\u0001/g, "\n")
        .trim(),
      skip: no,
      ...(mt && ml.length && { m: ml, mg: mt[0] }),
      ...(im.length && { im }),
    };
  });
  return { title: title.replace(/\s+/g, ""), exam, qs: out };
}

/* ---------- 一次传几份：分清哪份是题目、哪份是答案，再配成一套 ---------- */
const good = (q) => fullOpt(q.o),
  answered = (q) => /^[A-E]+$/.test(q.a),
  keyOf = (k, qs) => (j) =>
    (k.ex.length === qs.length ? k.ex[j] : k.ex.find((y) => y.no === qs[j].no)) || {
      a: (k.tab.length === qs.length ? k.tab[j] : k.tab.find((y) => y[0] === qs[j].no))?.[1] || "",
      e: "",
    };
const grams = (t) => {
  const h = t.replace(/[^\u4e00-\u9fff]/g, "");
  return new Set(Array.from({ length: Math.max(0, h.length - 1) }, (_, i) => h.slice(i, i + 2)));
};
const share = (a, b) => (a.size ? [...a].filter((x) => b.has(x)).length / a.size : 0);
/** 看一份文件是什么：full 带答案的卷子，q 只有题目，a 只有答案，"" 认不出 */
export function readKind(name, lines) {
  const p = parsePaper(lines),
    key = parseKey(lines),
    nq = p.qs.filter(good).length,
    na = p.qs.filter((q) => good(q) && answered(q)).length,
    nk = Math.max(key.ex.length, key.tab.length),
    kind = nq && na >= nq * 0.5 ? "full" : nk >= Math.max(3, nq * 0.8) ? "a" : nq >= 3 ? "q" : "";
  return { name, lines, kind, n: kind === "a" ? nk : nq, p, key };
}
const bare = (n) => n.replace(/\.\w+$/, "").replace(/参考|答案|解析|详解|题目|试题|题本|原卷|学生版|教师版|无答案|[\s_\-—+（）()【】]/g, "");
/** 名字里写的第几套，没写就是空 */
export const setNo = (n) => {
  const m = bare(n).match(/[卷套第]([一二三四五六七八九十]|\d{1,2})(?!\d)|([一二三四五六七八九十]|\d{1,2})[卷套]|([一二三四五六七八九十]|\d{1,2})$/);
  return m ? String("一二三四五六七八九十".indexOf(m[1] || m[2] || m[3]) + 1 || +(m[1] || m[2] || m[3])) : "";
};
/** 题目 q 和答案 a 像不像一套。近 = 解析里的词和自己那道题重合多少，远 = 和别的题重合多少 */
export function fit(q, a) {
  const qs = q.p.qs,
    at = keyOf(a.key, qs),
    es = qs.map((_, j) => at(j)),
    cover = es.filter((x) => x.a).length / qs.length,
    G = qs.map((x) => grams(x.q.join("") + x.o.join(""))),
    E = es.map((x) => grams(x.e)),
    l = E.flatMap((e, j) => (e.size > 8 ? [j] : [])),
    avg = (d) => l.reduce((s, j) => s + share(E[j], G[(j + d) % G.length]), 0) / l.length,
    text = l.length >= Math.max(3, qs.length * 0.3) ? avg(0) - (avg(3) + avg(7)) / 2 : null,
    x = setNo(q.name) || setNo(q.p.title),
    y = setNo(a.name) || setNo(a.lines.slice(0, 3).find((t) => /卷|套/.test(t)) || ""),
    nm = (bare(q.name) === bare(a.name) ? 1 : 0) + (x && y ? (x === y ? 1 : -1) : 0);
  return { cover, text, nm, score: cover < 0.5 ? -1 : text != null ? text * 10 + nm * 0.2 : nm };
}
export const join = (q, a) => {
  const p = parsePaper(q.lines, a.key);
  return { ...p, title: p.title || bare(q.name), from: [q.name, a.name] };
};
/** 返回 { sets: 能用的卷子, left: 还没配上的, notes: 要告诉人的话 } */
export function pairUp(files) {
  const sets = files.filter((f) => f.kind === "full").map((f) => ({ ...f.p, title: f.p.title || bare(f.name), from: [f.name] })),
    notes = files.filter((f) => !f.kind).map((f) => `“${f.name}”没有认出题目或答案`);
  let qs = files.filter((f) => f.kind === "q"),
    as = files.filter((f) => f.kind === "a");
  // 解析版里已经带着题目，单独的题目文件就用不上了
  qs = qs.filter((f) => {
    const s = sets.find((s) => s.qs.length && f.p.qs.filter((q, i) => q.q.join("") === s.qs[i]?.q.join("")).length >= f.p.qs.length * 0.8);
    if (s) notes.push(`“${f.name}”和“${s.from[0]}”是同一套，用了带答案的那份`);
    return !s;
  });
  for (;;) {
    const all = qs.flatMap((q) => as.map((a) => ({ q, a, ...fit(q, a) }))).sort((x, y) => y.score - x.score),
      b = all[0];
    if (!b || b.score < 0) break;
    const next = all.find((x) => x !== b && (x.q === b.q || x.a === b.a)),
      sure = b.text != null ? b.text > 0.05 : !next ? b.nm >= 0 : b.nm > 0 && b.score - next.score >= 1;
    if (!sure) {
      if (b.text != null) notes.push(`“${b.q.name}”和“${b.a.name}”题号对得上，但内容不像同一套`);
      break;
    }
    sets.push(join(b.q, b.a));
    qs = qs.filter((x) => x !== b.q);
    as = as.filter((x) => x !== b.a);
  }
  return { sets, left: [...qs, ...as], notes };
}
