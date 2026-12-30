// 小红书爆款工作台 · 一键启动
// Windows 双击「启动工作台.bat」，Mac 双击「启动工作台.command」，都会调用这个脚本：
// 自动更新 → 第一次自动安装依赖 → 代码有改动自动重新构建 → 启动 → 打开浏览器 → 显示同事访问地址
import { createHash, randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkUpdate } from "./update.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(ROOT);
const PORT = Number(process.env.PORT) || 3000;
const isWin = process.platform === "win32";
const NEXT = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");

// 配置和数据的固定位置（不在程序文件夹里，换版本不会丢）
const HOME = process.env.WORKBENCH_HOME || path.join(os.homedir(), "爆款工作台数据");
const SETTINGS = path.join(HOME, "设置.json");

const say = (s = "") => console.log(s);
const fail = (s) => {
  console.log("\n❌ " + s + "\n");
  if (isWin) spawnSync("cmd", ["/c", "pause"], { stdio: "inherit" });
  process.exit(1);
};

function portBusy() {
  return new Promise((done) => {
    const c = net.connect({ port: PORT, host: "127.0.0.1" });
    c.once("connect", () => (c.destroy(), done(true)));
    c.once("error", () => done(false));
    c.setTimeout(2000, () => (c.destroy(), done(true)));
  });
}

/** 占着这个端口的工作台进程。只认自己启动的 next 服务，别的程序占着端口不去动它 */
function oldServers() {
  const run = (cmd, args) => spawnSync(cmd, args, { encoding: "utf8", windowsHide: true }).stdout ?? "";
  if (isWin) {
    // 每行：协议 本机地址 对方地址 状态 进程号；对方地址是 0 端口的就是在监听的
    const pids = run("netstat", ["-ano", "-p", "TCP"])
      .split(/\r?\n/)
      .map((l) => l.trim().split(/\s+/))
      .filter((c) => c[1]?.endsWith(`:${PORT}`) && c[2]?.endsWith(":0"))
      .map((c) => Number(c.at(-1)));
    return [...new Set(pids)].filter((pid) => {
      const line = pid > 0 ? run("powershell", ["-NoProfile", "-Command", `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`]) : "";
      return /next[\\/]dist[\\/]bin[\\/]next/.test(line) && line.includes(`-p ${PORT}`);
    });
  }
  return (run("lsof", ["-ti", `tcp:${PORT}`, "-sTCP:LISTEN"]) || run("fuser", [`${PORT}/tcp`]))
    .split(/\s+/)
    .filter(Boolean)
    .map(Number)
    .filter((pid) => /next-server|next[\\/]dist[\\/]bin[\\/]next/.test(run("ps", ["-o", "command=", "-p", String(pid)])));
}

say("========================================");
say("        小红书爆款工作台 · 启动中");
say("========================================\n");

// 1. Node 版本：需要 22.13+（内置 SQLite 数据库）
const [maj, min] = process.versions.node.split(".").map(Number);
if (maj < 22 || (maj === 22 && min < 13)) {
  fail(`Node.js 版本太旧（当前 ${process.versions.node}），请到 https://nodejs.org/zh-cn 下载安装最新的 LTS 版本后再双击启动。`);
}

// 上一个工作台还开着就先停掉。它不停，新版本的页面文件它读不到，打开只有文字没有样式，也点不动
if (await portBusy()) {
  say("⏹  上一个工作台还开着，正在关掉它…");
  for (const pid of oldServers()) {
    if (isWin) spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
    else process.kill(pid);
  }
  for (let i = 0; i < 20 && (await portBusy()); i++) await new Promise((r) => setTimeout(r, 500));
  if (await portBusy()) fail(`上一个工作台还开着，没能自动关掉。先把其他黑色窗口都关了，再双击启动；还不行就重启一下电脑。（${PORT} 端口被占用）`);
  say("   关好了\n");
}

