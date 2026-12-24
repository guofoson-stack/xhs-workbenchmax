/** 看图认字：PP-OCRv5 小模型，全在本机跑，不联网。先找出图里一行行字在哪，再一行行认。前后端都不依赖，方便单独测 */

export interface Pic {
  data: Uint8Array | Uint8ClampedArray; // RGBA
  w: number;
  h: number;
}
export interface Seen {
  c: string;
  x0: number;
  x1: number;
  /** 有几成把握 */
  sure: number;
  red: boolean;
}
export interface SeenLine {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  cs: Seen[];
  /** 字比底色深多少，0 到 255。水印很浅 */
  dark: number;
}
interface Tensor {
  data: unknown;
  dims: readonly number[];
}
export interface Net {
  run(input: Float32Array, dims: number[]): Promise<Tensor>;
}

/** 缩放。缩小时取平均，不然细笔画会断 */
function resize(p: Pic, x0: number, y0: number, w: number, h: number, W: number, H: number): Float32Array {
  const out = new Float32Array(W * H * 3);
  const sx = w / W;
  const sy = h / H;
  const nx = Math.max(1, Math.round(sx));
  const ny = Math.max(1, Math.round(sy));
  const get = (x: number, y: number, k: number) => p.data[(Math.min(p.h - 1, Math.max(0, y)) * p.w + Math.min(p.w - 1, Math.max(0, x))) * 4 + k];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const fx = x0 + (x + (i + 0.5) / nx) * sx - 0.5;
          const fy = y0 + (y + (j + 0.5) / ny) * sy - 0.5;
          const ax = Math.floor(fx);
          const ay = Math.floor(fy);
          const u = fx - ax;
          const v = fy - ay;
          for (let k = 0; k < 3; k++) out[(y * W + x) * 3 + k] += ((get(ax, ay, k) * (1 - u) + get(ax + 1, ay, k) * u) * (1 - v) + (get(ax, ay + 1, k) * (1 - u) + get(ax + 1, ay + 1, k) * u) * v) / (nx * ny);
        }
  return out;
}
/** 模型要的排法：蓝、绿、红各一层 */
function planes(rgb: Float32Array, mean: number[], std: number[]) {
  const n = rgb.length / 3;
  const out = new Float32Array(rgb.length);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[k * n + i] = (rgb[i * 3 + 2 - k] / 255 - mean[k]) / std[k];
  return out;
}

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
const MAX_SIDE = 1920;

/** 白纸上很浅的水印、底色先擦掉，不然会和字连成一块 */
function clean(p: Pic): Pic {
  let white = 0;
  let n = 0;
  for (let i = 0; i < p.data.length; i += 4 * 37) {
    n++;
    if (Math.min(p.data[i], p.data[i + 1], p.data[i + 2]) > 225) white++;
  }
  if (white < n * 0.6) return p;
  const data = new Uint8ClampedArray(p.data);
  for (let i = 0; i < data.length; i += 4) if (Math.min(data[i], data[i + 1], data[i + 2]) > 190) data[i] = data[i + 1] = data[i + 2] = 255;
  return { ...p, data };
}

/** 图里哪些地方有字 */
async function find(p: Pic, det: Net): Promise<Rect[]> {
  const z = Math.min(1, MAX_SIDE / Math.max(p.w, p.h));
  const W = Math.max(32, Math.round((p.w * z) / 32) * 32);
  const H = Math.max(32, Math.round((p.h * z) / 32) * 32);
  const r = await det.run(planes(resize(p, 0, 0, p.w, p.h, W, H), [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]), [1, 3, H, W]);
  const map = r.data as Float32Array;
  const seen = new Uint8Array(W * H);
  const out: Rect[] = [];
  const stack: number[] = [];
  for (let s = 0; s < map.length; s++) {
    if (seen[s] || map[s] <= 0.3) continue;
    let [x0, y0, x1, y1, n, sum] = [W, H, 0, 0, 0, 0];
    seen[s] = 1;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % W;
      const y = (i - x) / W;
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
      n++;
      sum += map[i];
      for (const [j, ok] of [[i - 1, x > 0], [i + 1, x < W - 1], [i - W, y > 0], [i + W, y < H - 1]] as [number, boolean][])
        if (ok && !seen[j] && map[j] > 0.3) {
          seen[j] = 1;
          stack.push(j);
        }
    }
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    if (n < 12 || h < 3 || sum / n < 0.55) continue;
    // 模型给的是缩小了一圈的范围，放回原来的大小
    const d = (w * h * 1.6) / (2 * (w + h));
    out.push({ x0: Math.max(0, ((x0 - d) * p.w) / W), y0: Math.max(0, ((y0 - d) * p.h) / H), x1: Math.min(p.w, ((x1 + 1 + d) * p.w) / W), y1: Math.min(p.h, ((y1 + 1 + d) * p.h) / H) });
  }
  return out;
}

