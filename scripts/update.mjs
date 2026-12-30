// 自动更新：从 GitHub 仓库下载最新版本，覆盖程序文件（不碰配置、数据、依赖）。
// 设置.json 里填了更新源，每次启动都会先跑一遍，运行中每半小时看一眼有没有新的；没填就直接跳过。
// 换文件之前先把现在这一版抄到 .workbench-prev，新版本装不上、构建不过、起不来，就换回去。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inflateRawSync } from "node:zlib";

const SKIP = new Set(["node_modules", ".next", ".git", "data", ".env.local"]);
const API = process.env.WORKBENCH_UPDATE_API || "https://api.github.com"; // 测试时可以指向本地模拟服务器

/**
 * 解压 zip。自己读，不用 Windows 自带的 tar：它按系统的编码认文件名，遇到「启动工作台.bat」这种中文名会漏掉
 * 格式：末尾是目录的位置，目录里每个文件一条，写着名字、压缩方式、大小、内容在哪
 */
function extract(zipFile, dest) {
  const b = fs.readFileSync(zipFile);
  let end = b.length - 22;
  while (end >= 0 && b.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) return false;
  let at = b.readUInt32LE(end + 16);
  for (let n = b.readUInt16LE(end + 10); n > 0; n--) {
    if (b.readUInt32LE(at) !== 0x02014b50) return false;
    const [way, size, full] = [b.readUInt16LE(at + 10), b.readUInt32LE(at + 20), b.readUInt32LE(at + 24)];
    const [nameLen, extra, note] = [b.readUInt16LE(at + 28), b.readUInt16LE(at + 30), b.readUInt16LE(at + 32)];
    const name = b.toString("utf8", at + 46, at + 46 + nameLen);
    const head = b.readUInt32LE(at + 42);
    at += 46 + nameLen + extra + note;
    const to = path.join(dest, name);
    if (!to.startsWith(path.join(dest, path.sep))) return false; // 不许写到外面去
    if (name.endsWith("/")) {
      fs.mkdirSync(to, { recursive: true });
      continue;
    }
    const from = head + 30 + b.readUInt16LE(head + 26) + b.readUInt16LE(head + 28);
    const raw = b.subarray(from, from + size);
    const data = way === 8 ? inflateRawSync(raw) : way === 0 ? raw : null;
    if (!data || data.length !== full) return false;
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, data);
  }
  return fs.existsSync(dest);
}

/** 整个文件夹抄过去。不用 fs.cpSync：Node.js 在 Windows 上抄带中文的路径出过毛病 */
function copyTree(from, to) {
  if (fs.statSync(from).isDirectory()) {
    fs.mkdirSync(to, { recursive: true });
    for (const f of fs.readdirSync(from)) copyTree(path.join(from, f), path.join(to, f));
  } else fs.copyFileSync(from, to);
}

/** 删掉新版本里已经没有的源码文件。留着的话，旧文件引用的东西在新版本里不存在，构建会失败 */
function removeStale(dir, fresh) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const mine = path.join(dir, e.name);
    const theirs = path.join(fresh, e.name);
    if (!fs.existsSync(theirs)) dropTree(mine);
    else if (e.isDirectory()) removeStale(mine, theirs);
  }
}

/** 整个文件夹删掉。Windows 上刚停掉的程序、杀毒软件可能还占着，多试几次 */
function dropTree(p) {
  if (!fs.existsSync(p)) return;
  for (let i = 0; ; i++) {
    try {
      if (fs.lstatSync(p).isDirectory()) {
        for (const f of fs.readdirSync(p)) dropTree(path.join(p, f));
        fs.rmdirSync(p);
      } else fs.unlinkSync(p);
      return;
    } catch (e) {
      if (e.code === "ENOENT") return;
      if (i >= 15) throw e;
      nap(200);
    }
  }
}
const nap = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

const VER = ".workbench-version";
const PREV = ".workbench-prev";
const ours = (name) => !SKIP.has(name) && !name.startsWith(".workbench") && !name.startsWith("data-");
const put = (from, to, names = fs.readdirSync(from)) => {
  for (const name of names) if (ours(name) && fs.existsSync(path.join(from, name))) copyTree(path.join(from, name), path.join(to, name));
  if (fs.existsSync(path.join(from, "src"))) removeStale(path.join(to, "src"), path.join(from, "src"));
};
/** Windows 上刚停掉的程序可能还占着文件，多试几次 */
function move(from, to) {
  for (let i = 0; ; i++) {
    try {
      return fs.renameSync(from, to);
    } catch (e) {
      if (i >= 25) throw e;
      nap(200);
    }
  }
}

export const version = (root) => {
  try {
    return fs.readFileSync(path.join(root, VER), "utf8").trim();
  } catch {
    return "";
  }
};