// 2. 把旧版放在程序文件夹里的配置（.env.local）和数据（data）搬到固定位置，只搬一次
fs.mkdirSync(HOME, { recursive: true });
const oldEnv = path.join(ROOT, ".env.local");
if (!fs.existsSync(SETTINGS) && fs.existsSync(oldEnv)) {
  const env = Object.fromEntries(
    fs.readFileSync(oldEnv, "utf8").split(/\r?\n/).map((l) => l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map((m) => [m[1], m[2]])
  );
  const key = env.AI_API_KEY && !/在这里填/.test(env.AI_API_KEY) ? env.AI_API_KEY : "";
  fs.writeFileSync(
    SETTINGS,
    JSON.stringify(
      {
        aiBaseUrl: env.AI_BASE_URL || "https://api.deepseek.com",
        aiApiKey: key,
        aiModel: env.AI_MODEL || "deepseek-flash",
        aiTextModel: env.AI_TEXT_MODEL || "",
        xhsCookie: env.XHS_COOKIE || "",
        appPassword: env.APP_PASSWORD || "",
        updateRepo: "",
        updateToken: "",
      },
      null,
      2
    )
  );
  say("📦 已把原来的 API 配置搬到「" + HOME + "」，以后换版本不用再填。");
}
const oldData = path.join(ROOT, "data");
const newData = path.join(HOME, "data");
if (fs.existsSync(path.join(oldData, "workbench.db")) && !fs.existsSync(path.join(newData, "workbench.db"))) {
  fs.cpSync(oldData, newData, { recursive: true });
  fs.renameSync(oldData, path.join(ROOT, "data-已搬走-可删除"));
  say("📦 已把原来的数据搬到「" + newData + "」。");
}
// 登录凭证的签名密钥：第一次启动时生成，之后一直用同一个（换了会让所有人重新登录）
const secretFile = path.join(HOME, ".secret");
if (!fs.existsSync(secretFile)) fs.writeFileSync(secretFile, randomBytes(32).toString("hex"));
const SECRET = fs.readFileSync(secretFile, "utf8").trim();

let settings = {};
try {
  settings = JSON.parse(fs.readFileSync(SETTINGS, "utf8").replace(/^﻿/, ""));
} catch {}

// 3. 自动更新（在设置页填了更新源才会检查）
if (!process.env.WORKBENCH_SKIP_UPDATE && settings.updateRepo) {
  say("🔄 检查更新…");
  const before = fs.readFileSync(path.join(ROOT, "scripts", "start.mjs"), "utf8");
  const r = await checkUpdate(ROOT, settings);
  if (r.message) say("   " + r.message + "\n");
  // 启动脚本自己也更新了：用新脚本重新跑一遍
  if (r.updated && fs.readFileSync(path.join(ROOT, "scripts", "start.mjs"), "utf8") !== before) {
    const again = spawnSync(process.execPath, [path.join(ROOT, "scripts", "start.mjs")], {
      stdio: "inherit",
      env: { ...process.env, WORKBENCH_SKIP_UPDATE: "1" },
    });
    process.exit(again.status ?? 0);
  }
}

// 1.8 和更早的更新程序只会放新文件，不会删撤掉的旧文件。旧文件留着会构建失败，这里按名单清一次
for (const f of JSON.parse(fs.readFileSync(path.join(ROOT, "scripts", "gone.json"), "utf8"))) fs.rmSync(path.join(ROOT, f), { force: true });

// 4. 依赖：第一次运行，或者新版本的依赖有变化时自动安装（1–3 分钟）
const lockFile = path.join(ROOT, "package-lock.json");
const lockHash = fs.existsSync(lockFile) ? createHash("md5").update(fs.readFileSync(lockFile)).digest("hex") : "none";
const lockStamp = path.join(ROOT, "node_modules", ".workbench-lock-hash");
const installedHash = fs.existsSync(lockStamp) ? fs.readFileSync(lockStamp, "utf8") : "";
// 字体包、看图认字的组件装不上不影响启动，但每次启动都再试一次
const noFont = Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).optionalDependencies ?? {}).some((d) => !fs.existsSync(path.join(ROOT, "node_modules", d)));
const changed = installedHash !== lockHash;
if (!fs.existsSync(NEXT) || changed || noFont) {
  say(!fs.existsSync(NEXT) ? "📦 第一次运行，正在安装依赖（1–3 分钟，只需要一次）…\n" : changed ? "📦 新版本的依赖有变化，正在更新依赖…\n" : "📦 上次有字体或者看图认字的组件没装上，再试一次…\n");
  const r = spawnSync("npm", ["install", "--no-audit", "--no-fund"], { stdio: "inherit", shell: true });
  if (r.status !== 0 && (changed || !fs.existsSync(NEXT))) fail("依赖安装失败，请检查网络后重试。");
  fs.writeFileSync(lockStamp, lockHash);
}

// 做押题图用的手写字体，切成小块。没成功也不影响启动，页面会用别的字体代替
spawnSync(process.execPath, [path.join(ROOT, "scripts", "fonts.mjs")], { stdio: "inherit" });

// 5. 构建：第一次运行，或者代码有改动时自动重新构建（改提示词不需要）
function latestMtime(p) {
  const st = fs.statSync(p);
  if (!st.isDirectory()) return st.mtimeMs;
  return Math.max(st.mtimeMs, ...fs.readdirSync(p).map((f) => latestMtime(path.join(p, f))));
}
const stampFile = path.join(ROOT, ".next", "workbench-build-stamp");
const srcStamp = String(
  Math.max(latestMtime(path.join(ROOT, "src")), ...["package.json", "next.config.ts"].map((f) => latestMtime(path.join(ROOT, f))))
);
const built = fs.existsSync(stampFile) ? fs.readFileSync(stampFile, "utf8") : "";
if (built !== srcStamp) {
  say("🔨 正在构建（第一次或更新后需要，约 1 分钟）…\n");
  const r = spawnSync(process.execPath, [NEXT, "build"], {
    stdio: "inherit",
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", WORKBENCH_HOME: HOME },
  });
  if (r.status !== 0) fail("构建失败，把上面的报错截图发给技术同事。");
  fs.writeFileSync(stampFile, srcStamp);
}

