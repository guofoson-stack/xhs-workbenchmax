"use client";
import type { Sty } from "./meta";
import { IMG_H, IMG_W } from "./meta";

/** 量字和出图的公共部分：样式、字体、看不见的台子、导出图片 */

/** 每种样式用到的字体 */
const HAND = ["WB Yozai", "WB Sans"];
export const FAMS: Record<Sty, string[]> = {
  M1: ["WB Serif", "WB Sans"],
  M2: ["WB Sans"],
  M3: ["WB Sans"],
  M4: ["WB Sans"],
  M5: ["WB Sans"],
  M6: ["WB Kai", "WB Sans"],
  H1: ["WB Xiaolai", ...HAND],
  H2: ["WB Serif", "WB Hand8", ...HAND],
  H4: HAND,
  H5: ["WB Wenkai", ...HAND],
  H6: ["WB Hand8", ...HAND],
  H7: ["WB Wenkai", "WB Xiaolai", ...HAND],
  T1: ["WB Sans"],
  T2: ["WB Wenkai", ...HAND],
  T3: ["WB Serif", "WB Sans"],
};
const WEIGHTS: Record<string, number[]> = { "WB Wenkai": [400, 500], "WB Kai": [400, 700], "WB Yozai": [400, 700], "WB Serif": [400], "WB Sans": [400] };

let css: Promise<CSSStyleSheet> | null = null;
let cssText = "";
/** 次图的样式表，所有图共用一份 */
export const sheet = () =>
  (css ??= fetch("/draw/draw.css")
    .then((r) => {
      if (!r.ok) throw new Error("样式没有载入，刷新一下");
      return r.text();
    })
    .then((t) => {
      cssText = t;
      const s = new CSSStyleSheet();
      s.replaceSync(t);
      return s;
    })
    .catch((e) => {
      css = null;
      throw e;
    }));

/* ---------- 字体 ---------- */
interface Face {
  fam: string;
  weight: string;
  css: string;
  url: string;
  range: [number, number][];
  data?: Promise<string>;
}
let faces: Promise<Face[]> | null = null;
const allFaces = (): Promise<Face[]> =>
  (faces ??= fetch("/api/yati/fonts/fonts.css")
    .then((r) => r.text())
    .then((t) => {
      const s = document.createElement("style");
      s.textContent = t;
      document.head.append(s);
      return t
        .split("@font-face")
        .slice(1)
        .map((b): Face => ({
          css: b,
          fam: b.match(/font-family:'([^']+)'/)![1],
          weight: b.match(/font-weight:([^;}]+)/)![1],
          url: b.match(/url\(([^)]+)\)/)![1],
          // 没写范围的，就是所有字都归它管
          range: (b.match(/unicode-range:([^;}]+)/)?.[1] ?? "U+0-10FFFF")
            .split(",")
            .map((x) => {
              const [a, z = a] = x.trim().slice(2).split("-").map((h) => parseInt(h, 16));
              return [a, z] as [number, number];
            }),
        }));
    })
    .catch((e) => {
      faces = null;
      throw e;
    }));

export const startFonts = () => allFaces();
const got = new Set<string>();
const BASE = "0123456789ABCDEabcxyz%（）、，。：；“”《》？.,()+-=×÷①②③④⑤⑥⑦⑧⑨⑩•一二三四五六七八九十备忘录完成提示口诀易错";
/** 字体要先到，量出来的宽高才准。等太久就先排 */
export async function loadFonts(fams: string[], text: string) {
  await sheet();
  await allFaces();
  const jobs: Promise<unknown>[] = [];
  for (const f of fams)
    for (const w of WEIGHTS[f] ?? [400]) {
      const need = [...new Set(text + BASE)].filter((c) => !got.has(f + w + c));
      if (!need.length) continue;
      jobs.push(
        document.fonts.load(`${w} 30px '${f}'`, need.join("")).then(
          () => need.forEach((c) => got.add(f + w + c)),
          () => {},
        ),
      );
    }
  if (jobs.length) await Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, 45000))]);
}

/* ---------- 看不见的台子 ---------- */
let host: HTMLElement | null = null;
let box: HTMLElement | null = null;
export function stage(): HTMLElement {
  if (box && host?.isConnected) return box;
  host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none";
  const root = host.attachShadow({ mode: "open" });
  const s = document.createElement("style");
  s.textContent = cssText;
  box = document.createElement("div");
  box.style.cssText = `width:${IMG_W}px;height:${IMG_H}px`;
  root.append(s, box);
  document.body.append(host);
  return box;
}

