/* ---------- 整份卷子：题目、答案、解析、模块 ----------
   行里的字距：大空格（两个词之间）留成两个半角空格，小空格只在英文数字之间留 */
export async function readPaper(data) {
  const p = await import("/api/pdfjs/legacy/build/pdf.min.mjs");
  p.GlobalWorkerOptions.workerSrc = "/api/pdfjs/legacy/build/pdf.worker.min.mjs";
  const doc = await p.getDocument({ data, cMapUrl: "/api/pdfjs/cmaps/", cMapPacked: true, standardFontDataUrl: "/api/pdfjs/standard_fonts/", wasmUrl: "/api/pdfjs/wasm/" }).promise,
    pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const it = (await (await doc.getPage(n)).getTextContent()).items.filter((x) => x.str),
      L = [];
    for (const x of it) {
      const y = x.transform[5],
        fs = Math.abs(x.transform[3]) || x.height || 12;
      let l = L.find((l) => Math.abs(l.y - y) < fs * 0.35);
      if (!l) L.push((l = { y, p: [] }));
      l.p.push({ x: x.transform[4], w: x.width, t: x.str, fs });
    }
    L.sort((a, b) => b.y - a.y);
    pages.push(
      L.map((l) => {
        l.p.sort((a, b) => a.x - b.x);
        let t = "",
          e = null;
        for (const s of l.p) {
          if (!s.t.trim()) {
            if (s.w > s.fs * 0.7) t += "  ";
            else t += " ";
            e = s.x + s.w;
            continue;
          }
          if (e != null) {
            const g = (s.x - e) / s.fs;
            if (g > 0.7) t += "  ";
            else if (g > 0.2) t += " ";
          }
          t += s.t;
          e = s.x + s.w;
        }
        return t.trim();
      }).filter(Boolean),
    );
  }
  const key = (t) => t.replace(/\d+/g, "#"),
    edge = (p, i) => i < 2 || i >= p.length - 2,
    cnt = {};
  pages.forEach((p) => new Set(p.filter((t, i) => edge(p, i)).map(key)).forEach((k) => (cnt[k] = (cnt[k] || 0) + 1)));
  return pages.flatMap((p) =>
    p.filter((t, i) => !(edge(p, i) && ((pages.length > 2 && cnt[key(t)] >= pages.length * 0.7) || /^[-—\s第]*\d+[-—\s页]*(\/?\s*(共\s*)?\d+\s*页?)?$/.test(t)))),
  );
}
const CJ = "[^\\x00-\\x7f]",
  tidy = (s) =>
    s
      .replace(/\u3000/g, "  ")
      .replace(/ {3,}/g, "  ")
      .replace(new RegExp(`(?<=${CJ}) (?=${CJ})`, "g"), "")
      .replace(new RegExp(`(?<=${CJ}) {1,2}(?=[\\x21-\\x7e])|(?<=[\\x21-\\x7e]) {1,2}(?=${CJ})`, "g"), "")
      .replace(/（\s*）|\(\s*\)/g, "（　　）")
      .trim();
