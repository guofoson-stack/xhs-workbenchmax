"use client";
import { api } from "@/lib/api";
import { snap, type Out } from "@/lib/draw/stage";
import type { Kit, NoteFull } from "@/lib/factoryTypes";
import { fileUrl } from "@/lib/ticketTypes";
import type { FlowApi } from "./bridge";

/** 出图：导出、提交、打包 */

/** 导出一张。i 为 -1 是首图 */
export async function render(flow: FlowApi, i: number, o: Out): Promise<Blob> {
  const [html, extra] = [await flow.html(i), await flow.extra()];
  return snap(html, extra, o);
}
export const ext = (o: Out) => (o.type === "PNG" ? "png" : "jpg");

/** 把成品一张一张存到主机上 */
export async function saveFinal(id: string, flow: FlowApi, o: Out, tell: (n: number, all: number) => void) {
  const all = flow.count() + 1;
  for (let i = 0; i < all; i++) {
    tell(i + 1, all);
    const f = new FormData();
    f.set("kind", "final");
    f.set("i", String(i));
    f.set("file", new File([await render(flow, i - 1, o)], `${i}.${ext(o)}`));
    await api(`/api/wb/notes/${id}/images`, { form: f });
  }
}

/* 今日里的小图：改完停一会儿，在后台换掉。画过什么记在浏览器里，没变就不重画 */
const KEY = "wb-thumb:";
const hash = (s: string) => {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return String(h);
};
const busy = new Set<string>();
export async function saveThumb(id: string, flow: FlowApi) {
  const sig = hash(flow.sig());
  if (busy.has(id) || flow.busy() || localStorage.getItem(KEY + id) === sig) return;
  busy.add(id);
  try {
    const o: Out = { type: "JPG", quality: "标准", w: 360 };
    const f = new FormData();
    f.set("kind", "thumb");
    f.set("cover", new File([await render(flow, -1, o)], "c.jpg"));
    if (flow.count()) f.set("inner", new File([await render(flow, 0, o)], "i.jpg"));
    await api(`/api/wb/notes/${id}/images`, { form: f });
    localStorage.setItem(KEY + id, sig);
  } catch {
    // 小图没换成不影响做笔记，下次改动时再试
  } finally {
    busy.delete(id);
  }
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
  const { default: Zip } = await import("jszip");
  const zip = new Zip();
  for (const [i, p] of note.images.entries()) {
    const r = await fetch(fileUrl(p));
    if (!r.ok) throw new Error(`第 ${i + 1} 张图没有读到，再点一次`);
    zip.file(`${String(i + 1).padStart(2, "0")}${i ? "" : "-首图"}.${p.split(".").pop()}`, await r.arrayBuffer());
  }
  zip.file("标题和正文.txt", "\ufeff" + `${note.title}\r\n\r\n${copyBody(note).replace(/\n/g, "\r\n")}`);
  download(await zip.generateAsync({ type: "blob" }), `${safeName((note.title ?? "").includes(note.ex) ? note.title! : `${note.ex} ${note.title ?? ""}`)}.zip`);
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

/* 格式和质量：每个人在自己电脑上记住上次选的，没选过就按设置里的来 */
const OUT = "wb-out";
export function outOf(kit: Kit): Out {
  try {
    const o = JSON.parse(localStorage.getItem(OUT) ?? "");
    if (/^(PNG|JPG)$/.test(o.type) && /^(高|标准)$/.test(o.quality)) return o;
  } catch {}
  return { type: kit.set.type, quality: kit.set.quality };
}
export const setOut = (o: Out) => {
  try {
    localStorage.setItem(OUT, JSON.stringify({ type: o.type, quality: o.quality }));
  } catch {}
};
