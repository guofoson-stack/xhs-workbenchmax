import { bare, calm, type Block, type Fact } from "./blocks";
import { esc } from "./chrome";

/** 文字怎么摆：四种知识点排版，加上时政速记和时政题。只拼网页，不改字，也不换顺序 */

const NUM = "一二三四五六七八九十";
const TH = "\u2009";
/** 小图放大几倍（原文件里 1 磅算几个像素）。原文件正文一般 10 磅上下，图里的字和它差不多大：放大 2 倍是 20 像素，是正文的七成多，再小就看不清了。
    夹在句子里的公式也是 2 倍 */
const FIG = 2;
/** 一张图在纸上最高多少（纸高 1656） */
const IMG_MAX_H = 860;
/** 中文和数字字母之间留一点空 */
const sp = (s: string) => s.replace(/([\u4e00-\u9fff]) *(?=[A-Za-z0-9])/g, "$1" + TH).replace(/([A-Za-z0-9%]) *(?=[\u4e00-\u9fff])/g, "$1" + TH);
/** 长算式中间没有能换行的地方，会整串掉到下一行，把上一行的字拉得很开。在运算符后面放一个看不见的断点 */
const loose = (s: string) => s.replace(/[\x21-\x7e×÷±≈≤≥≠²³√π]{12,}/g, (r) => r.replace(/[=+×÷≈≤≥](?=[^\s=])|(?<=[\w)%])-(?=[\w(])/g, "$&\u200b"));
const plainText = (s: string) => esc(sp(bare(s)));
const TOKEN = /(\[\/\]|\[(?:[kgaw][du]?|[du])\]|\[i\d+\]|\n)/;

/** 夹在句子里的公式放大几倍。文字稿的字更大，跟着放大 */
let INLINE = 2;
/** 带记号的文字变成网页。小图按正文的大小放 */
const txt = (s: string, b?: Pick<Block, "im">) => {
  let open = false;
  return (
    sp(s)
      .replace(/（）/g, "（　）")
      .replace(/\(\)/g, "(　)")
      .split(TOKEN)
      .map((t) => {
        if (t === "\n") return "<br>";
        const shut = open ? "</b>" : "";
        if (t === "[/]") return (open = false), shut;
        const m = /^\[([kgaw]?)([du]?)\]$/.exec(t);
        if (m && (m[1] || m[2])) return (open = true), `${shut}<b class="${m[1]}${m[2] ? ` s${m[2]}` : ""}" data-m="${m[1]}${m[2]}">`;
        const i = /^\[i(\d+)\]$/.exec(t);
        if (i) {
          const p = b?.im?.[+i[1]];
          return p?.src ? `<img class="fi" data-i="${i[1]}" src="${esc(p.src)}" style="width:${Math.round(p.w * INLINE)}px;aspect-ratio:${p.w}/${p.h}">` : "";
        }
        return esc(loose(t));
      })
      .join("") + (open ? "</b>" : "")
  );
};
const at = (k: string | number) => ` data-k="${k}"`;

/* ---------- 表格 ---------- */
const wide = (w: number[], k = 13) => (w[0] >= k ? w : [k, ...w.slice(1).map((x) => (x * (100 - k)) / (100 - w[0]))]);
/** 字多的列不能太窄 */
const fair = (b: Block) => {
  const w = (b.w ?? []).map((x, i) => (Math.max(...b.g!.map((r) => bare(r[i] || "").length)) > 8 ? Math.max(x, 18) : x));
  const sum = w.reduce((p, c) => p + c, 0);
  return w.map((x) => (x * 100) / sum);
};
const grid = (b: Block, W: number) => {
  const row = (r: (string | null)[], i: number) =>
    r
      .map((x, j) => {
        if (x === null) return "";
        let n = 1;
        while (r[j + n] === null) n++;
        const tag = i ? "td" : "th";
        return `<${tag}${n > 1 ? ` colspan="${n}"` : ""}${j ? "" : ' class="f"'}${at(`${b.n}.${i}.${j}`)}>${txt(x, b)}</${tag}>`;
      })
      .join("");
  return `<table class="t${b.g![0].length}"><colgroup>${wide(fair(b), W)
    .map((x) => `<col style="width:${x}%">`)
    .join("")}</colgroup>${b.g!.map((r, i) => `<tr>${row(r, i)}</tr>`).join("")}</table>`;
};