export const NEG = /错误|不正确|不符|不属于|不能|不恰当|不准确|不合适|不包括|不是|有误|违反|违法/;
export function parsePaper(lines) {
  const SEC = /^[一二三四五六七八九十]+\s*、\s*([^，。？！：]{2,14}?)\s*([（(].*[）)])?$/,
    OPT = /^[A-E]\s*[.．、]/,
    ANS = /^(?:【(?:参考|正确)?答案】|(?:参考|正确)?答案\s*[:：])\s*([A-E]{1,5}|正确|错误|√|×)/;
  let qs = [],
    q = null,
    last = null,
    sec = "",
    mat = [],
    title = "",
    exam = "",
    i = 0,
    stop = false;
  const isAns = (t) => /^[\s一二三四五六七八九十、第部分附件：:]*(参考)?答案(\s*(与|及|和)?\s*(详细)?(解析|详解))?\s*$|答案速查|答案与解析$|答案及解析$/.test(t);
  for (; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t) continue;
    if (qs.filter((x) => x.o.length).length > 2 && isAns(t)) break;
    if (/^第[二三四]部分.*(申论|主观|写作|案例)|^(申论|主观题|案例分析题|作文)\s*$/.test(t)) {
      stop = true;
      q = null;
      continue;
    }
    if (!title && /(卷|试题|真题|模拟)/.test(t) && t.length < 40 && !/^\d{1,3}\s*[.．、]/.test(t)) {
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
      mat.push([+r[1], +r[2]]);
      q = null;
      continue;
    }
    const s = t.match(SEC);
    if (s && !OPT.test(t)) {
      if (stop && /申论|资料|要求|材料/.test(s[1])) continue;
      sec = s[1].trim();
      q = null;
      continue;
    }
    if (stop) continue;
    if (last === "o" && /^（[一二三四五六七八九十]+）\s*[^，。？]{2,12}\s*([（(].*[）)])?$/.test(t)) {
      q = null;
      continue;
    }
    const m = t.match(/^(\d{1,3})\s*[.．、]\s*(.*)$/);
    if (m) {
      const n = +m[1],
        prev = qs.at(-1);
      if (n === 1 && !(prev && qs.some((x) => x.o.length))) qs = [];
      if (!qs.length ? n === 1 : n === prev.no + 1 || (n === 1 && prev.o.length && prev.sec !== sec)) {
        q = { no: n, sec, q: [m[2]], o: [], a: "", e: "" };
        qs.push(q);
        last = "q";
        continue;
      }
    }
    if (!q) continue;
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
    if (last === "q" && /^([①-⑨]|[a-e][.．、])/.test(t)) {
      q.q.push(t);
      continue;
    }
    const A = q[last];
    A[A.length - 1] += (/[\x21-\x7e]$/.test(A.at(-1)) && /^[A-Za-z]/.test(t) ? " " : "") + t;
  }
  // 卷末的答案和解析：先收答案表，再收逐题解析；题号重新从 1 开始时按顺序对应
  const tab = [],
    ex = [];
  let c = null;
  for (; i < lines.length; i++) {
    const t = lines[i].trim();
    const g = t.match(/^(\d+)\s*[~～—–\-至]+\s*(\d+)\s*[:：.、]?\s*((?:[A-E]{1,5}[\s,，、]*)+)$/);
    if (g && !c) {
      const k = g[3].replace(/[\s,，、]+/g, " ").trim(),
        l = / /.test(k) ? k.split(" ") : [...k];
      if (l.length === +g[2] - +g[1] + 1) {
        l.forEach((a, j) => tab.push([+g[1] + j, a]));
        continue;
      }
    }
    const m = t.match(
      /^(\d{1,3})\s*[.．、:：]?\s*(?:【(?:参考|正确)?答案】|(?:参考|正确)?答案\s*[:：]?)?\s*([A-E]{1,5}|正确|错误|√|×)(?![A-Za-z、])\s*[。．.、,，]?\s*(?:【解析】|解析\s*[:：])?\s*(.*)$/,
    );
    if (m && (+m[1] === (c ? c.no + 1 : 1) || (+m[1] === 1 && c))) {
      c = { no: +m[1], a: m[2], e: m[3] };
      ex.push(c);
      continue;
    }
    if (/^[一二三四五六七八九十]+\s*、/.test(t) && t.length < 30) {
      if (/申论|作文|写作/.test(t)) break;
      continue;
    }
    if (c && !/^(常识判断|言语理解与表达|数量关系|判断推理|资料分析)$/.test(t)) c.e += (/^([A-E]([、，和][A-E])*\s*项|[①-⑨])/.test(t) ? "\n" : "") + t;
  }
  const seqOk = ex.length === qs.length;
  qs.forEach((x, j) => {
    const e = seqOk ? ex[j] : ex.find((y) => y.no === x.no),
      k = tab.length === qs.length ? tab[j] : tab.find((y) => y[0] === x.no);
    if (!x.a) x.a = e?.a || k?.[1] || "";
    if (!x.e) x.e = e?.e || "";
    if (e && k && e.a !== k[1]) x.bad = "答案表和解析写的答案不一样";
  });
  const out = qs.map((x, j) => {
    const q = x.q.flatMap((t) => t.split(/(?=将以上\s*\d+\s*[个句])/)).map(tidy),
      o = x.o.map(tidy),
      s = q.join("");
    let no = "";
    if (mat.some(([a, b]) => x.no >= a && x.no <= b)) no = "要带材料";
    else if (/图形|问号处|下图|如图|左图|右图|所给.{0,8}图|立体图|折成|展开图/.test(s)) no = "有图片";
    else if (o.length < 4 || o.some((t) => !t)) no = "选项没读全";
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
    };
  });
  return { title: title.replace(/\s+/g, ""), exam, qs: out };
}
