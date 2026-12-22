/**
 * 把手写字体切成小块，做押题图时用到哪些字就只下载哪几块。
 * 字体本身由 npm install 装在 node_modules 里，切好的放 node_modules/.cache/yati-fonts，切过的不会再切。
 * 启动工作台时跑一次；页面要用而还没切好时，接口也会叫它跑。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, workerData } from "node:worker_threads";
import subsetFont from "subset-font";

const SELF = fileURLToPath(import.meta.url);
const ROOT = path.join(path.dirname(SELF), "..");
const OUT = path.join(ROOT, "node_modules", ".cache", "yati-fonts");
const PARTS = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts", "font-parts.json"), "utf8")); // 按常用程度分的 6 组字
const FONTS = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts", "hand-fonts.json"), "utf8"));

const textOf = (range) =>
  range
    .split(",")
    .map((r) => {
      const [a, b = a] = r.trim().slice(2).split("-");
      const from = parseInt(a, 16);
      return String.fromCodePoint(...Array.from({ length: parseInt(b, 16) - from + 1 }, (_, i) => from + i));
    })
    .join("");

/** 切一款字体里还没切过的几组 */
async function cut(key) {
  const dir = path.join(ROOT, "node_modules", FONTS[key]);
  const font = fs.readFileSync(path.join(dir, fs.readdirSync(dir).find((f) => /\.(ttf|otf)$/i.test(f))));
  for (const [i, range] of PARTS.entries()) {
    const to = path.join(OUT, `${key}-${i + 1}.woff2`);
    if (fs.existsSync(to)) continue;
    const tmp = `${to}.${process.pid}`;
    fs.writeFileSync(tmp, await subsetFont(font, textOf(range), { targetFormat: "woff2" }));
    fs.renameSync(tmp, to);
  }
}

if (isMainThread) {
  fs.mkdirSync(OUT, { recursive: true });
  const todo = Object.keys(FONTS).filter((k) => fs.existsSync(path.join(ROOT, "node_modules", FONTS[k])) && PARTS.some((_, i) => !fs.existsSync(path.join(OUT, `${k}-${i + 1}.woff2`))));
  if (todo.length) console.log("✍️ 正在准备手写字体（只有第一次要，1 分钟左右）…\n");
  const next = () =>
    new Promise((done) => {
      const key = todo.shift();
      if (!key) return done();
      const w = new Worker(SELF, { workerData: key });
      w.on("error", (e) => console.log(`   ${key} 没准备好，会用别的手写字代替：${e.message}`));
      w.on("exit", () => next().then(done));
    });
  await Promise.all(Array.from({ length: Math.max(1, Math.min(4, os.availableParallelism() - 1)) }, next));
} else {
  await cut(workerData);
}