/* ---------- 一块 ---------- */
const MK = /^((?:\[[kgaw]\])?)(\d+[.、]|[（(]\d+[)）]|[①-⑳]|◆|※)/;
export const isAnswer = (b: Block) => b.t === "p" && /^(\[\w\])?※?(【(解析|答案)】|正确答案)/.test(b.s);
const para = (b: Block, hang?: number) => {
  const s = b.cap || isAnswer(b) ? b.s : calm(b.s);
  const x = hang && s.match(MK);
  const c = b.cap ? "cap" : isAnswer(b) ? "an" : "";
  if (!x) return `<p class="${c}"${at(b.n)}>${txt(s, b)}</p>`;
  return `<p class="hg ${c}"${at(b.n)}><i>${x[1] ? `<b class="${x[1][1]}" data-m="${x[1][1]}">${esc(x[2])}</b>` : esc(x[2])}</i><span>${txt(x[1] + s.slice(x[0].length), b)}</span></p>`;
};
const cols = (o: string[]) => {
  const w = Math.max(...o.map((x) => x.length));
  return o.join("").length + o.length * 2 <= 26 ? (w > 5 ? "au" : "") : w <= 12 ? "two" : "one";
};
interface Fit {
  /** 图最宽多少、放大几倍、大图多宽 */
  iw?: number;
  k?: number;
  full?: number;
  /** 序号悬挂；表格第一列至少占百分之几 */
  hang?: number;
  w?: number;
}
export const one = (b: Block, o: Fit): string => {
  if (b.t === "h1" || b.t === "h2" || b.t === "h3") return `<div class="${b.t}"><span${at(b.n)}>${txt(b.s, b)}</span></div>`;
  if (b.t === "ex") return `<div class="ex2"><span${at(b.n)}>${txt(b.s, b)}</span></div>`;
  if (b.t === "tb") return grid(b, o.w || 13);
  if (b.t === "tip") return `<div class="tp"><i>${esc(b.lab || "提示")}</i><span${at(b.n)}>${txt(b.s, b)}</span></div>`;
  if (b.t === "img") {
    const p = b.im?.[0];
    if (!p?.src) return "";
    // 特别高的图限高，不然一张图就把整页顶出去
    const w = Math.min(p.w > 420 ? (o.full ?? 1000) : Math.min(o.iw ?? 640, p.w * (o.k ?? FIG)), (Math.min(IMG_MAX_H, b.mh ?? IMG_MAX_H) * p.w) / p.h);
    return `<div class="im"><img src="${esc(p.src)}" style="width:${Math.round(w)}px;aspect-ratio:${p.w}/${p.h}"></div>`;
  }
  if (b.t === "op") return `<div class="ops ${cols(b.o!.map((x) => bare(x.s)))}">${b.o!.map((x) => `<span${at(x.n)}>${txt(x.s)}</span>`).join("")}</div>`;
  return para(b, o.hang);
};
const size = (b: Block) => (b.t === "img" ? 160 : bare(b.s || (b.o ? b.o.map((x) => x.s) : (b.g ?? []).flat()).join("")).length);
const big = (b: Block) => b.t === "img" && (b.im?.[0]?.w ?? 0) > 420;

