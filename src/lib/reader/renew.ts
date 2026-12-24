"use client";
import { api } from "@/lib/api";
import type { SourceDetail } from "@/lib/sourceTypes";
import { fileUrl } from "@/lib/ticketTypes";
import { reread } from "./again";
import { openEye } from "./eye";
import type { Pic } from "./ocr";
import { uploadPdf } from "./upload";

/** 截图存的时候放大了 4 倍，认字用 2.4 倍就够，再大只会更慢 */
const SMALL = 2.4 / 4;
const WIDEST = 1750;

/** 取一张存着的图。图不在了返回空的，那一段就照旧 */
async function picOf(path: string, scale: number): Promise<{ pic: Pic; z: number } | null> {
  const r = await fetch(fileUrl(path));
  if (!r.ok) return null;
  const img = await createImageBitmap(await r.blob());
  const z = Math.min(scale, WIDEST / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * z));
  c.height = Math.max(1, Math.round(img.height * z));
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.imageSmoothingQuality = "high";
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  const pic = { data: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
  c.width = 0;
  return { pic, z };
}

/** 以前传的资料换成新读法，不用再找文件。留着原文件的重读原文件；没留的，用存着的文字和图重读，手动改过的字也留着 */
export async function renew(id: string, say: (s: string) => void): Promise<{ id: string }> {
  say("正在打开");
  const { source: s, pages, pieces } = await api<SourceDetail>(`/api/sources/${id}`);
  if (!s.stale) return { id };
  if (s.file && !pieces.some((p) => p.edited)) {
    const r = await fetch(fileUrl(s.file));
    if (r.ok) {
      const made = await uploadPdf(new File([await r.blob()], `${s.name}.pdf`, { type: "application/pdf" }), s.name, say, () => false);
      if (s.status === "ok") await api(`/api/sources/${made.id}`, { method: "PATCH", json: { status: "ok" } });
      return { id: made.id };
    }
  }
  const got = await reread(
    { pages, pieces, blank: s.blank, missing: s.missing, total: s.total },
    {
      eye: async (pic, worth) => (await openEye())(pic, worth),
      shot: async (path) => (await picOf(path, SMALL))?.pic ?? null,
      page: async (n) => {
        const p = pages.find((x) => x.page === n);
        const g = p && (await picOf(p.path, 1));
        return g ? { pic: g.pic, z: g.pic.w / p.w } : null;
      },
      say: (n, all) => say(`正在看图认字，第 ${n} / ${all} 张`),
    },
  );
  say("正在保存");
  return api<{ id: string }>(`/api/sources/${id}/again`, { json: { ...got, ocr: [...new Set([...s.ocr, ...got.ocr])] } });
}