/* ---------- 导出图片 ---------- */
const base64 = async (url: string) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url.includes("fonts") ? "字体没有载入，再点一次试试" : "有一张图片没有载入，再点一次试试");
  const b = await r.blob();
  return new Promise<string>((ok, no) => {
    const f = new FileReader();
    f.onload = () => ok(f.result as string);
    f.onerror = () => no(new Error("图片读不出来"));
    f.readAsDataURL(b);
  });
};
export interface Out {
  type: "PNG" | "JPG";
  /** 高 / 标准，只对 JPG 有用 */
  quality: string;
  /** 出多宽，默认 1242 */
  w?: number;
}
/** 画布成品要的东西：样式表，和用户自己传的字体（已经是能嵌进去的写法） */
export interface Extra {
  css: string;
  mine: string[];
}
/** 要哪几个字体文件：名字、字、粗细都对得上的 */
async function facesOf(html: string, text: string, fams: string[]) {
  const chars = [...new Set(text)].map((c) => c.codePointAt(0)!);
  const weights = [400, ...[...html.matchAll(/font-weight:\s*(\d+|bold)/g)].map((m) => (m[1] === "bold" ? 700 : +m[1]))];
  const mine = (await allFaces()).filter((f) => fams.includes(f.fam) && chars.some((c) => f.range.some(([a, b]) => c >= a && c <= b)));
  const fits = (f: Face) => {
    const [a, b = a] = f.weight.trim().split(/\s+/).map(Number);
    return weights.some((w) => w >= a && w <= b);
  };
  const need = mine.filter((f) => fits(f) || !mine.some((o) => o.fam === f.fam && fits(o)));
  return Promise.all(need.map(async (f) => "@font-face" + f.css.replace(/url\([^)]+\)/, `url(${await (f.data ??= base64(f.url).catch((e) => ((f.data = undefined), Promise.reject(e))))})`)));
}
/** 导出画布上的一张。画面里的长度单位跟着宽度走，先换成死的像素，再把用到的字体和图片都嵌进去 */
export async function snap(html: string, x: Extra, o: Out): Promise<Blob> {
  const [w, h] = [IMG_W, IMG_H];
  const px = (s: string) => s.replace(/(-?[\d.]+(?:e-?\d+)?)cqw/g, (_, v) => `${+((+v * w) / 100).toFixed(3)}px`);
  const d = document.createElement("div");
  d.innerHTML = px(html);
  const page = d.firstElementChild as HTMLElement;
  const fams = [...new Set([...html.matchAll(/(?:&quot;|&#34;|&#39;|["'])((?:WB|Zk|My) [\w ]+?|Ma Shan Zheng|Long Cang|Liu Jian Mao Cao|Zhi Mang Xing|ZCOOL XiaoWei|Bebas Neue|Montserrat|Oswald|Playfair Display|Caveat|Poppins|Barlow Condensed)(?:&quot;|&#34;|&#39;|["'])/g)].map((m) => m[1]).concat("WB Sans"))];
  const fonts = await facesOf(html, (page.textContent ?? "") + "0123456789.、：", fams);
  await Promise.all(
    [...page.querySelectorAll("img")].map(async (i) => {
      const src = i.getAttribute("src");
      if (src && !src.startsWith("data:")) i.setAttribute("src", await base64(src));
    }),
  );
  // 写在样式里的图片
  for (const e of [page, ...page.querySelectorAll<HTMLElement>("[style*='url(']")]) {
    const s = e.getAttribute("style") ?? "";
    const urls = [...new Set([...s.matchAll(/url\((["']?)(?!data:|#)([^)"']+)\1\)/g)].map((m) => m[2]))];
    if (!urls.length) continue;
    let now = s;
    for (const u of urls) now = now.replaceAll(u, await base64(u));
    e.setAttribute("style", now);
  }
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  const W = o.w ?? w;
  const H = Math.round((W * h) / w);
  svg.setAttribute("width", String(W));
  svg.setAttribute("height", String(H));
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  const fo = document.createElementNS(NS, "foreignObject");
  fo.setAttribute("width", String(w));
  fo.setAttribute("height", String(h));
  const st = document.createElement("style");
  st.textContent = `${fonts.join("")}${x.mine.filter((f) => fams.some((n) => f.includes(`'${n}'`))).join("")}${px(x.css)}.pg.sc{width:${w}px!important;height:${h}px!important;aspect-ratio:auto!important;border-radius:0!important;box-shadow:none!important;container-type:normal!important}`;
  fo.append(st, page);
  svg.append(fo);
  const img = new Image();
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml;charset=utf-8" }));
  try {
    img.src = await base64(url);
  } finally {
    URL.revokeObjectURL(url);
  }
  await img.decode();
  // 嵌进去的字体要一会儿才生效
  await new Promise((r) => setTimeout(r, 150));
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d")!;
  c.fillStyle = "#fff";
  c.fillRect(0, 0, W, H);
  c.drawImage(img, 0, 0, W, H);
  return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("这张图没有导出来，再点一次试试"))), o.type === "PNG" ? "image/png" : "image/jpeg", o.quality === "标准" ? 0.82 : 0.94));
}
