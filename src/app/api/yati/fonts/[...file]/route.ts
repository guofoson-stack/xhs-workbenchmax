import { connection } from "next/server";
import { fontCss, fontFile } from "@/lib/yatiFonts";

export async function GET(_req: Request, ctx: { params: Promise<{ file: string[] }> }) {
  await connection();
  const [dir, file] = (await ctx.params).file;
  if (dir === "fonts.css") return new Response(fontCss(), { headers: { "Content-Type": "text/css; charset=utf-8", "Cache-Control": "private, no-cache" } });
  const buf = await fontFile(dir, file ?? "");
  if (!buf) return new Response("没有这个字体", { status: 404 });
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": "font/woff2", "Cache-Control": "private, max-age=2592000" } });
}
