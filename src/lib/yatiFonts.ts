import "server-only";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { WORKBENCH_HOME } from "@/lib/config";

/** 做图要用的字体：印刷体直接用依赖包里切好的，手写体由 scripts/fonts.mjs 切。装不上的字体不列出来，页面会用别的代替 */
const ROOT = process.cwd();
const MODULES = path.join(/*turbopackIgnore: true*/ ROOT, "node_modules");
const CACHE = path.join(/*turbopackIgnore: true*/ MODULES, ".cache", "yati-fonts");
const PRINT: { fam: string; pkg: string; css: string; weight: string; dir?: string }[] = [
  { fam: "WB Serif", pkg: "@fontsource-variable/noto-serif-sc", css: "index.css", weight: "200 900" },
  { fam: "WB Sans", pkg: "@fontsource-variable/noto-sans-sc", css: "index.css", weight: "100 900" },
  { fam: "WB Kai", pkg: "@hanzi.pro/webfonts-lxgw-wenkai", css: "swap/400.css", weight: "400" },
  { fam: "WB Kai", pkg: "@hanzi.pro/webfonts-lxgw-wenkai", css: "swap/500.css", weight: "700" },
  { fam: "WB Wenkai", pkg: "@hanzi.pro/webfonts-lxgw-wenkai", css: "swap/400.css", weight: "400" },
  { fam: "WB Wenkai", pkg: "@hanzi.pro/webfonts-lxgw-wenkai", css: "swap/500.css", weight: "500" },
  { fam: "WB Yozai", pkg: "@chinese-fonts/yozai", css: "dist/Yozai-Regular/result.css", weight: "400", dir: "dist/Yozai-Regular" },
  { fam: "WB Yozai", pkg: "@chinese-fonts/yozai", css: "dist/Yozai-Bold/result.css", weight: "700", dir: "dist/Yozai-Bold" },
  { fam: "WB Xiaolai", pkg: "@chinese-fonts/xiaolai", css: "dist/Xiaolai/result.css", weight: "400", dir: "dist/Xiaolai" },
  { fam: "WB Kuaile", pkg: "@fontsource/zcool-kuaile", css: "400.css", weight: "400" },
  { fam: "WB Huangyou", pkg: "@fontsource/zcool-qingke-huangyou", css: "400.css", weight: "400" },
  // 画布上选字体用的，名字和原来的一样
  { fam: "Ma Shan Zheng", pkg: "@fontsource/ma-shan-zheng", css: "400.css", weight: "400" },
  { fam: "Long Cang", pkg: "@fontsource/long-cang", css: "400.css", weight: "400" },
  { fam: "Liu Jian Mao Cao", pkg: "@fontsource/liu-jian-mao-cao", css: "400.css", weight: "400" },
  { fam: "Zhi Mang Xing", pkg: "@fontsource/zhi-mang-xing", css: "400.css", weight: "400" },
  { fam: "ZCOOL XiaoWei", pkg: "@fontsource/zcool-xiaowei", css: "400.css", weight: "400" },
  { fam: "Bebas Neue", pkg: "@fontsource/bebas-neue", css: "400.css", weight: "400" },
  { fam: "Montserrat", pkg: "@fontsource-variable/montserrat", css: "index.css", weight: "100 900" },
  { fam: "Oswald", pkg: "@fontsource-variable/oswald", css: "index.css", weight: "200 700" },
  { fam: "Playfair Display", pkg: "@fontsource-variable/playfair-display", css: "index.css", weight: "400 900" },
  { fam: "Caveat", pkg: "@fontsource-variable/caveat", css: "index.css", weight: "400 700" },
  ...["400", "700", "900"].flatMap((w) => [
    { fam: "Poppins", pkg: "@fontsource/poppins", css: `${w}.css`, weight: w },
    { fam: "Barlow Condensed", pkg: "@fontsource/barlow-condensed", css: `${w}.css`, weight: w },
  ]),
];

