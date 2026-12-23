"use client";
import type { CoverSpec2 } from "@/lib/factoryTypes";
import { sheet, startFonts } from "./stage";

/** 首图：款式在 public/yati/covers.js 里，这里只负责把字填进去 */
interface Covers {
  mkCover: (tpl: number, pal: number, x: { big: string; small: string; key: string }) => unknown;
  coverHtml: (c: unknown) => string;
}
interface Engine {
  fonts: (text: string, fam: string[]) => Promise<void>;
  zip: (f: { name: string; data: Uint8Array }[]) => Blob;
}
const load = <T>(u: string) => import(/* webpackIgnore: true */ /* turbopackIgnore: true */ u) as Promise<T>;
let mod: Promise<[Covers, Engine]> | null = null;
const mods = () =>
  (mod ??= Promise.all([load<Covers>("/yati/covers.js"), load<Engine>("/yati/engine.js")]).catch((e) => {
    mod = null;
    throw e;
  }));
export const engine = async () => (await mods())[1];

export const COVER_W = 1080;
export const COVER_H = 1440;
const FAM = ["WB Serif", "WB Sans", "WB Kai", "WB Kuaile", "WB Huangyou"];
export const coverFams = (html: string) => [...new Set(html.match(/WB \w+/g) ?? ["WB Sans"])];

const done = new Map<string, string>();
/** 城市名会标成重点色 */
export const coverKey = (c: CoverSpec2, city: string) => JSON.stringify([c.i, c.pal, c.big, c.small, city]);
export const coverPeek = (k: string) => done.get(k) ?? null;
export async function coverHtml(c: CoverSpec2, city: string): Promise<string> {
  const k = coverKey(c, city);
  const old = done.get(k);
  if (old) return old;
  const [[m, e]] = await Promise.all([mods(), sheet(), startFonts()]);
  await e.fonts(c.big + c.small, FAM.map((f) => `'${f}'`));
  const html = m.coverHtml(m.mkCover(c.i, c.pal, { big: c.big, small: c.small, key: city }));
  if (done.size > 300) done.clear();
  done.set(k, html);
  return html;
}
