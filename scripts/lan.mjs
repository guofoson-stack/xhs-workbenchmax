// 双击「允许局域网访问.bat」时运行：让 Windows 防火墙放行工作台，同事才能打开
// 改防火墙要管理员权限：先弹窗要权限，再带着 up 参数把自己重新跑一遍，结果用退出码带回来
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const NAME = "小红书爆款工作台";
const PORT = "3000";
const OK = 0, NO_RULE = 11, NO_CHECK = 12;

const run = (cmd, args, env) => spawnSync(cmd, args, { stdio: "ignore", env: { ...process.env, ...env } }).status;
const ps = (code, env) => run("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", code], env);

/** 放行。要在管理员权限下跑 */
function allow() {
  const rule = (...more) =>
    run("netsh", ["advfirewall", "firewall", "add", "rule", `name=${NAME}`, "dir=in", "action=allow", "protocol=TCP", `localport=${PORT}`, ...more]) === 0;
  run("netsh", ["advfirewall", "firewall", "delete", "rule", `name=${NAME}`]);
  // 很多电脑的 Wi-Fi 被 Windows 记成「公用网络」，只放行专用网络不管用。公用网络里只放行同一个网段的电脑
  if (!rule("profile=private,domain") || !rule("profile=public", "remoteip=localsubnet")) return NO_RULE;
  // 防火墙弹窗点过「取消」的话，Windows 会留下一条拦住 Node.js 的规则。它比放行的规则优先，要停用
  const unblock = `$ErrorActionPreference = 'Stop'
    Get-NetFirewallApplicationFilter | Where-Object { $_.Program -like '*\\node.exe' } | Get-NetFirewallRule |
    Where-Object { $_.Direction -eq 'Inbound' -and $_.Action -eq 'Block' -and $_.Enabled -eq 'True' } | Disable-NetFirewallRule`;
  return ps(unblock) === 0 ? OK : NO_CHECK;
}

if (process.argv[2] === "up") process.exit(allow());

console.log("\n正在设置防火墙，弹窗问要不要允许更改时，点「是」…");
const code =
  run("fltmc", []) === 0
    ? allow()
    : ps(
        `try { $p = Start-Process -FilePath $env:WB_NODE -ArgumentList ('"' + $env:WB_FILE + '"'), 'up' -Verb RunAs -WindowStyle Hidden -Wait -PassThru; exit $p.ExitCode } catch { exit ${NO_RULE} }`,
        { WB_NODE: process.execPath, WB_FILE: fileURLToPath(import.meta.url) }
      );

if (code === OK || code === NO_CHECK) {
  console.log("\n✅ 防火墙放行了。让同事再打开一次黑色窗口里「同事打开」后面的地址。");
  if (code === NO_CHECK) console.log("   （没能检查有没有拦住 Node.js 的旧规则，同事还打不开的话，把这个窗口截图发给技术同事）");
  console.log("\n还是一直转圈的话：");
  console.log("   · 同事和这台电脑要在同一个 Wi-Fi / 网络里");
  console.log("   · 装了 360、火绒这类软件的，也要在里面放行 Node.js\n");
} else {
  console.log("\n❌ 没设置成功。再双击一次，弹窗问要不要允许更改时，点「是」。\n");
}
