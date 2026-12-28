"use client";
import { api } from "@/lib/api";
import { PIC } from "./again";
import { capLike, type Piece, type Quiz } from "./blocks";

/** 读 Word（.docx）：字、标题、表格、红字和加粗，正文里的图片。公式、表格里的图、老格式的图（EMF、WMF）不收 */

export interface Word {
  /** 一行一行的字，用来认类型、拆题目 */
  lines: string[];
  pieces: Piece[];
  kind: "note" | "quiz";
  /** 没收进来的图片和公式有几个 */
  skip: number;
  /** 收进来的图片：是第几段的，转好的图 */
  pics: { n: number; file: Blob }[];
}
const A = "http://schemas.openxmlformats.org/drawingml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const WP = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";
/** 图片最长的一边存多少像素 */
const PIC_PX = 1800;
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const BOX = { x0: 0, y0: 0, x1: 0, y1: 0 };
const kids = (e: Element, n: string) => [...e.children].filter((c) => c.localName === n);
const val = (e?: Element | null) => e?.getAttributeNS(W, "val") ?? e?.getAttribute("w:val") ?? "";

/** 自动编号：按文档里写的格式把号码补回来 */
function numbering(xml: Document | null) {
  const kind = new Map<string, { fmt: string; text: string; from: number }>();
  const abs = new Map<string, Element>();
  for (const a of xml?.getElementsByTagNameNS(W, "abstractNum") ?? []) abs.set(a.getAttributeNS(W, "abstractNumId") ?? "", a);
  for (const n of xml?.getElementsByTagNameNS(W, "num") ?? []) {
    const a = abs.get(val(kids(n, "abstractNumId")[0]));
    for (const l of a ? kids(a, "lvl") : []) kind.set(`${n.getAttributeNS(W, "numId")}.${l.getAttributeNS(W, "ilvl")}`, { fmt: val(kids(l, "numFmt")[0]), text: val(kids(l, "lvlText")[0]), from: Number(val(kids(l, "start")[0]) || 1) });
  }
  const at = new Map<string, number>();
  const cn = (n: number) => (n <= 10 ? "一二三四五六七八九十"[n - 1] : n < 20 ? "十" + "一二三四五六七八九"[n - 11] : `${"二三四五六七八九"[Math.floor(n / 10) - 2] ?? ""}十${n % 10 ? "一二三四五六七八九"[(n % 10) - 1] : ""}`);
  const say = (fmt: string, n: number) => (/chinese|ideograph/i.test(fmt) ? cn(n) : fmt === "upperLetter" ? String.fromCharCode(64 + n) : fmt === "lowerLetter" ? String.fromCharCode(96 + n) : fmt === "decimalEnclosedCircle" ? String.fromCharCode(0x245f + n) : String(n));
  return (id: string, lvl: number) => {
    const k = kind.get(`${id}.${lvl}`);
    if (!k || id === "0" || k.fmt === "bullet" || k.fmt === "none") return "";
    at.set(`${id}.${lvl}`, (at.get(`${id}.${lvl}`) ?? k.from - 1) + 1);
    for (let i = lvl + 1; i < 9; i++) at.delete(`${id}.${i}`);
    return k.text.replace(/%(\d)/g, (_, d) => say(kind.get(`${id}.${d - 1}`)?.fmt ?? "", at.get(`${id}.${d - 1}`) ?? kind.get(`${id}.${d - 1}`)?.from ?? 1));
  };
}
const RED = (c: string) => {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16));
  return r > 150 && g < 110 && b < 110 ? "k" : Math.max(r, g, b) - Math.min(r, g, b) > 60 ? "g" : "";
};
interface Para {
  /** 带记号的字：红字、荧光、上下标 */
  s: string;
  text: string;
  size: number;
  bold: boolean;
  head: number;
  /** 这一行是一张图：在压缩包里的位置，排出来多大（磅） */
  pic?: { path: string; w: number; h: number };
}

