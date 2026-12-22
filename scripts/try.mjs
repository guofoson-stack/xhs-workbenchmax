// 试用新版：和正在用的工作台完全分开。
// 第一次运行时把现有数据复制一份到「爆款工作台数据-2.0试用」，之后只读写这一份；
// 用 3200 端口。每次双击先更新到最新的试用版（v2-workflow 分支），不会拿到正式版。想重新复制一份最新数据，删掉试用文件夹再双击。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { checkUpdate } from "./update.mjs";

const LIVE = process.env.WORKBENCH_HOME || path.join(os.homedir(), "爆款工作台数据");
const TRIAL = LIVE + "-2.0试用";
const liveDb = path.join(LIVE, "data", "workbench.db");

// 不用 fs.cpSync：有些 Node 版本在 Windows 上复制到中文路径会出错
function copy(from, to) {
  if (!fs.statSync(from).isDirectory()) return fs.copyFileSync(from, to);
  fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(from)) copy(path.join(from, f), path.join(to, f));
}

if (!fs.existsSync(TRIAL)) {
  const tmp = TRIAL + ".复制中";
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(path.join(tmp, "data"), { recursive: true });
  if (fs.existsSync(liveDb)) {
    console.log("📋 正在复制现有数据（只读，不影响正在用的工作台）…");
    // 用 SQLite 自己的导出，正在用的工作台开着也能得到完整的一份
    const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
    const db = new DatabaseSync(liveDb, { readOnly: true });
    db.exec("pragma busy_timeout = 10000");
    db.exec(`vacuum into '${path.join(tmp, "data", "workbench.db").replace(/'/g, "''")}'`);
    db.close();
    for (const name of [path.join("data", "covers"), "自定义提示词", "违禁词.txt", ".secret"]) {
      if (fs.existsSync(path.join(LIVE, name))) copy(path.join(LIVE, name), path.join(tmp, name));
    }
  } else {
    console.log("没找到现有数据，会从空的工作台开始试用。");
  }
  const settings = path.join(LIVE, "设置.json");
  if (fs.existsSync(settings)) {
    const s = JSON.parse(fs.readFileSync(settings, "utf8").replace(/^\uFEFF/, ""));
    fs.writeFileSync(path.join(tmp, "设置.json"), JSON.stringify({ ...s, updateRepo: "" }, null, 2));
  }
  fs.renameSync(tmp, TRIAL); // 全部复制完才改成正式名字，中途关掉窗口下次会重来
}

// 更新源和访问令牌用正式版设置里的那一份
if (!process.env.WORKBENCH_SKIP_UPDATE) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  let live = {};
  try {
    live = JSON.parse(fs.readFileSync(path.join(LIVE, "设置.json"), "utf8").replace(/^\uFEFF/, ""));
  } catch {}
  console.log("🔄 检查试用版更新…");
  const r = await checkUpdate(
    root,
    { updateRepo: live.updateRepo || "guofoson-stack/xhs-workbenchmax", updateToken: live.updateToken },
    // 试用文件夹里只留「试用2.0.bat」：点了正式版的启动文件会被换回正式版的代码
    { ref: "v2-workflow", skip: ["启动工作台.bat", "启动工作台.command", "允许局域网访问.bat", "重置密码.bat", "试用2.0.bat"] }
  );
  console.log("   " + r.message + "\n");
  if (r.updated) {
    // 脚本自己也可能更新了，用新的重新跑
    const again = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], {
      stdio: "inherit",
      env: { ...process.env, WORKBENCH_SKIP_UPDATE: "1" },
    });
    process.exit(again.status ?? 0);
  }
}

process.env.WORKBENCH_HOME = TRIAL;
process.env.WORKBENCH_SKIP_UPDATE = "1";
process.env.PORT = process.env.PORT || "3200";
await import("./start.mjs");
