import type { Pic, SeenLine } from "./ocr";
import { lost, type Box, type Char, type Scan } from "./scan";

/**
 * 哪些地方要看图认字，认出来的怎么放回那一页：
 *   贴进来的截图，里面是一段段文字的，换成文字；图表、照片、公式照旧截图。
 *   整页是图的（扫描件），和读出来是乱码的页，整页认。
 * 放回去以后和本来就有的字一样，后面照常分段、认题目
 */
export type Eye = (p: Pic, worth?: (l: Box[]) => boolean) => Promise<SeenLine[]>;
/** 把一页里的一块画成图，返回图和放大了几倍 */
export type Draw = (page: number, b: Box) => Promise<{ pic: Pic; z: number }>;

const w = (b: Box) => b.x1 - b.x0;
const h = (b: Box) => b.y1 - b.y0;
const HAN = /[\u3400-\u9fff]/;
const middle = (l: number[]) => [...l].sort((a, b) => a - b)[l.length >> 1] ?? 0;

/** 最常用的 3755 个字 */
let common: Set<string> | null = null;
const usual = () => {
  if (common) return common;
  const b: number[] = [];
  for (let i = 0xb0; i < 0xd8; i++) for (let k = 0xa1; k < 0xff; k++) b.push(i, k);
  return (common = new Set(new TextDecoder("gbk").decode(new Uint8Array(b))));
};
/** 字体做过手脚的 PDF：看着正常，读出来是别的字。生僻字太多，或者很多字根本读不出，就是这种 */
export function garbled(p: Scan) {
  const cs = p.chars.filter((c) => c.c.trim());
  const han = cs.filter((c) => HAN.test(c.c));
  const odd = han.filter((c) => !usual().has(c.c)).length;
  const gone = cs.filter((c) => lost(c.c)).length;
  return (han.length >= 20 && odd > han.length * 0.3) || (cs.length >= 20 && gone > cs.length * 0.3);
}
/** 每个字都常见，可是凑不成话：几百个字里几乎没有“的、是、在”这些 */
export function nonsense(pages: Scan[]) {
  const han = pages.flatMap((p) => p.chars.filter((c) => HAN.test(c.c)));
  return han.length >= 400 && han.filter((c) => "的是在和有不为了中国人大一以会".includes(c.c)).length < han.length * 0.015;
}

/** 字号：图里出现最多的那种当正文，大很多的留着，后面好认标题 */
export function sizes(lines: SeenLine[], S: number) {
  const base = middle(lines.flatMap((l) => l.cs.map(() => h(l))));
  return (l: SeenLine) => (h(l) > base * 1.4 ? (S * h(l)) / base : S);
}
export function put(lines: SeenLine[], at: (x: number, y: number) => [number, number], size: (l: SeenLine) => number): Char[] {
  // 同一行分成几块的（选项），高低拉齐，不然左右次序会乱
  const level = new Map(rowsOf(lines).rows.flatMap((r) => r.map((l) => [l, r.reduce((n, x) => n + cy(x), 0) / r.length] as const)));
  return lines.flatMap((l) =>
    l.cs.map((c) => {
      const s = size(l);
      const y = level.get(l)!;
      return { c: c.c, x: at(c.x0, y)[0], x1: at(c.x1, y)[0], y: at(c.x0, y)[1] + s * 0.35, size: s, color: c.red ? "#d0161d" : "#000000", math: false, sure: c.sure };
    }),
  );
}

const cy = (l: Box) => (l.y0 + l.y1) / 2;
/** 按高低分成一行一行 */
function rowsOf<T extends Box>(lines: T[]) {
  const base = middle(lines.map(h));
  const rows: T[][] = [];
  for (const l of [...lines].sort((a, b) => cy(a) - cy(b))) {
    const r = rows[rows.length - 1];
    if (r && cy(l) - cy(r[0]) < base * 0.35) r.push(l);
    else rows.push([l]);
  }
  for (const r of rows) r.sort((a, b) => a.x0 - b.x0);
  return { rows, base };
}
/** 一行一行对得齐，每行都从左边起的才像文章。思维导图、流程图、表格里的字是东一块西一块的。只看位置，不像的就不用往下认了 */
export function calm<T extends Box>(lines: T[], joined: (r: T[], base: number) => boolean = () => true) {
  const { rows, base } = rowsOf(lines);
  if (rows.length < 2) return false;
  const left = Math.min(...rows.map((r) => r[0].x0));
  return rows.filter((r, i) => (!i || cy(r[0]) - cy(rows[i - 1][0]) > base * 0.7) && r[0].x0 < left + base * 3.5 && joined(r, base)).length >= rows.length * 0.85;
}

