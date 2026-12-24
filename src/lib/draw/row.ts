"use client";
import { api } from "@/lib/api";
import type { Row } from "@/lib/factoryTypes";
import type { PieceRow } from "@/lib/sourceTypes";
import { toBlocks, toFact } from "./blocks";
import type { Ctx } from "./chrome";
import { canTop, type Mode, type Sty, type Top } from "./meta";
import { draw, type Drawn } from "./page";

/** 一份资料从第几段起排成一张知识点。排一次要占用同一个台子，所以一张一张来 */

const store = new Map<string, Promise<PieceRow[]>>();
function piecesOf(row: Pick<Row, "src" | "rev">): Promise<PieceRow[]> {
  const k = row.src + "|" + row.rev;
  const old = store.get(k);
  if (old) return old;
  for (const x of store.keys()) if (x.startsWith(row.src + "|")) store.delete(x);
  const p = api<{ pieces: PieceRow[] }>("/api/wb/pieces?src=" + encodeURIComponent(row.src)).then((j) => j.pieces);
  p.catch(() => store.delete(k));
  store.set(k, p);
  return p;
}
export interface RowAsk {
  a: number;
  /** 后面那张图从哪里开始，这张排到那里就停 */
  stop: number;
  /** 分张时这一段原定到哪里为止。只用来算有多少字没放上图，不影响怎么排 */
  end?: number;
  sty: Sty;
  /** 平板样式的顶部，不给就是小笔栏 */
  top?: Top;
  mode: Mode;
  title: string;
  ctx: Ctx;
}
/** 这一段一共多少字，其中多少没放上图，头一处没放上的是什么 */
export interface Lost {
  all: number;
  gone: number;
  first: string;
}
export type DrawnRow = Drawn & { lost: Lost };
const sizeOf = (r: PieceRow) => (r.body.s || "").length + (r.body.g || []).flat().join("").length;
/** rows 是这张图能用的那些段，to 是这一段原定到哪里，used 是真放上去的。大标题、题目不算 */
function lostOf(rows: PieceRow[], to: number, used: number[]): Lost {
  const on = new Set(used.map(Math.floor));
  const out: Lost = { all: 0, gone: 0, first: "" };
  for (const r of rows) {
    if (r.n >= Math.floor(to) || r.off || r.t === "h0" || r.t === "q") continue;
    const n = sizeOf(r);
    out.all += n;
    if (on.has(r.n)) continue;
    out.gone += n;
    out.first ||= (r.body.s || (r.t === "img" ? "一张图" : "一张表")).slice(0, 16);
  }
  return out;
}
let line: Promise<unknown> = Promise.resolve();
export async function drawRow(row: Pick<Row, "src" | "rev">, o: RowAsk): Promise<DrawnRow> {
  // 起点带小数的，是从一张长表的中间起：12.008 是第 12 段那张表的第 8 行。表头照样带上
  const [n0, n1] = [Math.floor(o.a), Number.isFinite(o.stop) ? Math.floor(o.stop) : Infinity];
  const [r0, r1] = [Math.round((o.a - n0) * 1000), Number.isFinite(o.stop) ? Math.round((o.stop - n1) * 1000) : 0];
  const rows = (await piecesOf(row))
    .filter((r) => r.n >= n0 && (r.n < n1 || (r1 > 0 && r.n === n1)))
    .map((r) => {
      const g = r.body.g;
      const [from, to] = [r.n === n0 ? r0 : 0, r.n === n1 && r1 ? r1 : Infinity];
      if (!g || (!from && to === Infinity)) return r;
      return { ...r, body: { ...r.body, g: [...(from ? [g[0]] : []), ...g.slice(from, to)] } };
    });
  const { sty, mode, title, ctx } = o;
  const top = canTop(sty) ? (o.top ?? "") : "";
  const p = line.then(() => draw({ sty, lay: "B", top, mode, title, ctx, ...(mode === "F" ? { blocks: toBlocks(rows) } : { facts: rows.map((r) => toFact(r)).filter((x) => x !== null) }) }));
  line = p.catch(() => {});
  const d = await p;
  return { ...d, lost: mode === "F" ? lostOf(rows, Math.min(o.stop, o.end ?? Infinity), d.used) : { all: 0, gone: 0, first: "" } };
}