// 6. 启动服务（监听局域网，同事也能访问）
let server;
const crashes = [];
function serve() {
  server = spawn(process.execPath, [NEXT, "start", "-H", "0.0.0.0", "-p", String(PORT)], {
    stdio: ["ignore", "pipe", "inherit"],
    env: {
      ...process.env,
      NODE_NO_WARNINGS: "1",
      NEXT_TELEMETRY_DISABLED: "1",
      WORKBENCH_HOME: HOME,
      WORKBENCH_SECRET: SECRET,
    },
  });
  server.on("exit", (code) => {
    // 0xC0000000 以上是 Windows 报的程序崩溃，自动重开；一小时内崩了三次就不再试。被新窗口关掉的代码是 1，不重开
    crashes.push(Date.now());
    if (code >= 0xc0000000 && crashes.filter((t) => Date.now() - t < 3600000).length <= 3) {
      say(`⚠️  ${new Date().toLocaleTimeString()} 工作台意外停了（代码 ${code}），正在自动重新打开…`);
      return void setTimeout(serve, 1000);
    }
    fail(`工作台停了（代码 ${code}）。如果你又开了一个新窗口，用新窗口就行，这个可以关掉；不是的话重新双击启动。`);
  });
  server.stdout.on("data", () => {}); // Next 自己的启动信息不显示，免得看花眼
}
serve();

// 虚拟机、WSL、代理软件的虚拟网卡也有地址，但同事连不上，不能当成「同事打开」的地址给出去
const VIRTUAL = /vethernet|virtualbox|vmware|vmnet|hyper-v|wsl|docker|clash|mihomo|wintun|meta|utun|^br-|^veth/i;
const nics = Object.entries(os.networkInterfaces()).flatMap(([name, list]) =>
  (list ?? []).filter((n) => n.family === "IPv4" && !n.internal && !n.address.startsWith("169.254.")).map((n) => ({ name, ip: n.address }))
);
const real = nics.filter((n) => !VIRTUAL.test(n.name) && !/^198\.1[89]\./.test(n.ip));
const lan = real.length ? real : nics;

async function waitReady() {
  for (let i = 0; i < 60; i++) {
    try {
      await fetch(`http://127.0.0.1:${PORT}/login`);
      return true;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  return false;
}

if (!(await waitReady())) fail("启动失败，30 秒还没准备好。关掉这个窗口再双击一次。");

// 打开页面看看样式和脚本拿不拿得到，拿不到就下次重新构建，不让人对着没样式的页面发愣
const page = await fetch(`http://127.0.0.1:${PORT}/login`).then((r) => r.text(), () => "");
const files = [...new Set(page.match(/\/_next\/static\/[^"\\ ]+\.(?:css|js)/g) ?? [])];
const got = await Promise.all(files.map((f) => fetch(`http://127.0.0.1:${PORT}${f}`).then((r) => r.ok, () => false)));
if (!files.length || got.includes(false)) {
  fs.rmSync(stampFile, { force: true });
  server.removeAllListeners("exit");
  server.kill();
  fail("页面文件不完整。关掉这个窗口再双击一次，会自动重新构建。");
}

say("\n✅ 工作台已启动！\n");
say(`   本机打开：  http://localhost:${PORT}`);
for (const n of lan) say(`   同事打开：  http://${n.ip}:${PORT}${lan.length > 1 ? `   （${n.name}）` : ""}`);
if (!lan.length) say("   同事打开：  这台电脑现在没连上网络，连上以后重新启动");
if (lan.length > 1) say("               有几个地址时，用同事也连着的那个网络的");
say("\n   · 同事要和这台电脑连同一个 Wi-Fi / 网络，不在一个地方的打不开");
say("   · 同事打开一直转圈？多半是被防火墙拦住了：双击「允许局域网访问.bat」，弹窗点「是」");
say(`   · 配置和数据在：${HOME}（每天自动备份）`);
if (!settings.aiApiKey) say("   · 第一次使用：先在网页上创建管理员账号，再到「⚙️ 设置」里填大模型 API Key");
say("\n   ⚠️  这个窗口不要关，关掉工作台就停了。\n");

const url = `http://localhost:${PORT}`;
if (isWin) spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" }).unref();
else if (process.platform === "darwin") spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
