/** 第一步：把一页 PDF 拆成一个个字、色块、线和图，都换成从左上角算起的坐标。前后端都不依赖，方便单独测 */

export interface Char {
  c: string;
  x: number;
  x1: number;
  y: number; // 基线
  size: number;
  color: string;
  /** 公式字体，或者读不出来的字 */
  math: boolean;
  /** 看图认出来的字才有：有几成把握 */
  sure?: number;
}
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface Fill extends Box {
  color: string;
}
/** 画出来的一笔：线、框、圆、色块。odd 是带弧线或者斜线的（表格和下划线里没有这种） */
export interface Draw extends Box {
  odd: boolean;
  /** 填了什么颜色，没填是空的 */
  fill: string;
}
export interface Scan {
  w: number;
  h: number;
  chars: Char[];
  fills: Fill[];
  /** 横线和竖线（描边的，和画得很细的色块） */
  lines: Box[];
  imgs: Box[];
  /** 所有画出来的东西，用来找流程图、时间线、柱状图 */
  draws: Draw[];
  /** 本来是截图、已经认成文字的地方 */
  seen?: Box[];
  /** 读出来是乱码，看图也没认出来 */
  bad?: boolean;
}

type M = [number, number, number, number, number, number];
interface Glyph {
  unicode: string;
  width: number;
  isSpace: boolean;
}
interface Ops {
  fnArray: number[];
  argsArray: unknown[][];
}

