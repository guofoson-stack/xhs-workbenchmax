"use client";
import { api } from "@/lib/api";
import { loadPdf } from "@/lib/pdf";
import { PIC, paperLines } from "./again";
import { read, type Shot } from "./blocks";
import { openEye } from "./eye";
import { look, type Draw, type Eye } from "./look";
import { scan, type Scan } from "./scan";

/** 整页图的宽度，和次图一样宽 */
const PAGE_W = 1242;
/** 截图和公式放大几倍 */
const SHOT = 4;
const MAX_PAGES = 400;

export class Stopped extends Error {}

const blobOf = (c: HTMLCanvasElement, type: string) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("这一页转不成图片"))), type, 0.86));

/** 去掉四周的空白 */
function trim(c: HTMLCanvasElement) {
  const { width: w, height: h } = c;
  const d = c.getContext("2d")!.getImageData(0, 0, w, h).data;
  let [x0, y0, x1, y1] = [w, h, -1, -1];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i] < 238 || d[i + 1] < 238 || d[i + 2] < 238) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    }
  if (x1 < 0) return c;
  const pad = 6;
  [x0, y0, x1, y1] = [Math.max(0, x0 - pad), Math.max(0, y0 - pad), Math.min(w - 1, x1 + pad), Math.min(h - 1, y1 + pad)];
  return cut(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
}
function cut(from: HTMLCanvasElement, x: number, y: number, w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(from, -x, -y);
  return c;
}

/** 一份文件只读一次、只认一次：先看是哪类资料，再收进来，用的是同一份结果 */
const looked = new WeakMap<File, Awaited<ReturnType<typeof look>>>();

type Opened = Awaited<ReturnType<typeof loadPdf>>;
/** 把每页的字、线、图读出来。贴成图的文字、扫描的页、读出来是乱码的页，看图认字补上 */
async function scans({ pdfjs, doc }: Opened, file: File, say: (s: string) => void, halt: () => void) {
  const had = looked.get(file);
  if (had) return had;
  if (doc.numPages > MAX_PAGES) throw new Error(`这份有 ${doc.numPages} 页，一份最多 ${MAX_PAGES} 页，拆开再传`);
  const pages: Scan[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    halt();
    say(`正在读第 ${n} / ${doc.numPages} 页`);
    const page = await doc.getPage(n);
    const ops = await page.getOperatorList();
    const fonts = new Map<string, string>();
    for (const [i, fn] of ops.fnArray.entries()) if (fn === pdfjs.OPS.setFont) fonts.set(String(ops.argsArray[i][0]), "");
    for (const f of fonts.keys()) fonts.set(f, await new Promise<string>((ok) => (f.startsWith("g_") ? page.commonObjs : page.objs).get(f, (x: { name?: string } | null) => ok(x?.name ?? ""))));
    pages.push(scan(ops, pdfjs.OPS as unknown as Record<string, number>, page.getViewport({ scale: 1 }), (f) => fonts.get(f) ?? ""));
  }
  let fault: Error | null = null;
  const eye: Eye = async (pic, worth) => {
    halt();
    if (fault) return [];
    try {
      return await (await openEye())(pic, worth);
    } catch (e) {
      fault = e as Error;
      return [];
    }
  };
  const draw: Draw = async (n, b) => {
    const page = await doc.getPage(n);
    const [w, h] = [b.x1 - b.x0, b.y1 - b.y0];
    const z = Math.min(2.4, 1750 / Math.max(w, h));
    const viewport = page.getViewport({ scale: z, offsetX: -b.x0 * z, offsetY: -b.y0 * z });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * z));
    canvas.height = Math.max(1, Math.round(h * z));
    await page.render({ canvas, viewport, background: "#ffffff" }).promise;
    const g = canvas.getContext("2d", { willReadFrequently: true })!;
    const pic = { data: g.getImageData(0, 0, canvas.width, canvas.height).data, w: canvas.width, h: canvas.height };
    canvas.width = 0;
    return { pic, z };
  };
  const r = await look(pages, draw, eye, (n) => say(`第 ${n} / ${doc.numPages} 页有图，正在看图认字，一页大约几秒到十几秒`));
  halt();
  if (!r.pages.some((p) => p.chars.some((c) => c.c.trim()))) throw fault ?? new Error("这份整页都是图，看图也没认出字来。换一份清楚一点的");
  if (r.failed.length > pages.length / 2) throw fault ?? new Error("这份的字体做过处理，读出来是乱码，看图也没认出来。换一份 PDF");
  if (!fault) looked.set(file, r);
  return r;
}

