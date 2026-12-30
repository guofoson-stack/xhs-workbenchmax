// 「开机自动运行.bat」：开了以后，每次开机登录 Windows，工作台自己在后台运行，没有黑色窗口。再双击一次可以关掉。
// 做法是在当前用户的启动项（注册表 Run）里加一条，不需要管理员权限。
//   node scripts/auto.mjs        双击时：没开就开，开着就问要不要关
//   node scripts/auto.mjs boot   开机时 Windows 调用
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { ASK, AUTO, ROOT, addresses, boss, isWin, openPage, readJson, saveJson, sleep, startHidden, waitHidden } from "./run.mjs";

const KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const OFF = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run"; // 在任务管理器里禁用过会记在这里
const NAME = "XhsWorkbench";
const say = (s = "") => console.log(s);
const reg = (...a) => spawnSync("reg", a, { stdio: "ignore", windowsHide: true }).status === 0;

/** 加进启动项。conhost --headless 是为了开机时不闪一下黑色窗口 */
export function register() {
  if (!isWin) return true;
  const cmd = `conhost.exe --headless "${process.execPath}" "${path.join(ROOT, "scripts", "auto.mjs")}" boot`;
  reg("delete", OFF, "/v", NAME, "/f");
  return reg("add", KEY, "/v", NAME, "/t", "REG_SZ", "/d", cmd, "/f") && reg("query", KEY, "/v", NAME);
}
/** 以前的更新程序解压时会漏掉中文名的文件，「开机自动运行.bat」没跟着来的话，这里补一个 */
export function putBat() {
  const f = path.join(ROOT, "开机自动运行.bat");
  if (!isWin || fs.existsSync(f)) return;
  const say = "没有检测到 Node.js，请先双击「启动工作台.bat」，按提示安装。";
  const lines = ["@echo off", "chcp 65001 >nul", 'cd /d "%~dp0"', "where node >nul 2>nul", "if errorlevel 1 (", `  echo ${say}`, "  pause", "  exit /b 1", ")", "node scripts\\auto.mjs", "pause", ""];
  try {
    fs.writeFileSync(f, lines.join("\r\n"));
  } catch {}
}
export const autoOn = () => !!readJson(AUTO)?.on;

async function turnOn() {
  say("\n正在设置…");
  if (!register()) {
    say("\n❌ 没设置成功，多半是被杀毒软件（360、火绒这类）拦住了。在弹窗里选「允许」，再双击一次。\n");
    process.exit(1);
  }
  saveJson(AUTO, { on: true, at: Date.now() });
  say("   以后开机登录 Windows，工作台会自己运行，中途停了也会自己重开。");
  // 已经在后台跑着就不动它，免得打断正在用的人
  const on = !!boss()?.bg;
  if (!on) {
    say("\n正在后台启动工作台，有更新时要一两分钟…");
    startHidden();
  }
  if (!on && !(await waitHidden(say))) {
    say("\n❌ 工作台还没启动好。把这个窗口截图，再看一下「爆款工作台数据\\运行\\运行记录.txt」最后几行。\n");
    process.exit(1);
  }
  say("\n✅ 好了，工作台正在后台运行，这个窗口可以关掉。\n");
  addresses().forEach((l) => say(l));
  say("\n   · 有新版本时，网页左下角会提示，管理员点一下就更新");
  say("   · 要重新启动，到网页的「设置」里点「重新启动」");
  say("   · 电脑关机、睡眠时工作台用不了");
  say("   · 不想要了，再双击一次「开机自动运行.bat」\n");
  if (isWin) {
    const dir = path.join(process.env.APPDATA ?? "", "Microsoft", "Windows", "Start Menu", "Programs", "Startup");
    const old = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.includes("启动工作台")) : [];
    if (old.length) say(`   ⚠️  开机启动文件夹里还有「${old.join("、")}」，现在用不着了，可以删掉：按 Win+R，输入 shell:startup 回车\n`);
  }
  openPage();
}

async function turnOff() {
  if (isWin) reg("delete", KEY, "/v", NAME, "/f");
  saveJson(AUTO, { on: false, at: Date.now() });
  if (boss()?.bg) {
    saveJson(ASK, { do: "quit" });
    for (let i = 0; i < 15 && boss(); i++) await sleep(1000);
  }
  say("\n✅ 关掉了，后台的工作台也停了。以后要用，双击「启动工作台.bat」。\n");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const what = process.argv[2];
  if (what === "boot") startHidden();
  else if (what === "on") await turnOn();
  else if (what === "off") await turnOff();
  else if (!autoOn()) await turnOn();
  else {
    say("\n「开机自动运行」已经开着。\n");
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const a = (await rl.question("   直接按回车：保持开着\n   输入 1 再按回车：关掉，并停止后台的工作台\n\n   请输入：")).trim();
    rl.close();
    if (a === "1") await turnOff();
    else await turnOn();
  }
}