const mul = (a: M, b: M): M => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const at = (m: M, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const mat = (v: unknown): M => Array.from({ length: 6 }, (_, i) => Number((v as ArrayLike<number>)[i])) as M;

const boxOf = (pts: [number, number][]): Box => {
  const x = pts.map((p) => p[0]);
  const y = pts.map((p) => p[1]);
  return { x0: Math.min(...x), y0: Math.min(...y), x1: Math.max(...x), y1: Math.max(...y) };
};

/** 读不出来的字：PDF 里没写它是什么字 */
export const lost = (c: string) => /[\uFFFD\uE000-\uF8FF\u0000-\u0008\u000B\u000E-\u001F]/u.test(c);

/** 一段路径里的每个小块分别算范围 */
function boxes(path: ArrayLike<number> | null | undefined, m: M): (Box & { odd: boolean })[] {
  if (!path) return [];
  const out: (Box & { odd: boolean })[] = [];
  let pts: [number, number][] = [];
  let odd = false;
  const flush = () => {
    if (pts.length > 1) out.push({ ...boxOf(pts), odd });
    pts = [];
    odd = false;
  };
  const SIZE: Record<number, number> = { 0: 2, 1: 2, 2: 6, 3: 4, 4: 0 };
  for (let i = 0; i < path.length; ) {
    const op = path[i++];
    if (!(op in SIZE)) return out;
    if (op === 0) flush();
    if (op === 2 || op === 3) odd = true;
    for (let k = 0; k < SIZE[op]; k += 2) pts.push(at(m, path[i + k], path[i + k + 1]));
    if (op === 1 && pts.length > 1) {
      const [a, b] = [pts[pts.length - 2], pts[pts.length - 1]];
      if (Math.abs(a[0] - b[0]) > 1.5 && Math.abs(a[1] - b[1]) > 1.5) odd = true;
    }
    i += SIZE[op];
  }
  flush();
  return out;
}

export function scan(ops: Ops, OPS: Record<string, number>, view: { width: number; height: number; transform: number[] }, fontName: (id: string) => string): Scan {
  const out: Scan = { w: view.width, h: view.height, chars: [], fills: [], lines: [], imgs: [], draws: [] };
  const fresh = { m: mat(view.transform), fill: "#000000", font: "", size: 0, cs: 0, ws: 0, hs: 1, lead: 0, rise: 0 };
  let g = { ...fresh };
  const stack: (typeof g)[] = [];
  let tm: M = [1, 0, 0, 1, 0, 0];
  let lx = 0;
  let ly = 0;
  let x = 0;
  /** 斜着写的字，多半是水印 */
  const slant = new Set<Char>();
  const move = (dx: number, dy: number) => {
    lx += dx;
    ly += dy;
    x = lx;
  };
  const FILL = new Set([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  const STROKE = new Set([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);

  ops.fnArray.forEach((fn, i) => {
    const a = (ops.argsArray[i] ?? []) as never[];
    switch (fn) {
      case OPS.save:
        stack.push({ ...g });
        break;
      case OPS.restore:
        g = stack.pop() ?? g;
        break;
      case OPS.paintFormXObjectBegin:
        stack.push({ ...g });
        if (a[0]) g.m = mul(g.m, mat(a[0]));
        break;
      case OPS.paintFormXObjectEnd:
        g = stack.pop() ?? g;
        break;
      case OPS.transform:
        g.m = mul(g.m, mat(a));
        break;
      case OPS.setFillRGBColor:
        g.fill = String(a[0]);
        break;
      case OPS.setFillColorN:
      case OPS.setFillTransparent:
        g.fill = "";
        break;
      case OPS.setFont:
        g.font = fontName(String(a[0]));
        g.size = Number(a[1]);
        break;
      case OPS.setCharSpacing:
        g.cs = Number(a[0]);
        break;
      case OPS.setWordSpacing:
        g.ws = Number(a[0]);
        break;
      case OPS.setHScale:
        g.hs = Number(a[0]) / 100;
        break;
      case OPS.setTextRise:
        g.rise = Number(a[0]);
        break;
      case OPS.setLeading:
        g.lead = -Number(a[0]);
        break;
      case OPS.beginText:
        tm = [1, 0, 0, 1, 0, 0];
        x = lx = ly = 0;
        break;
      case OPS.setTextMatrix:
        tm = mat((a as unknown[]).length === 1 ? a[0] : a);
        x = lx = ly = 0;
        break;
      case OPS.moveText:
        move(Number(a[0]), Number(a[1]));
        break;
      case OPS.setLeadingMoveText:
        g.lead = Number(a[1]);
        move(Number(a[0]), Number(a[1]));
        break;
      case OPS.nextLine:
        move(0, g.lead);
        break;
      case OPS.showText: {
        const t = mul(g.m, tm);
        const size = Math.abs(g.size) * Math.hypot(t[2], t[3]);
        const math = /math/i.test(g.font);
        const deg = Math.abs((Math.atan2(t[1], t[0]) * 180) / Math.PI) % 90;
        const tilt = Math.min(deg, 90 - deg) > 5;
        for (const q of (a[0] ?? []) as (Glyph | number | null)[]) {
          if (q === null) continue;
          if (typeof q === "number") {
            x -= (q / 1000) * g.size * g.hs;
            continue;
          }
          const w = (q.width / 1000) * g.size * g.hs;
          const p = at(t, x, ly + g.rise);
          const e = at(t, x + w, ly + g.rise);
          for (const c of q.unicode || "\uFFFD") {
            const one = { c, x: Math.min(p[0], e[0]), x1: Math.max(p[0], e[0]), y: p[1], size, color: g.fill, math: math || lost(c) };
            out.chars.push(one);
            if (tilt) slant.add(one);
          }
          x += w + (g.cs + (q.isSpace ? g.ws : 0)) * g.hs;
        }
        break;
      }
      case OPS.constructPath: {
        const op = Number(a[0]);
        const list = boxes((a[1] as unknown[])?.[0] as ArrayLike<number>, g.m);
        for (const { odd, ...b } of list) {
          const thin = Math.min(b.x1 - b.x0, b.y1 - b.y0) < 1.6;
          if (STROKE.has(op) || (FILL.has(op) && !/^#f{6}$/i.test(g.fill))) out.draws.push({ ...b, odd, fill: FILL.has(op) ? g.fill : "" });
          if (STROKE.has(op) && !thin) {
            // 描边的框拆成四条线
            const { x0, y0, x1, y1 } = b;
            out.lines.push({ x0, y0, x1, y1: y0 }, { x0, y0: y1, x1, y1 }, { x0, y0, x1: x0, y1 }, { x0: x1, y0, x1, y1 });
          } else if (thin && (STROKE.has(op) || FILL.has(op))) out.lines.push(b);
          else if (FILL.has(op) && g.fill) out.fills.push({ ...b, color: g.fill });
        }
        break;
      }
      case OPS.paintImageXObject:
      case OPS.paintInlineImageXObject:
      case OPS.paintImageMaskXObject:
        out.imgs.push(boxOf([at(g.m, 0, 0), at(g.m, 1, 0), at(g.m, 0, 1), at(g.m, 1, 1)]));
        break;
    }
  });
  // 整页大半都是斜的，那是扫歪了，不是水印
  if (slant.size && slant.size < out.chars.length * 0.4) out.chars = out.chars.filter((c) => !slant.has(c));
  return out;
}
