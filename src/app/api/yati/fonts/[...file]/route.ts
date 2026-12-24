import { createHash } from "node:crypto";
import { connection } from "next/server";
import { fontCss, fontFile } from "@/lib/yatiFonts";

export async function GET(req: Request, ctx: { params: Promise<{ file: string[] }> }) {
  await connection();
  const [dir, file] = (await ctx.params).file;
  if (dir === "fonts.css") {
    // 字体表有 0.8 MB，装了新字体才会变。浏览器每次来问，没变就不再发一遍
    const css = fontCss();
    const tag = `"${createHash("sha1").update(css).digest("base64url")}"`;
    const headers = { "Content-Type": "text/css; charset=utf-8", "Cache-Control": "private, no-cache", ETag: tag };
    if (req.headers.get("if-none-match") === tag) return new Response(null, { status: 304, headers });
    return new Response(css, { headers });
  }
  const buf = await fontFile(dir, file ?? "");
  if (!buf) return new Response("没有这个字体", { status: 404 });
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": "font/woff2", "Cache-Control": "private, max-age=2592000" } });
}
