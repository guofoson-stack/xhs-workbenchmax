import fs from "node:fs/promises";
import path from "node:path";

/** 看图认字要用的程序和模型，直接从依赖包里读。认字在浏览器里跑，不联网 */
const ORT = ["onnxruntime-web", "dist"];
const MODEL = ["pdfmarkdown-ppocrv5-models"];
const FILES: Record<string, [string[], string]> = {
  "ort.wasm.min.mjs": [[...ORT, "ort.wasm.min.mjs"], "text/javascript"],
  "ort-wasm-simd-threaded.mjs": [[...ORT, "ort-wasm-simd-threaded.mjs"], "text/javascript"],
  "ort-wasm-simd-threaded.wasm": [[...ORT, "ort-wasm-simd-threaded.wasm"], "application/wasm"],
  "det.ort": [[...MODEL, "detection", "PP-OCRv5_mobile_det_infer.ort"], "application/octet-stream"],
  "rec.onnx": [[...MODEL, "recognition", "PP-OCRv5_mobile_rec_infer.onnx"], "application/octet-stream"],
  "dict.txt": [[...MODEL, "recognition", "ppocrv5_dict.txt"], "text/plain; charset=utf-8"],
};

export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const f = Object.hasOwn(FILES, file) ? FILES[file] : null;
  if (!f) return new Response("没有这个文件", { status: 404 });
  try {
    const buf = await fs.readFile(path.join(/*turbopackIgnore: true*/ process.cwd(), "node_modules", ...f[0]));
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": f[1], "Cache-Control": "private, max-age=86400" } });
  } catch {
    return new Response("没有这个文件", { status: 404 });
  }
}