/**
 * 一份 PDF 读成一行行的文字，用来看是哪类资料、认卷子。
 * 读法只有这一套：和收进内容库是同一次读出来的结果，再用素材库认卷子的同一个办法变成一行行，所以从哪里传结果都一样
 */
export async function pdfLines(file: File, say: (s: string) => void): Promise<string[]> {
  const pdf = await loadPdf(file);
  try {
    const { pages } = await scans(pdf, file, say, () => {});
    return paperLines(read(pages).pieces.map((p) => ({ t: p.t, body: p, off: !!p.off })), PIC);
  } finally {
    void pdf.task.destroy();
  }
}

/** 文件指纹：认是不是同一个文件。局域网里用的是 http，浏览器自带的加密用不了，所以自己算 */
async function hashOf(file: File) {
  const b = new Uint8Array(await file.arrayBuffer());
  let [x, y] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < b.length; i++) {
    x = Math.imul(x ^ b[i], 2654435761);
    y = Math.imul(y ^ b[i], 1597334677);
  }
  return `${b.length}-${(x >>> 0).toString(36)}${(y >>> 0).toString(36)}`;
}

/** 读一份 PDF 并存进内容库。读文字、认图、拆段都在这台电脑的浏览器里做，不联网 */
export async function uploadPdf(file: File, name: string, say: (s: string) => void, stopped: () => boolean, more: Record<string, unknown> = {}): Promise<{ id: string; name: string; existed: boolean; again?: boolean; kept?: boolean }> {
  const pdf = await loadPdf(file);
  const { doc, task } = pdf;
  const halt = () => {
    if (stopped()) throw new Stopped();
  };
  let id = "";
  let done = false;
  try {
    const hash = await hashOf(file);
    const { old } = await api<{ old: { id: string; name: string; existed: boolean } | null }>(`/api/sources?${new URLSearchParams({ hash, name, pages: String(doc.numPages) })}`);
    if (old) return old;
    const { pages, ocr } = await scans(pdf, file, say, halt);
    const r = read(pages);
    say("正在保存");
    const made = await api<{ id: string; name: string; existed: boolean; again?: boolean; kept?: boolean }>("/api/sources", { json: { name, kind: r.kind, pages: pages.length, total: r.total, missing: r.missing, blank: r.blank, ocr, hash, pieces: r.pieces, ...more } });
    if (made.existed) return made;
    id = made.id;
    const shots: { n: number; i: number; at: Shot }[] = r.pieces.flatMap((p, n) => (p.im ?? []).map((at, i) => ({ n, i, at })));
    for (let n = 1; n <= pages.length; n++) {
      halt();
      say(`正在存第 ${n} / ${pages.length} 页`);
      const page = await doc.getPage(n);
      const { w, h } = pages[n - 1];
      const mine = shots.filter((s) => s.at.page === n);
      const draw = async (scale: number) => {
        const canvas = document.createElement("canvas");
        const viewport = page.getViewport({ scale });
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        await page.render({ canvas, viewport, background: "#ffffff" }).promise;
        return canvas;
      };
      const form = new FormData();
      form.append("no", String(n));
      form.append("w", String(w));
      form.append("h", String(h));
      form.append("page", await blobOf(await draw(PAGE_W / w), "image/jpeg"), "page.jpg");
      if (mine.length) {
        const big = await draw(SHOT);
        for (const s of mine) {
          const { x0, y0, x1, y1 } = s.at;
          const c = cut(big, x0 * SHOT, y0 * SHOT, (x1 - x0) * SHOT, (y1 - y0) * SHOT);
          form.append(`shot_${s.n}_${s.i}`, await blobOf(r.pieces[s.n].t === "img" ? trim(c) : c, "image/png"), "shot.png");
        }
        big.width = 0;
      }
      await api(`/api/sources/${id}/pages`, { form });
      page.cleanup();
    }
    halt();
    // 原文件留一份，留不下也不影响用
    const keep = new FormData();
    keep.append("file", file, "file.pdf");
    await api(`/api/sources/${id}`, { method: "PUT", form: keep }).catch(() => {});
    await api(`/api/sources/${id}`, { method: "PATCH", json: { status: "ready" } });
    done = true;
    return made;
  } finally {
    void task.destroy();
    // 没传完的不留下
    if (id && !done) await api(`/api/sources/${id}`, { method: "DELETE" }).catch(() => {});
  }
}
