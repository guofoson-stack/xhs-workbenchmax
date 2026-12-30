"use client";
import type { Eye } from "./look";
import { see, type Net } from "./ocr";

interface Ort {
  env: { wasm: { wasmPaths: string; numThreads: number; proxy: boolean } };
  Tensor: new (type: "float32", data: Float32Array, dims: number[]) => unknown;
  InferenceSession: { create(model: Uint8Array, o: object): Promise<{ inputNames: string[]; outputNames: string[]; run(feeds: Record<string, unknown>): Promise<Record<string, { data: unknown; dims: readonly number[] }>> }> };
}

let ready: Promise<Eye> | null = null;
/** 准备好认字的模型，一共 35 MB 左右，第一次用到才从工作台读。没装上就报错 */
export function openEye(): Promise<Eye> {
  return (ready ??= (async () => {
    const base = new URL("/api/ocr/", location.href).href;
    const file = async (name: string) => {
      const r = await fetch(base + name);
      if (!r.ok) throw new Error("看图认字的组件没装上，请管理员在“设置”中点“重新启动”，会自动再装");
      return r;
    };
    const [det, rec, words] = await Promise.all([file("det.ort").then((r) => r.arrayBuffer()), file("rec.onnx").then((r) => r.arrayBuffer()), file("dict.txt").then((r) => r.text()), file("ort.wasm.min.mjs")]);
    const ort = (await import(/* turbopackIgnore: true */ /* webpackIgnore: true */ base + "ort.wasm.min.mjs")) as Ort;
    ort.env.wasm.wasmPaths = base;
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = true; // 放到后台算，页面不会卡住
    const net = async (model: ArrayBuffer): Promise<Net> => {
      const s = await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ["wasm"], logSeverityLevel: 3 });
      return { run: async (d, dims) => (await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", d, dims) }))[s.outputNames[0]] };
    };
    const [d, r] = [await net(det), await net(rec)];
    const dict = words.replace(/\r/g, "").replace(/\n$/, "").split("\n");
    const eye: Eye = (pic, worth) => see(pic, d, r, dict, worth);
    return eye;
  })().catch((e) => {
    ready = null; // 下次再试
    throw e;
  }));
}