/* ---------- 四种排版 ---------- */
/** 宽松的一行：同字号、同行距、顶格，不悬挂不缩进。排好以后上下挨着的会并成一个文本框（public/flow/data.js 的 oneBox） */
const ln = (c: string, k: string | number, h: string) => `<p class="l${c ? " " + c : ""}"${at(k)}>${h}</p>`;
const loose1 = (b: Block): string => {
  if (b.t === "h1" || b.t === "h2" || b.t === "h3" || b.t === "ex") return ln(b.t === "h1" ? "t1" : b.t === "h2" ? "t2" : "t3", b.n, txt(b.s, b));
  if (b.t === "tip") return ln("", b.n, `<b class="g" data-m="g">${esc(b.lab || "提示")}：</b>${txt(b.s, b)}`);
  if (b.t === "tb" || b.t === "img") return one(b, { iw: 640, k: FIG });
  if (b.t === "op") {
    // 选项：短的四个一行，中等的两个一行，长的一个一行，中间用空格隔开
    const c = cols(b.o!.map((x) => bare(x.s)));
    const per = c === "one" ? 1 : c === "two" ? 2 : 4;
    let o = "";
    for (let i = 0; i < b.o!.length; i += per) o += ln("", b.o![i].n, b.o!.slice(i, i + per).map((x) => txt(x.s)).join("\u3000\u3000"));
    return o;
  }
  return b.cap ? para(b) : ln(isAnswer(b) ? "an" : "", b.n, txt(isAnswer(b) ? b.s : calm(b.s), b));
};
export const FORM: Record<"A" | "B" | "C" | "D" | "E", (l: Block[]) => string> = {
  /** 宽松：一栏，字大行距宽，整页的字是一个文本框。表格和图还是单独一块 */
  E: (l) => l.map(loose1).join(""),
  /** 讲义：最像原文件 */
  A: (l) => l.map((b) => one(b, { iw: 640, k: FIG })).join(""),
  /** 紧凑：小标题和正文接在一行，连着的短点也接着排，不各占一行 */
  B: (l) => {
    let o = "";
    let head: Block | null = null;
    let run: Block[] = [];
    const out = () => {
      if (head || run.length) o += `<p class="rn">${head ? `<b class="rh"${at(head.n)}>${txt(head.s, head)}</b>` : ""}${run.map((x) => `<span${at(x.n)}>${txt(calm(x.s), x)}</span>`).join("")}</p>`;
      head = null;
      run = [];
    };
    for (const b of l) {
      if (b.t === "h3" || b.t === "ex") {
        out();
        head = b;
      } else if (b.t === "p" && !isAnswer(b) && !b.cap) {
        const short = bare(b.s).length <= 46 && MK.test(b.s) && !b.s.includes("\n");
        if (!(head && !run.length) && !(short && run.length && bare(run.map((x) => x.s).join("")).length < 130)) out();
        run.push(b);
      } else {
        out();
        o += one(b, { iw: 560, k: FIG });
      }
    }
    out();
    return o;
  },
  /** 双栏：标题、表格和大图通栏，其余分两栏排平。栏里的东西都不从中间断开：一段跨两栏，画布那一版会把它画到一起去 */
  C: (l) => {
    let o = "";
    let buf: Block[] = [];
    const out = () => {
      if (buf.length) o += `<div class="${buf.reduce((s, b) => s + size(b), 0) > 130 && buf.length > 2 ? "c2" : "c1"}">${buf.map((b) => one(b, { iw: 540, k: FIG, hang: 1, w: 24 })).join("")}</div>`;
      buf = [];
    };
    for (const [i, b] of l.entries())
      // 通栏大图的图注跟着图，也通栏
      if (b.t === "h1" || b.t === "tb" || big(b) || (b.cap && l[i - 1] && big(l[i - 1]) && !buf.length)) {
        const h = b.t === "tb" && /^h/.test(buf[buf.length - 1]?.t ?? "") ? buf.pop() : null;
        out();
        o += (h ? one(h, {}) : "") + one(b, {});
      } else buf.push(b);
    out();
    return o;
  },
  /** 左边小标题，右边正文 */
  D: (l) => {
    let o = "";
    let head: Block | null = null;
    let buf: Block[] = [];
    const out = () => {
      if (head || buf.length) o += `<div class="rw"><div class="lh">${head ? `<span${at(head.n)}>${txt(head.s, head)}</span>` : ""}</div><div>${buf.map((b) => one(b, { iw: 560, k: FIG, hang: 1, w: 18, full: 880 })).join("")}</div></div>`;
      head = null;
      buf = [];
    };
    l.forEach((b, i) => {
      const nx = l[i + 1]?.t ?? "";
      if (b.t === "h1" || (b.t === "h2" && nx === "h3")) {
        out();
        if (/^h/.test(nx)) o += one(b, {});
        else head = b;
      } else if (/^h|ex/.test(b.t)) {
        out();
        head = b;
      } else buf.push(b);
    });
    out();
    return o;
  },
};
/** 文字稿：一栏，序号悬挂，选项按长短排成四列、两列、一列。fs 是字号，W 是正文多宽 */
export const manuscript = (l: Block[], fs: number, W: number): string => {
  const em = (s: string) => [...bare(s)].reduce((n, c) => n + (c.charCodeAt(0) < 256 ? 0.56 : 1), 0);
  const cap = W / fs - 1.7;
  const ops = (b: Block) => {
    const w = Math.max(...b.o!.map((x) => em(x.s))) + 0.6;
    const n = w * 4 <= cap ? 4 : w * 2 <= cap ? 2 : 1;
    return `<div class="ops n${n}">${b.o!.map((x) => `<span${at(x.n)}>${txt(x.s)}</span>`).join("")}</div>`;
  };
  // 英文为主的一段不两端对齐，不然词和词之间拉得很开
  const left = (b: Block, h: string) => {
    const t = bare(b.s ?? "");
    return b.t !== "tb" && (t.match(/[A-Za-z]/g)?.length ?? 0) > t.length * 0.5 ? h.replace(/^<(p|div)( class="([^"]*)")?/, (_, e, _c, c) => `<${e} class="${c ? c + " " : ""}lt"`) : h;
  };
  INLINE = fs * 0.08;
  try {
    return l.map((b) => (b.t === "op" ? ops(b) : left(b, one(b, { iw: 860, k: fs * 0.08, full: Math.min(1060, W), hang: 1, w: 15 })))).join("");
  } finally {
    INLINE = 2;
  }
};
/**
 * 讲义批注：提示和解析用手写字写在页边，跟在它说的那几段旁边。
 * 一张图只用一种放法：有一条太长、或者旁边的正文不够高放不下，这张图的解析就全都接在题目下面，用印刷体（长段手写字又细又小，难读）。
 */