/** 这张图里是不是一段段的文字。图表、表格、公式、图形题不是 */
export function isText(lines: SeenLine[], pic: Pic) {
  const all = lines.flatMap((l) => l.cs.map((c) => c.c)).join("").replace(/\s/g, "");
  if ([...all].filter((c) => HAN.test(c)).length < Math.max(12, all.length * 0.4)) return false;
  if (lines.flatMap((l) => l.cs).reduce((n, c) => n + c.sure, 0) / lines.reduce((n, l) => n + l.cs.length, 0) < 0.8) return false;
  const word = (l: SeenLine) => l.cs.map((c) => c.c).join("").trim();
  // 同一行隔开好几块的，只能是选项
  if (!calm(lines, (r, base) => r.some((l) => /^[A-E][.．、:：]/.test(word(l))) || r.every((l, k) => !k || l.x0 - r[k - 1].x1 < base * 1.5))) return false;
  // 字以外还有好多笔画的，是图
  let [ink, out] = [0, 0];
  const step = Math.max(1, Math.round(Math.sqrt((pic.w * pic.h) / 250000)));
  for (let y = 0; y < pic.h; y += step)
    for (let x = 0; x < pic.w; x += step) {
      const i = (y * pic.w + x) * 4;
      const [R, G, B] = [pic.data[i], pic.data[i + 1], pic.data[i + 2]];
      if (R * 0.3 + G * 0.59 + B * 0.11 > 150 && Math.max(R, G, B) - Math.min(R, G, B) < 70) continue;
      ink++;
      if (!lines.some((l) => x >= l.x0 - 2 && x <= l.x1 + 2 && y >= l.y0 - 2 && y <= l.y1 + 2)) out++;
    }
  return ink > 0 && out < ink * 0.12;
}