/** 26 款好看的中文字体，一共 80 多 MB，不跟着程序走：谁先用到哪款就下载哪款，存在数据文件夹里，全组共用 */
const MORE = path.join(/*turbopackIgnore: true*/ WORKBENCH_HOME, "data", "字体");
const FROM = ["https://raw.githubusercontent.com/guofoson-stack/xhs-workbenchmax/flow-fonts", "https://cdn.jsdelivr.net/gh/guofoson-stack/xhs-workbenchmax@flow-fonts"];
const loading = new Map<string, Promise<Buffer | null>>();
async function moreFile(file: string) {
  const at = path.join(/*turbopackIgnore: true*/ MORE, file);
  const have = await fs.promises.readFile(at).catch(() => null);
  if (have) return have;
  const old = loading.get(file);
  if (old) return old;
  const job = (async () => {
    for (const base of FROM) {
      try {
        const r = await fetch(`${base}/${file}`, { signal: AbortSignal.timeout(60000) });
        const buf = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
        if (!buf || buf.toString("latin1", 0, 4) !== "wOF2") continue;
        await fs.promises.mkdir(MORE, { recursive: true });
        await fs.promises.writeFile(`${at}.${process.pid}`, buf);
        await fs.promises.rename(`${at}.${process.pid}`, at);
        return buf;
      } catch {
        // 这个地址连不上，换下一个
      }
    }
    return null;
  })();
  loading.set(file, job);
  void job.finally(() => loading.delete(file));
  return job;
}

const read = (...p: string[]) => fs.readFileSync(path.join(/*turbopackIgnore: true*/ ROOT, ...p), "utf8");
const face = (fam: string, weight: string, url: string, range: string) => `@font-face{font-family:'${fam}';font-weight:${weight};font-display:swap;src:url(/api/yati/fonts/${url}) format('woff2');unicode-range:${range}}`;

/** 只留数字、字母和汉字 */
const plainOnly = (range: string) =>
  range
    .split(",")
    .flatMap((r) => {
      const [a, b = a] = r.trim().slice(2).split("-").map((h) => parseInt(h, 16));
      return [[0x30, 0x39], [0x41, 0x5a], [0x61, 0x7a], [0x4e00, 0x9fff]].flatMap(([lo, hi]) => (a <= hi && b >= lo ? [`U+${Math.max(a, lo).toString(16)}-${Math.min(b, hi).toString(16)}`] : []));
    })
    .join(",");

export function fontCss() {
  const out: string[] = [];
  for (const [i, f] of PRINT.entries()) {
    let css = "";
    try {
      css = read("node_modules", f.pkg, f.css);
    } catch {
      continue;
    }
    for (const block of css.split("@font-face").slice(1)) {
      const file = block.match(/url\(["']?[^)"']*\/([\w.-]+\.woff2)["']?\)/)?.[1];
      const range = block.match(/unicode-range:\s*([^;}]+)/)?.[1];
      if (file && range) out.push(face(f.fam, f.weight, `p${i}/${file}`, range.replace(/\s/g, "")));
    }
  }
  const parts: string[] = JSON.parse(read("scripts", "font-parts.json"));
  const hands: Record<string, string> = JSON.parse(read("scripts", "hand-fonts.json"));
  for (const [key, pkg] of Object.entries(hands)) {
    if (!fs.existsSync(path.join(/*turbopackIgnore: true*/ MODULES, pkg))) continue;
    parts.forEach((range, i) => {
      out.push(face(`WB Hand ${key}`, "400", `hand/${key}-${i + 1}.woff2`, range));
      // 讲义批注用的手写字：标点不用它的，换成别的字体
      if (key === "J8") out.push(face("WB Hand8", "400", `hand/${key}-${i + 1}.woff2`, plainOnly(range)));
    });
  }
  // 画布上能选的字体：名单在 public/flow/fonts.css
  try {
    out.push(read("public", "flow", "fonts.css"));
  } catch {}
  return out.join("\n");
}

let cutting = false;
/** 手写体还没切好时在后台切，切的时候不占用工作台 */
function cut() {
  if (cutting) return;
  cutting = true;
  const p = spawn(process.execPath, [path.join(/*turbopackIgnore: true*/ ROOT, "scripts", "fonts.mjs")], { stdio: "ignore", windowsHide: true });
  const end = () => (cutting = false);
  p.on("exit", end).on("error", end);
}

export async function fontFile(dir: string, file: string): Promise<Buffer | null> {
  if (!/^[\w.-]+\.woff2$/.test(file)) return null;
  const print = PRINT[Number(dir.match(/^p(\d+)$/)?.[1] ?? -1)];
  if (print) return fs.promises.readFile(path.join(/*turbopackIgnore: true*/ MODULES, print.pkg, print.dir ?? "files", file)).catch(() => null);
  if (dir === "more") return moreFile(file);
  if (dir !== "hand") return null;
  const at = path.join(/*turbopackIgnore: true*/ CACHE, file);
  for (let i = 0; i < 240; i++) {
    const buf = await fs.promises.readFile(at).catch(() => null);
    if (buf) return buf;
    if (!i) cut();
    else if (!cutting && i > 4) break; // 切完了还没有，说明这款字体有问题
    await new Promise((r) => setTimeout(r, 500));
  }
  return null;
}