export async function readWord(file: File): Promise<Word> {
  const { default: Zip } = await import("jszip");
  const zip = await Zip.loadAsync(await file.arrayBuffer()).catch(() => {
    throw new Error("这个 Word 打不开，可能文件坏了，或者设了密码");
  });
  const get = async (p: string) => {
    const t = await zip.file(p)?.async("string");
    return t ? new DOMParser().parseFromString(t, "application/xml") : null;
  };
  const [doc, styles, num, rels] = [await get("word/document.xml"), await get("word/styles.xml"), await get("word/numbering.xml"), await get("word/_rels/document.xml.rels")];
  /* 图片：编号对到压缩包里的哪个文件 */
  const media = new Map<string, string>();
  for (const r of rels?.getElementsByTagName("Relationship") ?? []) {
    const to = r.getAttribute("Target") ?? "";
    if (/\/image$/.test(r.getAttribute("Type") ?? "") && r.getAttribute("TargetMode") !== "External") media.set(r.getAttribute("Id") ?? "", to.startsWith("/") ? to.slice(1) : `word/${to}`);
  }
  const picOf = (d: Element) => {
    const path = media.get(d.getElementsByTagNameNS(A, "blip")[0]?.getAttributeNS(R, "embed") ?? "");
    const ext = d.getElementsByTagNameNS(WP, "extent")[0];
    const [w, h] = [Number(ext?.getAttribute("cx")) / 12700, Number(ext?.getAttribute("cy")) / 12700];
    // 太小的是图标、行内的小符号
    return path && /\.(png|jpe?g|gif|bmp|webp)$/i.test(path) && w >= 40 && h >= 16 ? { path, w, h } : null;
  };
  const body = doc?.getElementsByTagNameNS(W, "body")[0];
  if (!body) throw new Error("这不是能读的 Word 文件，另存为 .docx 再传");
  const next = numbering(num);
  /* 样式：标题几级、多大的字、粗不粗 */
  const sty = new Map<string, { head: number; size: number; bold: boolean; num: string; lvl: number }>();
  const raw = new Map([...(styles?.getElementsByTagNameNS(W, "style") ?? [])].map((s) => [s.getAttributeNS(W, "styleId") ?? "", s]));
  const base = Number(val(styles?.getElementsByTagNameNS(W, "docDefaults")[0]?.getElementsByTagNameNS(W, "sz")[0]) || 21);
  const styleOf = (id: string, deep = 0): { head: number; size: number; bold: boolean; num: string; lvl: number } => {
    const old = sty.get(id);
    if (old) return old;
    const e = raw.get(id);
    const up = e && deep < 8 && kids(e, "basedOn")[0] ? styleOf(val(kids(e, "basedOn")[0]), deep + 1) : { head: 0, size: base, bold: false, num: "", lvl: 0 };
    const [pp, rp] = [e && kids(e, "pPr")[0], e && kids(e, "rPr")[0]];
    const name = e ? val(kids(e, "name")[0]) : "";
    const lv = pp && kids(pp, "outlineLvl")[0];
    const np = pp && kids(pp, "numPr")[0];
    const h = /^(?:heading|标题)\s*(\d)/i.exec(name)?.[1];
    const b = rp && kids(rp, "b")[0];
    const o = {
      head: h ? +h : /^title$/i.test(name) ? 1 : lv && +val(lv) < 9 ? +val(lv) + 1 : up.head,
      size: Number(val(rp && kids(rp, "sz")[0]) || up.size),
      bold: b ? !/^(0|false)$/.test(val(b)) : up.bold,
      num: np ? val(kids(np, "numId")[0]) || up.num : up.num,
      lvl: np && kids(np, "ilvl")[0] ? +val(kids(np, "ilvl")[0]) : up.lvl,
    };
    sty.set(id, o);
    return o;
  };
  let skip = 0;
  const para = (p: Element): Para[] => {
    const pr = kids(p, "pPr")[0];
    const s0 = styleOf(val(pr && kids(pr, "pStyle")[0]));
    const np = pr && kids(pr, "numPr")[0];
    const own = pr && kids(pr, "outlineLvl")[0];
    const no = next(np ? val(kids(np, "numId")[0]) : s0.num, np && kids(np, "ilvl")[0] ? +val(kids(np, "ilvl")[0]) : s0.lvl);
    const rows: Para[] = [];
    let now: { t: string; m: string }[] = [];
    let [big, fat, len] = [0, 0, 0];
    const end = () => {
      const text = now.map((r) => r.t).join("");
      if (text.trim()) {
        let s = "";
        for (let i = 0; i < now.length; i++) {
          let t = now[i].t;
          while (now[i + 1]?.m === now[i].m) t += now[++i].t;
          s += now[i].m && t.trim() ? `[${now[i].m}]${t}[/${/^[kgaw]$/.test(now[i].m) ? "" : now[i].m}]` : t;
        }
        rows.push({ s: s.trim(), text: text.trim(), size: len ? big / len : s0.size, bold: len > 0 && fat > len * 0.7, head: own && +val(own) < 9 ? +val(own) + 1 : s0.head });
      }
      now = [];
      [big, fat, len] = [0, 0, 0];
    };
    if (no) now.push({ t: /[.、）)．]$/.test(no) ? no : no + " ", m: "" });
    const run = (r: Element) => {
      const rp = kids(r, "rPr")[0];
      if (rp && kids(rp, "vanish")[0]) return;
      const size = Number(val(rp && kids(rp, "sz")[0]) || s0.size);
      const b = rp && kids(rp, "b")[0];
      const bold = b ? !/^(0|false)$/.test(val(b)) : s0.bold;
      const col = val(rp && kids(rp, "color")[0]);
      const va = val(rp && kids(rp, "vertAlign")[0]);
      const hl = val(rp && kids(rp, "highlight")[0]);
      const m = va === "subscript" ? "d" : va === "superscript" ? "u" : /^[\da-f]{6}$/i.test(col) && RED(col) ? RED(col) : hl && hl !== "none" ? "a" : "";
      for (const c of r.children) {
        if (c.localName === "t" || c.localName === "tab") {
          const t = c.localName === "t" ? (c.textContent ?? "").replace(/\[/g, "［").replace(/\]/g, "］") : "  ";
          now.push({ t, m });
          const n = t.trim().length;
          big += size * n;
          len += n;
          if (bold) fat += n;
        } else if (c.localName === "br" || c.localName === "cr") end();
        else if (/^(drawing|pict|object)$/.test(c.localName)) {
          const pic = c.localName === "drawing" ? picOf(c) : null;
          if (!pic) skip++;
          else {
            end();
            rows.push({ s: "", text: "", size: s0.size, bold: false, head: 0, pic });
          }
        }
      }
    };
    const walk = (e: Element) => {
      for (const c of e.children) {
        if (c.localName === "r") run(c);
        else if (/^(oMath|oMathPara)$/.test(c.localName)) {
          skip++;
          now.push({ t: (c.textContent ?? "").trim(), m: "" });
        } else if (/^(hyperlink|ins|smartTag|sdt|sdtContent|fldSimple)$/.test(c.localName)) walk(c);
      }
    };
    walk(p);
    end();
    return rows;
  };
  const flat: (Para | { g: (string | null)[][]; w: number[]; rows: string[] })[] = [];
  const table = (t: Element) => {
    const g: (string | null)[][] = [];
    const rows: string[] = [];
    const width = [...(kids(t, "tblGrid")[0]?.children ?? [])].map((c) => Number(c.getAttributeNS(W, "w")) || 1);
    for (const r of kids(t, "tr")) {
      const line: (string | null)[] = [];
      const say: string[] = [];
      for (const c of kids(r, "tc")) {
        const pr = kids(c, "tcPr")[0];
        const span = Number(val(pr && kids(pr, "gridSpan")[0]) || 1);
        const vm = pr && kids(pr, "vMerge")[0];
        // 格子里的图不收
        const text = [...c.getElementsByTagNameNS(W, "p")].flatMap(para).filter((x) => !x.pic || !++skip).map((x) => x.s);
        // 上下合并的格子：下面那几格把上面的字再写一遍，单独看一行也看得懂
        const s = vm && val(vm) !== "restart" && !text.length ? (g[g.length - 1]?.[line.length] ?? "") : text.join("；");
        line.push(s, ...Array<null>(span - 1).fill(null));
        say.push(s ?? "");
      }
      if (!line.some((x) => x?.trim())) continue;
      g.push(line);
      rows.push(say.join("  "));
    }
    if (!g.length) return;
    // 只有一格的表多半是加了个框，当正文
    if (g.length === 1 && g[0].filter((x) => x !== null).length === 1) return void flat.push({ s: g[0][0] ?? "", text: g[0][0] ?? "", size: base, bold: false, head: 0 });
    const n = Math.max(...g.map((r) => r.length));
    const w = Array.from({ length: n }, (_, i) => width[i] ?? 1);
    const all = w.reduce((a, b) => a + b, 0);
    flat.push({ g: g.map((r) => [...r, ...Array<string>(n - r.length).fill("")]), w: w.map((x) => Math.round((x / all) * 1000) / 10), rows });
  };
  const walk = (e: Element) => {
    for (const c of e.children) {
      if (c.localName === "p") flat.push(...para(c));
      else if (c.localName === "tbl") table(c);
      else if (/^(sdt|sdtContent)$/.test(c.localName)) walk(c);
    }
  };
  walk(body);
  // 图片转成浏览器认的格式；转不了的不收
  const shot = new Map<Para, Blob>();
  for (const x of flat) {
    if ("g" in x || !x.pic) continue;
    const file = await zip.file(x.pic.path)?.async("blob").then(toPng).catch(() => null);
    if (file) shot.set(x, file);
    else skip++;
  }
  const lines = flat.flatMap((x) => ("g" in x ? x.rows : x.pic ? (shot.has(x) ? [PIC] : []) : [x.text])).map((x) => x.replace(/\[\/?\w?\]/g, "").trim()).filter(Boolean);
  if (lines.join("").replaceAll(PIC, "").length < 20) throw new Error("这份 Word 里没有读到文字，里面可能都是图片");

  /* 没用标题样式的，看字号和加粗：比正文大，或者整行加粗又短 */
  const ps = flat.filter((x): x is Para => !("g" in x) && !x.pic);
  const count = new Map<number, number>();
  for (const p of ps) count.set(p.size, (count.get(p.size) ?? 0) + p.text.length);
  const normal = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? base;
  const headish = (p: Para) => p.text.length <= 36 && !/[。；;]$/.test(p.text) && !/^[A-E][.、．]/.test(p.text);
  const sizes = [...new Set(ps.filter((p) => !p.head && headish(p) && p.size > normal * 1.1).map((p) => Math.round(p.size)))].sort((a, b) => b - a);
  const pieces: Piece[] = [];
  const put = (t: Piece["t"], s: string, more: Partial<Piece> = {}) => pieces.push({ t, page: 1, box: BOX, s, ...more });
  const pics: Word["pics"] = [];
  flat.forEach((x) => {
    if ("g" in x) return put("tb", "", { g: x.g, w: x.w });
    if (x.pic) {
      const file = shot.get(x);
      if (!file) return;
      const box = { x0: 0, y0: 0, x1: Math.round(x.pic.w), y1: Math.round(x.pic.h) };
      pics.push({ n: pieces.length, file });
      return put("img", "", { box, im: [{ ...box, page: 1 }] });
    }
    const bare = x.text;
    if (x.head && headish(x)) return put((["h1", "h2", "h3"] as const)[Math.min(2, x.head - 1)], bare);
    const i = headish(x) ? sizes.indexOf(Math.round(x.size)) : -1;
    if (i >= 0) return put((["h1", "h2", "h3"] as const)[Math.min(2, i)], bare);
    if (headish(x) && x.bold && /^([一二三四五六七八九十]+、|（[一二三四五六七八九十]+）|\d+[.、．]|考点|第[一二三四五六七八九十\d]+)/.test(bare)) return put("h3", bare);
    // 紧跟在图后面的“图1 …”或者两三个字，是图注，跟着图走
    const cap = pieces[pieces.length - 1]?.t === "img" && /^(sure|short)$/.test(capLike(bare));
    put("p", x.s, cap ? { cap: true } : {});
  });
  const qs = await quiz(lines);
  // 整份都是题的按一道道存，题里的图放不进去，算在没收的里面
  return qs ? { lines, kind: "quiz", skip: skip + pics.length, pics: [], pieces: qs.map((q) => ({ t: "q" as const, page: 1, box: BOX, s: "", q })) } : { lines, kind: "note", skip, pics, pieces };
}

