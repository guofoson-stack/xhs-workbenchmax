"use client";
import { api } from "@/lib/api";
import { COVER_H, COVER_W, coverFams, coverHtml, engine } from "@/lib/draw/cover";
import { IMG_H, IMG_W } from "@/lib/draw/meta";
import { FAMS, snap, type Out } from "@/lib/draw/stage";
import type { Kit, NoteFull } from "@/lib/factoryTypes";
import { fileUrl } from "@/lib/ticketTypes";
import { drawImg } from "./asks";

/** 出图：导出、提交、打包 */

/** 自己传的首图：居中裁成 3:4 */
async function crop(path: string, o: Out): Promise<Blob> {
  const im = new Image();
  im.src = fileUrl(path);
  await im.decode().catch(() => {
    throw new Error("自己传的首图打不开了，重新传一张");
  });
  const w = o.w ?? IMG_W;
  const h = Math.round((w * IMG_H) / IMG_W);
  const k = Math.max(w / im.naturalWidth, h / im.naturalHeight);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d")!;
  x.fillStyle = "#fff";
  x.fillRect(0, 0, w, h);
  x.imageSmoothingQuality = "high";
  x.drawImage(im, (w - im.naturalWidth * k) / 2, (h - im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("首图没有导出来，再点一次试试"))), o.type === "PNG" ? "image/png" : "image/jpeg", o.quality === "标准" ? 0.82 : 0.94));
}
/** 导出一张。i 为 -1 是首图 */
export async function render(note: NoteFull, kit: Kit, i: number, o: Out): Promise<Blob> {
  const s = note.spec;
  if (i < 0) {
    if (s.cov.own) return crop(s.cov.own, o);
    const html = await coverHtml(s.cov, note.city);
    return snap(html, coverFams(html), o, COVER_W, COVER_H);
  }
  const list = s.vers[s.v];
  const d = await drawImg(kit, list[i], list, { sty: s.sty, lay: s.lay, top: s.top, ex: note.ex, city: note.city, ed: s.ed[list[i].id] });
  return snap(d.html, FAMS[s.sty], o);
}
const ext = (o: Out) => (o.type === "PNG" ? "png" : "jpg");

/** 把成品一张一张存到主机上 */
export async function saveFinal(note: NoteFull, kit: Kit, o: Out, tell: (n: number, all: number) => void) {
  const all = note.spec.vers[note.spec.v].length + 1;
  for (let i = 0; i < all; i++) {
    tell(i + 1, all);
    const f = new FormData();
    f.set("kind", "final");
    f.set("i", String(i));
    f.set("file", new File([await render(note, kit, i - 1, o)], `${i}.${ext(o)}`));
    await api(`/api/wb/notes/${note.id}/images`, { form: f });
  }
}

/* 今日里的小图：改完停两秒，在后台换掉。离开这一页也会接着做完 */
const last = new Map<string, string>();
const wait = new Map<string, ReturnType<typeof setTimeout>>();
export function thumbLater(note: NoteFull, kit: Kit) {
  const s = note.spec;
  const list = s.vers[s.v];
  const sig = JSON.stringify([s.cov, s.sty, s.top, s.lay, list[0], list[0] && s.ed[list[0].id], note.ex]);
  if (last.get(note.id) === sig || (!last.has(note.id) && note.thumb)) {
    last.set(note.id, sig);
    return;
  }
  clearTimeout(wait.get(note.id));
  wait.set(
    note.id,
    setTimeout(async () => {
      try {
        const o: Out = { type: "JPG", quality: "标准", w: 360 };
        const f = new FormData();
        f.set("kind", "thumb");
        f.set("cover", new File([await render(note, kit, -1, o)], "c.jpg"));
        if (list[0]) f.set("inner", new File([await render(note, kit, 0, o)], "i.jpg"));
        await api(`/api/wb/notes/${note.id}/images`, { form: f });
        last.set(note.id, sig);
      } catch {
        // 小图没换成不影响做笔记，下次改动时再试
      }
    }, 2000),
  );
}

export function download(b: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export const safeName = (s: string) => s.replace(/[\\/:*?"<>|\s]+/g, " ").trim().slice(0, 40) || "笔记";
/** 图片包：按发布顺序编号，再放一份文案 */
export async function pack(note: NoteFull) {
  const { zip } = await engine();
  const files: { name: string; data: Uint8Array }[] = [];
  for (const [i, p] of note.images.entries()) {
    const r = await fetch(fileUrl(p));
    if (!r.ok) throw new Error(`第 ${i + 1} 张图没有读到，再点一次`);
    files.push({ name: `${String(i + 1).padStart(2, "0")}${i ? "" : "-首图"}.${p.split(".").pop()}`, data: new Uint8Array(await r.arrayBuffer()) });
  }
  files.push({ name: "标题和正文.txt", data: new TextEncoder().encode("\ufeff" + `${note.title}\r\n\r\n${copyBody(note).replace(/\n/g, "\r\n")}`) });
  download(zip(files), `${safeName(note.ex)} ${safeName(note.title ?? "")}.zip`);
}
export const copyBody = (n: NoteFull) => [n.body.trim(), n.tags.map((t) => "#" + t).join(" ")].filter(Boolean).join("\n\n");
/** 用局域网地址打开时，浏览器不给直接复制，换老办法 */
export async function copyText(t: string) {
  try {
    await navigator.clipboard.writeText(t);
    return;
  } catch {}
  const a = document.createElement("textarea");
  a.value = t;
  a.style.cssText = "position:fixed;left:0;top:0;opacity:0";
  (document.querySelector("dialog[open]") ?? document.body).append(a);
  a.select();
  const ok = document.execCommand("copy");
  a.remove();
  if (!ok) throw new Error("浏览器没让复制，请手动选中再复制");
}
