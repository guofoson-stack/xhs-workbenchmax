/* 做图的公共部分：量字、字体、图上加的东西、导出 PNG */
export const W = 1080,
  H = 1440;
export const SERIF = "'WB Serif'",
  SANS = "'WB Sans'",
  KAI = "'WB Kai'",
  KL = "'WB Kuaile'",
  HY = "'WB Huangyou'";
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
/* 量文字用的看不见的盒子 */
const box = document.createElement("div"),
  clip = document.createElement("div");
clip.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden";
clip.append(box);
document.body.append(clip);
/** 一段网页内容画出来有多大 */
export const size = (html) => {
  box.innerHTML = html;
  const r = box.firstChild.getBoundingClientRect();
  return { w: r.width, h: r.height };
};
/** 一行字放进 max 宽里能用的最大字号，不小于 min */
export const fit = (t, css, max, s, min) => {
  const w = (s) => size(`<div style="display:inline-block;white-space:nowrap;${css};font-size:${s}px">${esc(t)}</div>`).w;
  while (s > min && w(s) > max) s -= 1;
  return s;
};

/* ---------- 图上加的文字、色块、图形、图片 ---------- */
const HL = {
  line: (c) => `background:linear-gradient(transparent 58%,${c} 58%,${c} 92%,transparent 92%)`,
  color: (c) => `color:${c}`,
  block: (c) => `background:${c};padding:0 .08em;border-radius:.08em`,
};
const rich = (t, css) => esc(t).replace(/\*\*(.+?)\*\*/g, `<b data-r="1" style="font-weight:inherit;${css}">$1</b>`);
const line = (d, w) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`,
  solid = (d) => `<path d="${d}" fill="currentColor"/>`;
/** 图形：名字、画布大小、内容、放上去时的宽高 */
export const STICK = [
  ["圆圈", "0 0 300 120", line("M150 14C70 4 12 30 10 62c-2 34 62 52 142 48 82-4 140-26 138-60C288 18 214 2 120 16", 7), 420, 168],
  ["箭头", "0 0 142 100", line("M6 20C40 60 80 74 132 66M104 40l32 25-30 28", 9), 220, 155],
  ["打勾", "0 0 72 62", line("M6 34 26 54 66 8", 11), 160, 138],
  ["波浪线", "0 0 204 28", line("M4 14q14-16 28 0t28 0 28 0 28 0 28 0 28 0 28 0", 7), 480, 66],
  ["五角星", "0 0 100 96", solid("m50 4 14 30 33 4-24 23 6 33-29-16-29 16 6-33L3 38l33-4z"), 150, 144],
  ["感叹号", "0 0 70 100", solid("M22 4h26l-6 58H28zM35 74a11 11 0 1 1 0 22 11 11 0 0 1 0-22z"), 110, 157],
];
const SHAPES = [...STICK, ["引号", "0 0 96 70", solid("M0 70V38C0 14 14 2 40 0v18c-12 2-18 8-18 18h18v34zM56 70V38C56 14 70 2 96 0v18c-12 2-18 8-18 18h18v34z")]];
export const elHtml = (e) => {
  const n = (k) => Number(e[k]) || 0,
    c = (k) => esc(e[k] || ""),
    at = (css) =>
      `<div data-e="${c("id")}" style="position:absolute;left:${n("x")}px;top:${n("y")}px;width:${n("w")}px;${e.h ? `height:${n("h")}px;` : ""}transform:rotate(${n("rot")}deg);opacity:${n("op") || 1};box-sizing:border-box;${css}">`;
  if (e.k === "t")
    return (
      at(
        `font-family:${c("ff")};font-size:${n("fs")}px;font-weight:${n("fw")};line-height:${n("lh")};color:${c("color")};text-align:${c("al")};white-space:pre-wrap;overflow-wrap:anywhere;${e.bg ? `background:${c("bg")};` : ""}padding:${n("pad")}px;border-radius:${n("rad")}px;${e.st ? `-webkit-text-stroke:${Math.round(e.fs * 0.14)}px ${c("st")};paint-order:stroke fill;` : ""}${e.sh ? "text-shadow:0 6px 0 rgba(0,0,0,.22);" : ""}`,
      ) + `<span data-t="1">${rich(e.text, e.hl ? HL[e.hl](c("hc")) : "")}</span></div>`
    );
  if (e.k === "r")
    return at(`background:${c("bg")};border-radius:${n("rad")}px;${e.bd ? `border:7px solid ${c("bd")};` : ""}${e.sh ? "box-shadow:0 14px 34px rgba(0,0,0,.16);" : ""}`) + "</div>";
  if (e.k === "s") {
    const s = SHAPES[e.s] || SHAPES[0];
    return at(`color:${c("color")}`) + `<svg width="100%" height="100%" viewBox="${s[1]}" preserveAspectRatio="none" style="display:block;overflow:visible">${s[2]}</svg></div>`;
  }
  return (
    at(`overflow:hidden;border-radius:${n("rad")}px`) + `<img src="${c("src")}" alt="" draggable="false" style="width:100%;height:100%;object-fit:cover;display:block"/></div>`
  );
};

/* ---------- 字体 ---------- */
let FC = null;
/** 字体表：每一块字体管哪些字。has('J7') 看这台主机装没装这款手写字 */
const faces = async () =>
  (FC ??= (await (await fetch("/api/yati/fonts/fonts.css")).text())
    .split("@font-face")
    .slice(1)
    .map((b) => ({
      b,
      fam: b.match(/font-family:'([^']+)'/)[1],
      url: b.match(/url\(([^)]+)\)/)[1],
      r: b
        .match(/unicode-range:([^}]+)/)[1]
        .split(",")
        .map((x) =>
          x
            .trim()
            .slice(2)
            .split("-")
            .map((h) => parseInt(h, 16)),
        ),
    })));
export const families = async () => new Set((await faces()).map((f) => f.fam));
const got = new Set();
/** 字体要先到，量出来的宽高才准。等太久就先排，字体到了页面会自己换 */
export async function fonts(text, fam) {
  const jobs = [];
  for (const f of fam)
    for (const w of /Hand|Kuaile|Huangyou/.test(f) ? [400] : [400, 700]) {
      const need = [...new Set(text + "0123456789（）、.一二三")].filter((c) => !got.has(f + w + c));
      if (!need.length) continue;
      jobs.push(
        document.fonts.load(`${w} 40px ${f}`, need.join("")).then(
          () => need.forEach((c) => got.add(f + w + c)),
          () => {},
        ),
      );
    }
  await Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, 60000))]);
}

/* ---------- 导出 PNG：把用到的字体嵌进去，再画到画布上 ---------- */
async function fontCss(html, hand) {
  const codes = (t) => [...new Set(t)].map((c) => c.codePointAt(0)),
    all = codes(html.replace(/<[^>]+>/g, "")),
    hw = codes(hand);
  let out = "";
  for (const f of (await faces()).filter((f) => html.includes(f.fam) && (f.fam.startsWith("WB Hand") ? hw : all).some((c) => f.r.some(([a, b]) => c >= a && c <= (b ?? a))))) {
    if (!f.d) {
      const r = await fetch(f.url);
      if (!r.ok) throw Error("字体没有载入，再点一次试试");
      const b = new Uint8Array(await r.arrayBuffer());
      let s = "";
      for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
      f.d = btoa(s);
    }
    out += "@font-face" + f.b.replace(/url\([^)]+\)/, `url(data:font/woff2;base64,${f.d})`);
  }
  return out;
}
export async function toPng(html) {
  const d = document.createElement("div");
  d.innerHTML = html;
  const css = await fontCss(html, [...d.querySelectorAll(".hw")].map((n) => n.textContent).join("")),
    x = new XMLSerializer().serializeToString(d.firstElementChild);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject width="100%" height="100%"><style>${css}</style>${x}</foreignObject></svg>`,
    img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await img.decode();
  await new Promise((r) => setTimeout(r, 150));
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  cv.getContext("2d").drawImage(img, 0, 0);
  return new Promise((r) => cv.toBlob(r, "image/png"));
}