const ROUND = "①②③④⑤⑥⑦⑧⑨";
const CJK = /[\u3400-\u9fff]/;
const WIDE: Record<string, string> = { ",": "，", ":": "：", ";": "；", "?": "？", "!": "！", "(": "（", ")": "）" };

const STRETCH = 1.2;
/** 认一行。dict 的第 0 个是“空”，和模型给的编号对齐 */
async function readLine(p: Pic, b: Rect, rec: Net, dict: string[]): Promise<SeenLine | null> {
  const w = b.x1 - b.x0;
  const h = b.y1 - b.y0;
  // 竖着的一条、太扁的不是一行字
  if (h < 6 || w < h * 0.4) return null;
  // 稍微拉宽一点认：太挤的时候“一、人、行”这种简单的字容易漏
  const inner = Math.max(16, Math.round((48 * STRETCH * w) / h));
  const W = Math.max(320, inner);
  const rgb = resize(p, b.x0, b.y0, w, h, inner, 48);
  const pad = new Float32Array(W * 48 * 3).fill(127.5);
  for (let y = 0; y < 48; y++) pad.set(rgb.subarray(y * inner * 3, (y + 1) * inner * 3), y * W * 3);
  const r = await rec.run(planes(pad, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]), [1, 3, 48, W]);
  const [, T, C] = r.dims;
  const out = r.data as Float32Array;
  /* 底色和字色 */
  const lum = (x: number, y: number) => {
    const i = (y * inner + x) * 3;
    return rgb[i] * 0.3 + rgb[i + 1] * 0.59 + rgb[i + 2] * 0.11;
  };
  const all: number[] = [];
  for (let y = 0; y < 48; y += 2) for (let x = 0; x < inner; x += 2) all.push(lum(x, y));
  all.sort((a, z) => a - z);
  const lo = all[Math.floor(all.length * 0.04)];
  const mid = all[all.length >> 1];
  const hi = all[Math.floor(all.length * 0.96)];
  const dark = Math.max(mid - lo, hi - mid);
  const cs: Seen[] = [];
  let last = 0;
  const place = (t: number) => b.x0 + (((t + 0.5) / T) * W * w) / inner;
  /** 每一格除了“空”以外最像的字 */
  const guess: [number, number][] = [];
  for (let t = 0; t < T; t++) {
    let k = 1;
    for (let c = 2; c < C; c++) if (out[t * C + c] > out[t * C + k]) k = c;
    const v = out[t * C + k];
    guess.push([k, v]);
    if (out[t * C] >= v) k = 0;
    const x = place(t);
    if (k && k === last && cs.length) cs[cs.length - 1].x1 = Math.max(cs[cs.length - 1].x1, x);
    if (k && k !== last && x <= b.x1 + h * 0.3) cs.push({ c: dict[k] || " ", x0: x, x1: x, sure: v, red: false });
    last = k;
  }
  /* 两个字中间空出一个字的地方，图上却有笔画：是漏了一个字，挑那里最像的补上 */
  const mids = cs.map((c) => (c.x0 + c.x1) / 2);
  const steps = mids.slice(1).map((x, i) => x - mids[i]).filter((_, i) => CJK.test(cs[i].c) && CJK.test(cs[i + 1].c)).sort((a, z) => a - z);
  const pitch = steps[steps.length >> 1] ?? 0;
  const inked = (x0: number, x1: number) => {
    let n = 0;
    const [a, z] = [x0, x1].map((x) => Math.round(((x - b.x0) * inner) / w));
    for (let x = Math.max(0, a); x < Math.min(inner, z); x++) for (let y = 8; y < 40; y++) if (Math.abs(lum(x, y) - mid) > dark * 0.5) n++;
    return n > 25;
  };
  if (pitch > h * 0.35)
    for (let i = 1; i < cs.length && cs.length < 400; i++) {
      const [p0, p1] = [(cs[i - 1].x0 + cs[i - 1].x1) / 2, (cs[i].x0 + cs[i].x1) / 2];
      const [r0, r1] = [CJK.test(cs[i - 1].c) ? 0.5 : 0.3, CJK.test(cs[i].c) ? 0.5 : 0.3];
      if (p1 - p0 < pitch * (r0 + r1 + 0.6) || !inked(p0 + pitch * (r0 + 0.15), p1 - pitch * (r1 + 0.15))) continue;
      let best = -1;
      for (let t = 0; t < T; t++) if (place(t) > p0 + pitch * (r0 + 0.2) && place(t) < p1 - pitch * (r1 + 0.2) && (best < 0 || guess[t][1] > guess[best][1])) best = t;
      if (best < 0 || guess[best][1] < 0.01) {
        cs[i].sure = Math.min(cs[i].sure, 0.5); // 补不出来，提醒人看
        continue;
      }
      const v = guess[best][1];
      cs.splice(i, 0, { c: dict[guess[best][0]] || " ", x0: place(best), x1: place(best), sure: v > 0.05 ? Math.max(0.65, v) : 0.5, red: false });
    }
  if (!cs.some((c) => c.c.trim())) return null;
  /* 认出来的是每个字的中间，按字的宽窄摊开，两个字之间不留缝也不叠 */
  const half = (c: string) => h * (/[\u0000-\u00ff]/.test(c) ? 0.2 : 0.36);
  const at = cs.map((c) => (c.x0 + c.x1) / 2);
  cs.forEach((c, i) => {
    const r0 = half(c.c);
    const l = i ? at[i] - at[i - 1] : Infinity;
    const n = i < cs.length - 1 ? at[i + 1] - at[i] : Infinity;
    // 离得近的贴在一起，离得远的留着空
    c.x0 = l < r0 + half(cs[i - 1]?.c ?? "") + h * 0.45 ? at[i] - l / 2 : at[i] - r0;
    c.x1 = n < r0 + half(cs[i + 1]?.c ?? "") + h * 0.45 ? at[i] + n / 2 : at[i] + r0;
    // 红字留着红色
    let [red, ink] = [0, 0];
    for (let x = Math.max(0, Math.round(((at[i] - r0 - b.x0) * inner) / w)); x < Math.min(inner, ((at[i] + r0 - b.x0) * inner) / w); x++)
      for (let y = 4; y < 44; y++) {
        const [R, G, B] = [0, 1, 2].map((k) => rgb[(y * inner + x) * 3 + k]);
        if (Math.min(R, G, B) > 150) continue;
        ink++;
        if (R > 140 && R - Math.max(G, B) > 70) red++;
      }
    c.red = ink > 8 && red > ink * 0.6;
    if (c.c === "．") c.c = ".";
    // 中文后面的半角标点换成全角
    if (WIDE[c.c] && (CJK.test(cs[i - 1]?.c ?? "") || /[（）“”《》]/.test(cs[i - 1]?.c ?? "") || (c.c === "(" && CJK.test(cs[i + 1]?.c ?? "")))) c.c = WIDE[c.c];
  });
  // 选项的字母认成小写的改回来：c.①②③
  cs.forEach((c, i) => {
    if (/[a-e]/.test(c.c) && /[.．、]/.test(cs[i + 1]?.c ?? "") && (!i || c.x0 - cs[i - 1].x1 > h * 0.8 || !cs[i - 1].c.trim())) c.c = c.c.toUpperCase();
  });
  // 常见的认错：干部认成千部，AI 认成 Al
  cs.forEach((c, i) => {
    if (c.c === "千" && cs[i + 1]?.c === "部" && !/[上数几一二三四五六七八九十\d]/.test(cs[i - 1]?.c ?? "")) c.c = "干";
    if (c.c === "l" && cs[i - 1]?.c === "A" && !/[A-Za-z]/.test((cs[i - 2]?.c ?? "") + (cs[i + 1]?.c ?? ""))) c.c = "I";
  });
  // ②③④5：一串圈里的数字，最后一个认成没有圈的；2026一2030：连接号认成汉字一
  cs.forEach((c, i) => {
    const [a, b] = [ROUND.indexOf(cs[i - 2]?.c ?? "?"), ROUND.indexOf(cs[i - 1]?.c ?? "?")];
    if (a >= 0 && b > a && /[1-9]/.test(c.c) && +c.c - 1 > b && !/\d/.test(cs[i + 1]?.c ?? "")) c.c = ROUND[+c.c - 1];
    if (c.c === "一" && /\d/.test(cs[i - 1]?.c ?? "") && /\d/.test(cs[i + 1]?.c ?? "")) c.c = "—";
  });
  // 两个字中间空出一大截的，补一个空格
  if (pitch > h * 0.35)
    for (let i = cs.length - 1; i > 0; i--) if (CJK.test(cs[i].c) && CJK.test(cs[i - 1].c) && at[i] - at[i - 1] > pitch * 1.4) cs.splice(i, 0, { c: " ", x0: cs[i - 1].x1, x1: cs[i].x0, sure: 1, red: false });
  return { ...b, cs, dark };
}

/** worth 先看一眼字的位置，不值得认的就不认了，省时间 */
export async function see(pic: Pic, det: Net, rec: Net, dict: string[], worth?: (l: Rect[]) => boolean): Promise<SeenLine[]> {
  const out: SeenLine[] = [];
  const p = clean(pic);
  const at = await find(p, det);
  if (worth && !worth(at)) return [];
  for (const b of at) {
    const l = await readLine(p, b, rec, dict);
    if (l) out.push(l);
  }
  // 比别的字浅很多的是水印；大半没把握的是图案，不是字
  const d = out.map((l) => l.dark).sort((a, b) => a - b)[Math.floor(out.length * 0.6)] ?? 0;
  return out.filter((l) => l.dark > d * 0.4 && l.cs.reduce((n, c) => n + c.sure, 0) / l.cs.length > 0.6).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
}
