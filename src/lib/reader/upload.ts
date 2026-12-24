"use client";
import { api } from "@/lib/api";
import { loadPdf } from "@/lib/pdf";
import { read, type Shot } from "./blocks";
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

/** 读一份 PDF 并存进内容库。读文字、拆段都在这台电脑的浏览器里做，不用 AI */
export async function uploadPdf(file: File, name: string, say: (s: string) => void, stopped: () => boolean, more: Record<string, string> = {}): Promise<{ id: string; name: string; existed: boolean }> {
  const { pdfjs, doc, task } = await loadPdf(file);
  const halt = () => {
    if (stopped()) throw new Stopped();
  };
  let id = "";
  let done = false;
  try {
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
    if (!pages.some((p) => p.chars.some((c) => c.c.trim()))) throw new Error("这份是扫描件，整页都是图，读不到文字。换一份能选中文字的 PDF");
    const r = read(pages);
    say("正在保存");
    const made = await api<{ id: string; name: string; existed: boolean }>("/api/sources", { json: { name, kind: r.kind, pages: pages.length, total: r.total, missing: r.missing, blank: r.blank, pieces: r.pieces, ...more } });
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
    await api(`/api/sources/${id}`, { method: "PATCH", json: { status: "ready" } });
    done = true;
    return made;
  } finally {
    void task.destroy();
    // 没传完的不留下
    if (id && !done) await api(`/api/sources/${id}`, { method: "DELETE" }).catch(() => {});
  }
}