/** 扫描页里的表格线：又长又细的横线和竖线。有了线，后面才能按格子分字 */
export function rules(pic: Pic, z: number): Box[] {
  const { data, w: W, h: H } = pic;
  const lum = new Float32Array(W * H);
  for (let i = 0; i < lum.length; i++) lum[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11;
  // 线比两边都深。只比一边深的是底色的边，不算
  const off = Math.max(3, Math.round(z * 1.7));
  const ridge = (i: number, step: number) => lum[i] < 236 && (lum[i - step * off] ?? 255) - lum[i] > 9 && (lum[i + step * off] ?? 255) - lum[i] > 9;
  const thick = Math.max(4, z * 2.2);
  const scanWay = (len: number, rows: number, at: (row: number, i: number) => number, step: number, min: number) => {
    // 一行里连着的长条（断一两个点不算断），上下挨着的并成一条
    const done: { r0: number; r1: number; a: number; b: number }[] = [];
    let open: typeof done = [];
    for (let r = 0; r < rows; r++) {
      const runs: [number, number][] = [];
      let a = -1;
      let last = -9;
      for (let i = 0; i <= len; i++) {
        if (i < len && ridge(at(r, i), step)) {
          if (a < 0) a = i;
          last = i;
        } else if (a >= 0 && (i - last > 3 || i === len)) {
          if (last - a >= min) runs.push([a, last]);
          a = -1;
        }
      }
      const next: typeof done = [];
      for (const [x, y] of runs) {
        const o = open.find((o) => o.r1 === r - 1 && o.a < y && o.b > x);
        if (o) {
          [o.r1, o.a, o.b] = [r, Math.min(o.a, x), Math.max(o.b, y)];
          if (!next.includes(o)) next.push(o);
        } else {
          const n = { r0: r, r1: r, a: x, b: y };
          done.push(n);
          next.push(n);
        }
      }
      open = next;
    }
    return done.filter((o) => o.r1 - o.r0 < thick);
  };
  const across = scanWay(W, H, (r, i) => r * W + i, W, 36 * z).map((o) => ({ x0: o.a / z, x1: o.b / z, y0: (o.r0 + o.r1) / 2 / z, y1: (o.r0 + o.r1) / 2 / z }));
  const down = scanWay(H, W, (r, i) => i * W + r, 1, 13 * z).map((o) => ({ y0: o.a / z, y1: o.b / z, x0: (o.r0 + o.r1) / 2 / z, x1: (o.r0 + o.r1) / 2 / z }));
  // 竖线两头要搭在横线上，不然是字的笔画
  const hold = down.filter((v) => across.some((l) => v.x0 > l.x0 - 3 && v.x0 < l.x1 + 3 && Math.abs(l.y0 - v.y0) < 4) && across.some((l) => v.x0 > l.x0 - 3 && v.x0 < l.x1 + 3 && Math.abs(l.y0 - v.y1) < 4));
  // 不挨着竖线的横线多半是底色的边，不要
  return [...across.filter((l) => hold.some((v) => v.x0 > l.x0 - 3 && v.x0 < l.x1 + 3 && l.y0 > v.y0 - 4 && l.y0 < v.y1 + 4)), ...hold];
}

export async function look(pages: Scan[], draw: Draw, eye: Eye, say: (n: number) => void): Promise<{ pages: Scan[]; ocr: number[]; failed: number[] }> {
  const body = middle(pages.flatMap((p) => p.chars.filter((c) => c.c.trim()).map((c) => c.size))) || 11;
  // 每页同一个位置都有的是标志、水印
  const spot = (b: Box) => [b.x0, b.y0, b.x1, b.y1].map(Math.round).join();
  const spots = new Map<string, number>();
  for (const p of pages) for (const k of new Set(p.imgs.map(spot))) spots.set(k, (spots.get(k) ?? 0) + 1);
  const wrong = nonsense(pages);
  const ocr: number[] = [];
  const failed: number[] = [];
  const out: Scan[] = [];
  for (const [i, p] of pages.entries()) {
    const n = i + 1;
    const letters = p.chars.filter((c) => c.c.trim()).length;
    const area = p.imgs.reduce((m, b) => m + Math.max(0, w(b)) * Math.max(0, h(b)), 0) / (p.w * p.h);
    const bad = wrong ? letters > 0 : garbled(p);
    const scanned = letters < 30 && (area > 0.45 || (letters === 0 && p.draws.length > 200));
    if (bad || scanned) {
      say(n);
      const { pic, z } = await draw(n, { x0: 0, y0: 0, x1: p.w, y1: p.h });
      const lines = await eye(pic);
      if (!lines.length) {
        if (bad) failed.push(n);
        out.push(bad ? { ...p, bad } : p);
        continue;
      }
      // 扫描件里的字号按图里的大小来，每页都折成一样的正文字号
      const S = scanned ? 11 : body;
      ocr.push(n);
      // 整页的大图已经认成字了，不再截一遍；小插图留着
      out.push({ ...p, chars: put(lines, (x, y) => [x / z, y / z], sizes(lines, S)), imgs: p.imgs.filter((b) => w(b) * h(b) < p.w * p.h * 0.3 && !lines.some((l) => (l.x0 + l.x1) / 2 / z > b.x0 && (l.x0 + l.x1) / 2 / z < b.x1 && (l.y0 + l.y1) / 2 / z > b.y0 && (l.y0 + l.y1) / 2 / z < b.y1)), ...(scanned ? { draws: [], lines: rules(pic, z) } : {}) });
      continue;
    }
    const S = middle(p.chars.filter((c) => c.c.trim()).map((c) => c.size)) || body;
    const xs = p.chars.filter((c) => c.c.trim()).map((c) => [c.x, c.x1]);
    let q = p;
    for (const b of p.imgs) {
      const c = { x0: Math.max(0, b.x0), y0: Math.max(0, b.y0), x1: Math.min(p.w, b.x1), y1: Math.min(p.h, b.y1) };
      if (w(c) < S * 8 || h(c) < S * 1.2 || (spots.get(spot(b)) ?? 0) >= 3) continue;
      // 上面已经有字的是底图、水印
      if (p.chars.filter((t) => t.c.trim() && t.x > c.x0 && t.x1 < c.x1 && t.y > c.y0 && t.y < c.y1).length > 3) continue;
      say(n);
      const { pic, z } = await draw(n, c);
      const lines = await eye(pic, (l) => calm(l));
      if (!lines.length || !isText(lines, pic)) continue;
      // 截图比正文窄或者宽的，左右拉到和正文对齐，接着往下排才不会断开
      const [l0, l1] = [Math.min(...lines.map((l) => l.x0)), Math.max(...lines.map((l) => l.x1))];
      const [t0, t1] = xs.length > 40 && w(c) > p.w * 0.45 ? [Math.min(...xs.map((x) => x[0])), Math.max(...xs.map((x) => x[1]))] : [c.x0 + l0 / z, c.x0 + l1 / z];
      const chars = put(lines, (x, y) => [t0 + ((x - l0) / (l1 - l0)) * (t1 - t0), c.y0 + y / z], () => S);
      q = { ...q, chars: [...q.chars, ...chars], imgs: q.imgs.filter((x) => x !== b), seen: [...(q.seen ?? []), { x0: Math.min(t0, c.x0), y0: c.y0, x1: Math.max(t1, c.x1), y1: c.y1 }] };
    }
    out.push(q);
  }
  return { pages: out, ocr, failed };
}
