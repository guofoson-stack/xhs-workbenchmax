"use client";

const load = async () => {
  // legacy 版兼容旧一点的浏览器；用到时才加载
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/api/pdfjs/legacy/build/pdf.worker.min.mjs";
  return pdfjs;
};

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
