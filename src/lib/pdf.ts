"use client";

/** 次图统一 3:4，资料页等比放进去，四周留白，发到小红书不会被裁 */
const W = 1242;
const H = 1656;

export interface PdfPage {
  file: File;
  label: string;
  text: string;
}

export const load = async () => {
  // legacy 版兼容旧一点的浏览器；用到时才加载
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/api/pdfjs/legacy/build/pdf.worker.min.mjs";
  return pdfjs;
};

/** 画到 3:4 的白底上，导出 JPG */
async function toJpg(canvas: HTMLCanvasElement, name: string) {
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.92));
  if (!blob) throw new Error("这一页转不成图片");
  return new File([blob], name + ".jpg", { type: "image/jpeg" });
}

export async function loadPdf(file: File) {
  const pdfjs = await load();
  const data = new Uint8Array(await file.arrayBuffer());
  const base = new URL("/api/pdfjs/", location.href).href;
  const task = pdfjs.getDocument({ data, cMapUrl: base + "cmaps/", standardFontDataUrl: base + "standard_fonts/", wasmUrl: base + "wasm/", iccUrl: base + "iccs/", fontExtraProperties: true });
  const doc = await task.promise.catch((e: Error) => {
    throw new Error(e.name === "PasswordException" ? "这个 PDF 有密码，去掉密码再导入" : "打不开这个 PDF，可能文件坏了");
  });
  return { pdfjs, doc, task };
}

/** 打开 PDF，返回页数和逐页转图的方法。全在浏览器里做，文件不会传到别处 */
export async function openPdf(file: File) {
  const { doc, task } = await loadPdf(file);
  return {
    count: doc.numPages,
    async page(n: number): Promise<PdfPage> {
      const page = await doc.getPage(n);
      const one = page.getViewport({ scale: 1 });
      const scale = Math.min(W / one.width, H / one.height);
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const viewport = page.getViewport({ scale, offsetX: (W - one.width * scale) / 2, offsetY: (H - one.height * scale) / 2 });
      await page.render({ canvas, viewport, background: "#ffffff" }).promise;
      const items = (await page.getTextContent()).items.flatMap((x) => ("str" in x && x.str.trim() ? [{ s: x.str.trim(), size: Math.hypot(x.transform[2], x.transform[3]), y: x.transform[5] }] : []));
      // 页名：取字号最大的那一行
      const big = items.reduce<(typeof items)[number] | null>((a, b) => (b.size > (a?.size ?? 0) + 0.5 ? b : a), null);
      const label = big ? items.filter((x) => Math.abs(x.y - big.y) < big.size / 2 && Math.abs(x.size - big.size) < 0.5).map((x) => x.s).join("") : "";
      const out = { file: await toJpg(canvas, `p${n}`), label: [...label].slice(0, 20).join(""), text: items.map((x) => x.s).join(" ") };
      page.cleanup();
      return out;
    },
    close: () => task.destroy(),
  };
}
