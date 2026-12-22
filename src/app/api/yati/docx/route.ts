import JSZip from "jszip";
import { NextResponse } from "next/server";
import { HttpError, errorResponse, requireUser } from "@/lib/session";

const ENTITY: Record<string, string> = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" };
const plain = (s: string) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(lt|gt|quot|apos|amp));/gi, (_, h, d, n) => (n ? ENTITY[n] : String.fromCodePoint(h ? parseInt(h, 16) : Number(d))));

/** 读 Word 里的文字，一段一行 */
export async function POST(req: Request) {
  try {
    await requireUser();
    const file = (await req.formData()).get("file");
    if (!(file instanceof File) || !file.size) throw new HttpError(400, "没收到文件");
    const xml = await JSZip.loadAsync(await file.arrayBuffer()).then(
      (z) => z.file("word/document.xml")?.async("string"),
      () => undefined,
    );
    if (!xml) throw new HttpError(400, "这个 Word 文件打不开，另存为 PDF 再传");
    const lines = xml.split(/<\/w:p>/).flatMap((p) =>
      [...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:(tab|br|cr)(?: [^>]*)?\/>/g)]
        .map((m) => (m[2] === "tab" ? "  " : m[2] ? "\n" : plain(m[1])))
        .join("")
        .split("\n"),
    );
    return NextResponse.json({ lines: lines.map((t) => t.trim()).filter(Boolean) });
  } catch (e) {
    return errorResponse(e);
  }
}
