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
  sty: Sty;
  /** 平板样式的顶部，不给就是小笔栏 */
  top?: Top;
  mode: Mode;
  title: string;
  ctx: Ctx;
}
let line: Promise<unknown> = Promise.resolve();
export async function drawRow(row: Pick<Row, "src" | "rev">, o: RowAsk): Promise<Drawn> {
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
  return p;
}