export const margin = (l: Block[], f: "A" | "B" | "C" | "D") => {
  const lay = (aside: boolean) => {
    let o = "";
    let buf: Block[] = [];
    const flat = () => {
      if (buf.length) o += FORM[f](buf);
      buf = [];
    };
    for (const b of l) {
      const n = size(b);
      if (!aside || (b.t !== "tip" && !isAnswer(b))) {
        if (/^h[12]$/.test(b.t)) flat();
        buf.push(b);
        continue;
      }
      let c = 0;
      let i = buf.length;
      while (i && c < n * 2.2 + 30 && !/^h[12]$/.test(buf[i - 1].t)) {
        i--;
        c += buf[i].t === "img" ? 90 : buf[i].t === "tb" ? 200 : size(buf[i]);
      }
      if (n > 120 || c < n * 1.3) return null;
      const side = buf.splice(i);
      flat();
      o += `<div class="sc"><div>${FORM[f](side)}</div><aside>${one(b, {})}</aside></div>`;
    }
    flat();
    return o;
  };
  return lay(true) ?? lay(false)!;
};

/* ---------- 时政 ---------- */
export type News = { t: "h1"; s: string } | ({ t: "S" | "Q" } & Fact);
/** 一条里标红不超过四成五，太长的不标 */
const red = (s: string) => {
  const n = bare(s).length;
  let c = 0;
  return sp(s)
    .split(/(\[k\][^[]*\[\/\])/)
    .map((x) => {
      const t = /^\[k\]([^[]*)\[\/\]$/.exec(x)?.[1];
      if (t === undefined) return esc(bare(x));
      if (t.length > 18 || (c && c + t.length > n * 0.45)) return esc(t);
      c += t.length;
      return `<b class="k" data-m="k">${esc(t)}</b>`;
    })
    .join("");
};
export const news = (l: News[]) => {
  let n = 0;
  let h = 0;
  return l
    .map((b) => {
      if (b.t === "h1") return `<div class="h1"><span>${/月$/.test(b.s) ? "" : NUM[h++] + "、"}${sp(esc(b.s))}</span></div>`;
      const day = b.d ? `<b class="dy">${sp(b.d)}</b>` : "";
      n++;
      if (b.t === "S") return `<div class="e"><i>${n}</i><span>${day}<span${at(b.n + ".f")}>${red(b.f)}</span>${b.x ? `<em${at(b.n + ".x")}>${plainText(b.x)}</em>` : ""}</span></div>`;
      // 只有一个空的把答案填进去；几个空的、没有空的，看标红的选项
      const one = (b.s.match(/（　）/g) ?? []).length === 1;
      const stem = one ? plainText(b.s).replace("（　）", `（<b class="an">${b.a}</b>）`) : plainText(b.s);
      const opts = b.o.map((o, j) => `<span class="${b.a.includes("ABCDE"[j]) ? "ok" : ""}"><i>${"ABCDE"[j]}</i><span${at(`${b.n}.o${j}`)}>${plainText(o)}</span></span>`).join("");
      return `<div class="q${b.x ? "" : " no"}"><div class="ql"><div class="st"><i>${n}</i><span>${day}<span${at(b.n + ".s")}>${stem}</span></span></div><div class="op ${cols(b.o)}${b.o.join("").length <= 30 ? " r4" : ""}">${opts}</div></div><div class="ans"><span${at(b.n + ".x")}>${plainText(b.x)}</span></div></div>`;
    })
    .join("");
};
