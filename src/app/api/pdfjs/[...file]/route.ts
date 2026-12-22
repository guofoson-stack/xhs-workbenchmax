import fs from "node:fs/promises";
import path from "node:path";

/** 浏览器拆 PDF 要用的后台脚本、中文字符映射和字体，直接从依赖包里读，不用另外放一份 */
const ALLOW = /^(legacy\/build\/pdf(\.worker)?\.min\.mjs|cmaps\/[\w-]+\.bcmap|standard_fonts\/[\w-]+\.(pfb|ttf)|wasm\/[\w-]+\.(wasm|js)|iccs\/[\w-]+\.icc)$/;
const MIME: Record<string, string> = { mjs: "text/javascript", js: "text/javascript", wasm: "application/wasm" };

export async function GET(_req: Request, ctx: { params: Promise<{ file: string[] }> }) {
  const file = (await ctx.params).file.join("/");
  if (!ALLOW.test(file)) return new Response("没有这个文件", { status: 404 });
  try {
    const buf = await fs.readFile(path.join(/*turbopackIgnore: true*/ process.cwd(), "node_modules", "pdfjs-dist", file));
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": MIME[file.split(".").pop()!] ?? "application/octet-stream", "Cache-Control": "private, max-age=86400" } });
  } catch {
    return new Response("没有这个文件", { status: 404 });
  }
}