/** 不管原来是什么格式，都画一遍存成 PNG，太大的缩小 */
async function toPng(b: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(b);
  const k = Math.min(1, PIC_PX / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  [c.width, c.height] = [Math.max(1, Math.round(bmp.width * k)), Math.max(1, Math.round(bmp.height * k))];
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return new Promise<Blob>((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error("转不成图片"))), "image/png"));
}

/** 从头到尾都是题的，按一道一道存，时政题要用 */
async function quiz(lines: string[]): Promise<Quiz[] | null> {
  const at = "/flow/yati/paper.js";
  const { parsePaper } = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ at)) as { parsePaper: (l: string[]) => { qs: { no: number; q: string[]; o: string[]; a: string; e: string }[] } };
  const { qs } = parsePaper(lines);
  const ok = qs.filter((q) => q.o.length >= 2 && q.a);
  if (ok.length < 8 || ok.length < qs.length * 0.6) return null;
  return ok.map((q) => {
    const [e, x = ""] = q.e.split(/【?拓展(?:延伸|知识)?】?[:：]?/);
    return { n: q.no, s: q.q.join(""), o: q.o, a: q.a, e: e.trim(), x: x.trim() };
  });
}

/** 存进内容库 */
export async function uploadWord(w: Word, name: string, more: Record<string, unknown> = {}) {
  const total = w.lines.join("").replaceAll(PIC, "").replace(/\s/g, "").length;
  const r = await api<{ id: string; name: string; existed: boolean }>("/api/sources", { json: { name, format: "Word", kind: w.kind, pages: 1, total, missing: "", blank: [], pieces: w.pieces, ...more } });
  if (r.existed) return r;
  try {
    // 图片几张一批传上去
    for (let i = 0; i < w.pics.length; i += 6) {
      const form = new FormData();
      form.append("no", "1");
      for (const p of w.pics.slice(i, i + 6)) form.append(`shot_${p.n}_0`, p.file, "shot.png");
      await api(`/api/sources/${r.id}/pages`, { form });
    }
    await api(`/api/sources/${r.id}`, { method: "PATCH", json: { status: "ready" } });
  } catch (e) {
    // 没传完的不留下
    await api(`/api/sources/${r.id}`, { method: "DELETE" }).catch(() => {});
    throw e;
  }
  return r;
}
