"use client";
import { api } from "@/lib/api";
import { toBlocks, toFact } from "@/lib/draw/blocks";
import { drawn } from "@/lib/draw/cache";
import type { Ctx } from "@/lib/draw/chrome";
import { needPhoto, type Lay, type Sty, type Top } from "@/lib/draw/meta";
import type { Ask, Drawn } from "@/lib/draw/page";
import { rowOf } from "@/lib/factoryPick";
import type { Img, Kit, Row } from "@/lib/factoryTypes";
import type { PieceRow } from "@/lib/sourceTypes";
import { fileUrl } from "@/lib/ticketTypes";

/** 一张次图要的东西凑齐：哪几段字、什么样式、图上写什么 */

const store = new Map<string, Promise<PieceRow[]>>();
export function piecesOf(row: Pick<Row, "src" | "rev">): Promise<PieceRow[]> {
  const k = row.src + "|" + row.rev;
  const old = store.get(k);
  if (old) return old;
  for (const x of store.keys()) if (x.startsWith(row.src + "|")) store.delete(x);
  const p = api<{ pieces: PieceRow[] }>("/api/wb/pieces?src=" + encodeURIComponent(row.src)).then((j) => j.pieces);
  p.catch(() => store.delete(k));
  store.set(k, p);
  return p;
}

const SHORT: Record<string, string> = { 公基: "公基", 行测: "行测", 时政: "时政", 其他: "笔记" };
export interface Look {
  sty: Sty;
  lay: Lay;
  top: Top;
  ex: string;
  city: string;
  ed?: Record<string, string>;
}
/** 同一份资料后面那张图从哪里开始，这张排到那里就停，两张图的内容不重 */
const stopOf = (img: Img, list: Img[]) => Math.min(...list.filter((o) => o.id !== img.id && o.src === img.src && (o.mode === img.mode || (o.mode !== "F" && img.mode !== "F")) && o.a > img.a).map((o) => o.a), Infinity);

export function askOf(kit: Pick<Kit, "rows" | "photos">, img: Img, list: Img[], look: Look): { key: string; ask: () => Promise<Ask> } | null {
  const row = rowOf(kit.rows, img);
  if (!row) return null;
  const { sty, lay, top, ed = {} } = look;
  const stop = stopOf(img, list);
  const day = new Date().toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "short" });
  const p = needPhoto(sty) ? kit.photos.filter((x) => x.city === look.city) : [];
  // 一个城市有几张照片，就一张图换一张
  const photo = p[Math.max(0, list.findIndex((o) => o.id === img.id)) % p.length];
  const tabs = ["公基", "行测", "时政", "真题"];
  const at = Math.max(0, tabs.indexOf(SHORT[row.subject]));
  const ctx: Ctx = { ex: ed.X ?? look.ex, city: look.city || "这个城市", tabs, at, day, ...(photo && { photo: { src: fileUrl(photo.path), y: photo.y } }) };
  const title = ed.T ?? row.short;
  const key = JSON.stringify([img.src, row.rev, img.mode, img.a, stop, sty, img.mode === "F" ? lay : "", top, title, ctx, ed]);
  return {
    key,
    ask: async () => {
      const rows = (await piecesOf(row)).filter((r) => r.n >= img.a && r.n < stop);
      return { sty, lay, top, mode: img.mode, title, ctx, ...(img.mode === "F" ? { blocks: toBlocks(rows, ed) } : { facts: rows.map((r) => toFact(r, ed)).filter((x) => x !== null) }) };
    },
  };
}
export const drawImg = (kit: Pick<Kit, "rows" | "photos">, img: Img, list: Img[], look: Look): Promise<Drawn> => {
  const a = askOf(kit, img, list, look);
  return a ? drawn(a.key, a.ask) : Promise.reject(new Error("有一张图用的资料被删掉了，换一段内容"));
};
