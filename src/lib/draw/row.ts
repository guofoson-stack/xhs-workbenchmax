"use client";
import { api } from "@/lib/api";
import type { Row } from "@/lib/factoryTypes";
import type { PieceRow } from "@/lib/sourceTypes";
import { toBlocks, toFact } from "./blocks";
import type { Ctx } from "./chrome";
import type { Mode, Sty } from "./meta";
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
  mode: Mode;
  title: string;
  ctx: Ctx;
}
let line: Promise<unknown> = Promise.resolve();
export async function drawRow(row: Pick<Row, "src" | "rev">, o: RowAsk): Promise<Drawn> {
  const rows = (await piecesOf(row)).filter((r) => r.n >= o.a && r.n < o.stop);
  const { sty, mode, title, ctx } = o;
  const p = line.then(() => draw({ sty, lay: "B", top: "", mode, title, ctx, ...(mode === "F" ? { blocks: toBlocks(rows) } : { facts: rows.map((r) => toFact(r)).filter((x) => x !== null) }) }));
  line = p.catch(() => {});
  return p;
}