function source(settings) {
  const repo = (settings.updateRepo || "").trim();
  const headers = { "User-Agent": "xhs-workbench", Accept: "application/vnd.github+json" };
  if (settings.updateToken) headers.Authorization = `Bearer ${settings.updateToken}`;
  return { repo, headers, bad: repo && !/^[\w.-]+\/[\w.-]+$/.test(repo) ? `更新源格式不对：${repo}（应该是 用户名/仓库名）` : "" };
}

/**
 * 看一眼最新的是哪一版。news 是这中间改了什么，拿不到就是空的
 * @returns {Promise<{ sha?: string, msg?: string, news?: string[], err?: string }>}
 */
export async function latest(root, settings) {
  const { repo, headers, bad } = source(settings);
  if (!repo || bad) return { err: bad };
  try {
    const r = await fetch(`${API}/repos/${repo}/commits/HEAD`, { headers, signal: AbortSignal.timeout(15000) });
    if (r.status === 404) return { err: "找不到更新源仓库（私有仓库需要在设置里填访问令牌）" };
    if (!r.ok) return { err: `检查更新失败（GitHub 返回 ${r.status}）` };
    const j = await r.json();
    const first = (c) => (c.commit?.message || "").split("\n")[0];
    const now = version(root);
    let news = [first(j)].filter(Boolean);
    if (now && j.sha !== now) {
      const c = await fetch(`${API}/repos/${repo}/compare/${now}...${j.sha}`, { headers, signal: AbortSignal.timeout(15000) })
        .then((x) => (x.ok ? x.json() : null))
        .catch(() => null);
      const all = (c?.commits ?? []).map(first).filter(Boolean).reverse();
      if (all.length) news = all.slice(0, 12);
    }
    return j.sha ? { sha: j.sha, msg: first(j), news } : { err: "检查更新失败（GitHub 没说是哪一版）" };
  } catch {
    return { err: "检查更新失败（连不上 GitHub）" };
  }
}

/**
 * 把这一版下载下来解压好，先不动现在的程序，工作台可以照常开着
 * @returns {Promise<{ src?: string, err?: string, done: () => void }>} done 用完清掉临时文件
 */
export async function download(settings, sha) {
  const { repo, headers } = source(settings);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "xhs-wb-update-"));
  const done = () => {
    try {
      dropTree(tmp);
    } catch {}
  };
  const bad = (err) => (done(), { err, done: () => {} });
  try {
    const zipFile = path.join(tmp, "update.zip");
    const r = await fetch(`${API}/repos/${repo}/zipball/${sha}`, { headers, redirect: "follow", signal: AbortSignal.timeout(180000) });
    if (!r.ok) return bad(`下载新版本失败（${r.status}）`);
    fs.writeFileSync(zipFile, Buffer.from(await r.arrayBuffer()));
    const out = path.join(tmp, "x");
    if (!extract(zipFile, out)) return bad("新版本解压失败");
    const src = path.join(out, fs.readdirSync(out)[0]);
    if (!fs.existsSync(path.join(src, "package.json")) || !fs.existsSync(path.join(src, "scripts", "start.mjs"))) return bad("下载的新版本不完整");
    return { src, done };
  } catch (e) {
    return bad("下载新版本失败：" + (e?.message || e));
  }
}

/** 换上新版本。先把现在这一版抄一份；抄不成就不换 */
export function apply(root, src, sha) {
  const prev = path.join(root, PREV);
  dropPrev(root);
  dropTree(prev);
  fs.mkdirSync(prev);
  put(root, prev, fs.readdirSync(src)); // 只抄会被换掉的
  fs.writeFileSync(path.join(prev, VER), version(root));
  put(src, root);
  fs.writeFileSync(path.join(root, VER), sha);
}

export const hasPrev = (root) => fs.existsSync(path.join(root, PREV, VER));
/** 要重新构建了：先把上一版构建好的留着，退回去时不用再构建一遍 */
export function keepBuild(root) {
  const mine = path.join(root, ".next");
  const kept = path.join(root, PREV, ".next");
  if (!hasPrev(root) || !fs.existsSync(mine) || fs.existsSync(kept)) return;
  try {
    move(mine, kept);
  } catch {
    // 挪不动就算了，真要退回去时再构建一遍
  }
}
/** 退回上一版 */
export function goBack(root) {
  const prev = path.join(root, PREV);
  put(prev, root);
  const kept = path.join(prev, ".next");
  if (fs.existsSync(kept)) {
    dropTree(path.join(root, ".next"));
    move(kept, path.join(root, ".next"));
  }
  fs.writeFileSync(path.join(root, VER), version(prev));
  dropPrev(root);
}
/** 新版本跑起来了，上一版不用留了 */
export function dropPrev(root) {
  try {
    // 先删版本号：后面的删到一半出错，也不会被当成还能退回去
    if (hasPrev(root)) fs.unlinkSync(path.join(root, PREV, VER));
    dropTree(path.join(root, PREV));
  } catch {}
}