/* ---------- 打包下载 ---------- */
const crcT = [...Array(256)].map((_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  }),
  crc = (b) => {
    let c = ~0;
    for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8);
    return ~c >>> 0;
  };
/** 不压缩的 zip，图片本来就压过了 */
export function zip(files) {
  const out = [],
    cen = [];
  let off = 0;
  for (const f of files) {
    const n = new TextEncoder().encode(f.name),
      h = new DataView(new ArrayBuffer(30)),
      c = new DataView(new ArrayBuffer(46)),
      k = crc(f.data),
      L = f.data.length;
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(4, 20, true);
    h.setUint16(6, 0x800, true);
    h.setUint32(14, k, true);
    h.setUint32(18, L, true);
    h.setUint32(22, L, true);
    h.setUint16(26, n.length, true);
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x800, true);
    c.setUint32(16, k, true);
    c.setUint32(20, L, true);
    c.setUint32(24, L, true);
    c.setUint16(28, n.length, true);
    c.setUint32(42, off, true);
    out.push(h.buffer, n, f.data);
    cen.push(c.buffer, n);
    off += 30 + n.length + L;
  }
  const cs = cen.reduce((t, x) => t + x.byteLength, 0),
    e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, files.length, true);
  e.setUint16(10, files.length, true);
  e.setUint32(12, cs, true);
  e.setUint32(16, off, true);
  return new Blob([...out, ...cen, e.buffer], { type: "application/zip" });
}
