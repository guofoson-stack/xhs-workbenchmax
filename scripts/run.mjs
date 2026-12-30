// 启动程序（start.mjs）、开机自动运行（auto.mjs）和网页之间共用的东西。
// 它们靠「爆款工作台数据\运行\」里的几个小文件通气：
//   进程.json   现在是哪个启动程序在管工作台，最后一次报平安是什么时候
//   状态.json   在做什么（更新、构建、运行中），有没有新版本，最近停过几次。网页只读
//   请求.json   网页或别的窗口要它做的事：update 更新、restart 重新启动、check 检查更新、quit 退出
//   自动.json   开没开「开机自动运行」
//   运行记录.txt 什么时候启动、停掉、更新，出了什么错
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const HOME = process.env.WORKBENCH_HOME || path.join(os.homedir(), "爆款工作台数据");
export const PORT = Number(process.env.PORT) || 3000;
export const isWin = process.platform === "win32";
export const RUN = path.join(HOME, "运行");
export const PROC = path.join(RUN, "进程.json");
export const STATUS = path.join(RUN, "状态.json");
export const ASK = path.join(RUN, "请求.json");
export const AUTO = path.join(RUN, "自动.json");
const LOG = path.join(RUN, "运行记录.txt");

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const readJson = (f, no = null) => {
  try {
    return JSON.parse(fs.readFileSync(f, "utf8").replace(/^\uFEFF/, ""));
  } catch {
    return no;
  }
};
/** 删一个文件，没有就算了。不用 fs.rmSync：它在 Windows 上遇到带中文的路径出过删不掉也不报错的毛病，请求删不掉会重复做 */
export const drop = (f) => {
  try {
    fs.unlinkSync(f);
  } catch {}
};
/** 先写到旁边再换名字，网页不会读到写了一半的 */
export function saveJson(f, v) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = `${f}.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(v));
  for (let i = 0; ; i++) {
    try {
      return void fs.renameSync(tmp, f);
    } catch (e) {
      // Windows 上网页正好在读，或者杀毒软件正在看，过一会儿就好
      if (i < 20) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
      else return void (drop(tmp), log(`写不进 ${path.basename(f)}：${e.message}`));
    }
  }
}

/** 记一笔，超过 1 MB 就把旧的一半丢掉 */
export function log(text) {
  try {
    fs.mkdirSync(RUN, { recursive: true });
    if (fs.existsSync(LOG) && fs.statSync(LOG).size > 1e6) fs.writeFileSync(LOG, fs.readFileSync(LOG, "utf8").slice(-300000));
    fs.appendFileSync(LOG, `${new Date().toLocaleString("sv-SE")} ${text.trimEnd()}\n`);
  } catch {}
}

const out = (cmd, args) => spawnSync(cmd, args, { encoding: "utf8", windowsHide: true }).stdout ?? "";
export function lineOf(pid) {
  return isWin
    ? out("powershell", ["-NoProfile", "-Command", `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`])
    : out("ps", ["-o", "command=", "-p", String(pid)]);
}
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
};
export function kill(pid) {
  if (isWin) spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
  else
    try {
      process.kill(pid, "SIGTERM");
    } catch {}
}

/** 现在管着工作台的启动程序，没有就是 null。电脑重启后进程号可能给了别的程序，所以要看它是不是 start.mjs */
export function boss() {
  const p = readJson(PROC);
  return p?.pid && p.pid !== process.pid && alive(p.pid) && /start\.mjs/.test(lineOf(p.pid)) ? p : null;
}

export function portBusy() {
  return new Promise((done) => {
    const c = net.connect({ port: PORT, host: "127.0.0.1" });
    c.once("connect", () => (c.destroy(), done(true)));
    c.once("error", () => done(false));
    c.setTimeout(2000, () => (c.destroy(), done(true)));
  });
}

/** 占着这个端口的工作台进程。只认自己启动的 next 服务，别的程序占着端口不去动它 */
export function oldServers() {
  if (isWin) {
    // 每行：协议 本机地址 对方地址 状态 进程号；对方地址是 0 端口的就是在监听的
    const pids = out("netstat", ["-ano", "-p", "TCP"])
      .split(/\r?\n/)
      .map((l) => l.trim().split(/\s+/))
      .filter((c) => c[1]?.endsWith(`:${PORT}`) && c[2]?.endsWith(":0"))
      .map((c) => Number(c.at(-1)));
    return [...new Set(pids)].filter((pid) => {
      const line = pid > 0 ? lineOf(pid) : "";
      return /next[\\/]dist[\\/]bin[\\/]next/.test(line) && line.includes(`-p ${PORT}`);
    });
  }
  return (out("lsof", ["-ti", `tcp:${PORT}`, "-sTCP:LISTEN"]) || out("fuser", [`${PORT}/tcp`]))
    .split(/\s+/)
    .filter(Boolean)
    .map(Number)
    .filter((pid) => /next-server|next[\\/]dist[\\/]bin[\\/]next/.test(lineOf(pid)));
}

/** 在后台开一个启动程序，不带窗口，这边退出了它还在 */
export function startHidden(env = {}) {
  spawn(process.execPath, [path.join(ROOT, "scripts", "start.mjs"), "--bg"], {
    cwd: ROOT,
    detached: true,
    windowsHide: true,
    stdio: "ignore",
    env: { ...process.env, ...env },
  }).unref();
}

export function openPage() {
  if (process.env.WORKBENCH_NO_OPEN) return;
  const url = `http://localhost:${PORT}`;
  if (isWin) spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore", windowsHide: true }).unref();
  else if (process.platform === "darwin") spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
}

/** 本机和同事用的地址 */
export function addresses() {
  // 虚拟机、WSL、代理软件的虚拟网卡也有地址，但同事连不上，不能当成「同事打开」的地址给出去
  const VIRTUAL = /vethernet|virtualbox|vmware|vmnet|hyper-v|wsl|docker|clash|mihomo|wintun|meta|utun|^br-|^veth/i;
  const nics = Object.entries(os.networkInterfaces()).flatMap(([name, list]) =>
    (list ?? []).filter((n) => n.family === "IPv4" && !n.internal && !n.address.startsWith("169.254.")).map((n) => ({ name, ip: n.address }))
  );
  const real = nics.filter((n) => !VIRTUAL.test(n.name) && !/^198\.1[89]\./.test(n.ip));
  const lan = real.length ? real : nics;
  return [
    `   本机打开：  http://localhost:${PORT}`,
    ...lan.map((n) => `   同事打开：  http://${n.ip}:${PORT}${lan.length > 1 ? `   （${n.name}）` : ""}`),
    ...(lan.length ? [] : ["   同事打开：  这台电脑现在没连上网络，连上以后重新启动"]),
    ...(lan.length > 1 ? ["               有几个地址时，用同事也连着的那个网络的"] : []),
  ];
}

/** 等后台的工作台开好，一边等一边说到哪一步了。开好了回 true */
export async function waitHidden(say, minutes = 15) {
  const from = Date.now();
  let last = "";
  while (Date.now() - from < minutes * 60000) {
    const s = readJson(STATUS);
    if (s?.bg && s.at >= from - 1000) {
      if (s.state === "run") return true;
      if (s.text && s.text !== last) say("   " + (last = s.text));
    } else if (s?.bg && s.state === "run" && (await portBusy()) && boss()?.bg) return true;
    await sleep(1000);
  }
  return false;
}
