import fs from "node:fs/promises";
import path from "node:path";
import { COVER_DIR } from "@/lib/db";

const MIME: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", pdf: "application/pdf" };

/** 查看入库笔记的原封面（存在 data/covers 里） */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams.get("path") ?? "";
  const file = path.resolve(/*turbopackIgnore: true*/ COVER_DIR, p);
  if (!p || !file.startsWith(path.resolve(COVER_DIR) + path.sep)) return new Response("路径不对", { status: 400 });
  try {
    // 文件没变就不再发一遍：浏览器每次来问，拿大小和修改时间对一下。做图那一步有几十张图，不这样每次打开都要重下
    const st = await fs.stat(file);
    const tag = `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`;
    const ext = path.extname(file).slice(1).toLowerCase();
    const headers = { "Content-Type": MIME[ext] ?? "application/octet-stream", "Cache-Control": "private, no-cache", ETag: tag };
    if (req.headers.get("if-none-match") === tag) return new Response(null, { status: 304, headers });
    return new Response(new Uint8Array(await fs.readFile(file)), { headers });
  } catch {
    return new Response("找不到图片", { status: 404 });
  }
}
