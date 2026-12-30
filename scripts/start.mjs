// 小红书爆款工作台 · 启动程序
// Windows 双击「启动工作台.bat」，Mac 双击「启动工作台.command」，都会调用这个脚本：
// 自动更新 → 第一次自动安装依赖 → 代码有改动自动重新构建 → 启动 → 打开浏览器 → 显示同事访问地址
// 启动以后它一直在旁边看着：工作台自己停了就马上重开；网页上点了更新、重新启动，也是它来做。
// 带 --bg 就是在后台运行，没有窗口，要说的话记在「爆款工作台数据\\运行\\运行记录.txt」（「开机自动运行.bat」用这种）。
import { createHash, randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { autoOn, putBat, register } from "./auto.mjs";
import { ASK, HOME, PORT, PROC, ROOT, STATUS, addresses, boss, drop, isWin, kill, log, oldServers, openPage, portBusy, readJson, saveJson, sleep, startHidden, waitHidden } from "./run.mjs";
import { apply, download, dropPrev, goBack, hasPrev, keepBuild, latest, version } from "./update.mjs";

process.chdir(ROOT);
const BG = process.argv.includes("--bg");
const NEXT = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
const SETTINGS = path.join(HOME, "设置.json"); // 配置和数据的固定位置（不在程序文件夹里，换版本不会丢）

const say = (s = "") => {
  if (!BG) console.log(s);
  if (s.trim()) log(s.replace(/\n/g, " ").trim());
};
const pause = () => isWin && !BG && spawnSync("cmd", ["/c", "pause"], { stdio: "inherit" });

/* ---------- 告诉网页现在在做什么 ---------- */

const RUN_ID = randomBytes(4).toString("hex"); // 换一次启动程序换一个，网页靠它知道已经重新启动过了
const kept = readJson(STATUS, {});
let st = {
  id: RUN_ID,
  bg: BG,
  state: "busy", // busy 正在准备，run 运行中，err 出错了、过一会儿再试
  text: "正在启动",
  version: version(ROOT),
  last: kept.last ?? null, // 现在这一版改了什么：{ msg, at }
  was: kept.was ?? null, // 上一版的，退回去时用
  next: null, // 有新版本：{ sha, news }
  checked: 0, // 最近一次检查更新
  err: "", // 检查更新时出的错
  failed: kept.failed ?? null, // 更新没成功、退回来了：{ sha, why, at }
  stops: kept.stops ?? [], // 意外停掉的记录：{ at, code }
  at: Date.now(),
};
const tell = (p) => saveJson(STATUS, (st = { ...st, ...p, at: Date.now() }));
/** 做到哪一步了：网页上的话正式一点，窗口里照旧 */
const step = (text, line) => {
  tell({ state: "busy", text });
  if (line) say(line);
};

/* ---------- 还没开好的时候，打开网页看到的是一句话，不是“无法访问” ---------- */

let sign = null;
function hang() {
  if (sign) return Promise.resolve();
  const srv = http.createServer((q, r) => {
    r.setHeader("Cache-Control", "no-store");
    r.setHeader("Connection", "close");
    if (q.url.startsWith("/api/")) {
      r.writeHead(503, { "Content-Type": "application/json; charset=utf-8" });
      return r.end(JSON.stringify({ error: `工作台${st.text}，请稍候`, busy: true, id: st.id, state: st.state, text: st.text }));
    }
    r.writeHead(503, { "Content-Type": "text/html; charset=utf-8", "Retry-After": "3" });
    const safe = st.text.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
    r.end(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="3"><title>小红书爆款工作台</title><body style="margin:0;min-height:100vh;display:grid;place-content:center;text-align:center;font:16px/1.7 system-ui,'Microsoft YaHei',sans-serif;color:#222;background:#f6f6f7"><h1 style="font-size:22px;margin:0 0 8px">工作台${safe}</h1><p style="margin:0;color:#666">一般需要一两分钟，完成后会自动打开。</p>`);
  });
  return new Promise((done) => {
    srv.once("error", () => done()); // 端口被占着就不挂了
    srv.listen(PORT, "0.0.0.0", () => ((sign = srv), done()));
  });
}
function unhang() {
  const srv = sign;
  sign = null;
  return srv ? new Promise((done) => (srv.close(() => done()), srv.closeAllConnections())) : Promise.resolve();
}

/* ---------- 跑一个命令，等它做完 ---------- */

function run(cmd, args, opt = {}) {
  return new Promise((done) => {
    const p = spawn(cmd, args, { stdio: BG ? ["ignore", "pipe", "pipe"] : "inherit", windowsHide: true, ...opt });
    let tail = "";
    for (const s of [p.stdout, p.stderr]) s?.setEncoding("utf8").on("data", (d) => (tail = (tail + d).slice(-6000)));
    p.on("error", (e) => done({ code: -1, tail: e.message }));
    p.on("close", (code) => {
      if (code && tail) log(tail);
      done({ code, tail });
    });
  });
}

/* ---------- 准备：依赖、字体、构建 ---------- */

/** 卡住了。message 给窗口看，web 给网页看 */
class Stuck extends Error {
  constructor(message, web) {
    super(message);
    this.web = web;
  }
}

function hashOf(...names) {
  const h = createHash("md5");
  const walk = (p) => {
    if (!fs.existsSync(p)) return;
    if (fs.statSync(p).isDirectory()) for (const f of fs.readdirSync(p).sort()) walk(path.join(p, f));
    else h.update(path.relative(ROOT, p)).update(fs.readFileSync(p));
  };
  names.forEach((n) => walk(path.join(ROOT, n)));
  return h.digest("hex");
}
const stampFile = path.join(ROOT, ".next", "workbench-build-stamp");

async function prepare() {
  // 1.8 和更早的更新程序只会放新文件，不会删撤掉的旧文件。旧文件留着会构建失败，这里按名单清一次
  for (const f of readJson(path.join(ROOT, "scripts", "gone.json"), [])) drop(path.join(ROOT, f));

  // 依赖：第一次运行，或者新版本的依赖有变化时自动安装（1–3 分钟）
  const lockFile = path.join(ROOT, "package-lock.json");
  const lockHash = fs.existsSync(lockFile) ? createHash("md5").update(fs.readFileSync(lockFile)).digest("hex") : "none";
  const lockStamp = path.join(ROOT, "node_modules", ".workbench-lock-hash");
  const installedHash = fs.existsSync(lockStamp) ? fs.readFileSync(lockStamp, "utf8") : "";
  // 字体包、看图认字的组件装不上不影响启动，但每次启动都再试一次
  const noFont = Object.keys(readJson(path.join(ROOT, "package.json"), {}).optionalDependencies ?? {}).some((d) => !fs.existsSync(path.join(ROOT, "node_modules", d)));
  const changed = installedHash !== lockHash;
  if (!fs.existsSync(NEXT) || changed || noFont) {
    step("正在安装所需组件", !fs.existsSync(NEXT) ? "📦 第一次运行，正在安装依赖（1–3 分钟，只需要一次）…\n" : changed ? "📦 新版本的依赖有变化，正在更新依赖…\n" : "📦 上次有字体或者看图认字的组件没装上，再试一次…\n");
    const lock = fs.existsSync(lockFile) && fs.readFileSync(lockFile);
    const r = await run("npm install --no-audit --no-fund", [], { shell: true });
    // npm 会顺手改这个文件，不改回来，下次启动会以为依赖又变了，再装一遍
    if (lock) fs.writeFileSync(lockFile, lock);
    if (r.code !== 0 && (changed || !fs.existsSync(NEXT))) throw new Stuck("依赖安装失败，请检查网络后重试。", "所需组件安装失败，可能是网络问题");
    fs.writeFileSync(lockStamp, lockHash);
  }

  // 做押题图用的手写字体，切成小块。没成功也不影响启动，页面会用别的字体代替
  await run(process.execPath, [path.join(ROOT, "scripts", "fonts.mjs")]);

  // 构建：第一次运行，或者代码有改动时自动重新构建（改提示词不需要）
  const srcStamp = hashOf("src", "package.json", "next.config.ts");
  if ((fs.existsSync(stampFile) ? fs.readFileSync(stampFile, "utf8") : "") !== srcStamp) {
    step("正在安装新版本", "🔨 正在构建（第一次或更新后需要，约 1 分钟）…\n");
    keepBuild(ROOT);
    const r = await run(process.execPath, [NEXT, "build"], { env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", WORKBENCH_HOME: HOME } });
    if (r.code !== 0) throw new Stuck("构建失败，把上面的报错截图发给技术同事。", "新版本安装失败，请联系技术人员");
    fs.writeFileSync(stampFile, srcStamp);
  }
}

/* ---------- 工作台本身 ---------- */

let server = null;
let meant = false; // 是我们自己要它停的
function serve() {
  meant = false;
  const p = spawn(process.execPath, [NEXT, "start", "-H", "0.0.0.0", "-p", String(PORT)], {
    stdio: ["ignore", "pipe", "pipe"], // Next 自己的启动信息不显示，免得看花眼；报错显示，也记下来
    windowsHide: true,
    env: { ...process.env, NODE_NO_WARNINGS: "1", NEXT_TELEMETRY_DISABLED: "1", WORKBENCH_HOME: HOME, WORKBENCH_SECRET: SECRET },
  });
  p.stdout.resume();
  p.stderr.on("data", (d) => {
    if (!BG) process.stderr.write(d);
    log(String(d));
  });
  p.gone = new Promise((done) => {
    p.on("error", (e) => done(e.message));
    p.on("exit", (code, sig) => done(code ?? sig));
  });
  p.gone.then(() => (p.over = true));
  return (server = p);
}
async function stop() {
  const p = server;
  if (!p || p.over) return;
  meant = true;
  kill(p.pid);
  await Promise.race([p.gone, sleep(8000)]);
  if (!p.over) p.kill("SIGKILL");
  await Promise.race([p.gone, sleep(3000)]);
}

/** 等它能打开，再看看样式和脚本拿不拿得到。回空的就是好了 */
async function ready(p) {
  const from = `http://127.0.0.1:${PORT}`;
  const get = (u) => fetch(from + u, { signal: AbortSignal.timeout(20000) });
  let page = "";
  for (let i = 0; i < 120 && !page; i++) {
    if (p.over) return "刚启动就停了";
    page = await get("/login").then((r) => (r.ok ? r.text() : ""), () => "");
    if (!page) await sleep(500);
  }
  if (!page) return "一分钟还没准备好";
  const files = [...new Set(page.match(/\/_next\/static\/[^"\\ ]+\.(?:css|js)/g) ?? [])];
  const got = await Promise.all(files.map((f) => get(f).then((r) => r.ok, () => false)));
  if (files.length && !got.includes(false)) return "";
  drop(stampFile); // 页面文件不完整，下次重新构建，不让人对着没样式的页面发愣
  return "页面文件不完整";
}

/* ---------- 换一个启动程序接着干（更新以后，启动程序自己也是新的） ---------- */

let leaving = false;
let shown = false; // 启动成功的话说过了没有
async function handOver() {
  leaving = true;
  await stop();
  await unhang();
  drop(PROC);
  const env = { ...process.env, WORKBENCH_SKIP_UPDATE: "1", WORKBENCH_AGAIN: shown ? "1" : "open" }; // 网页还没打开过的，接手的那个去打开
  if (BG) {
    startHidden(env);
    process.exit(0);
  }
  const p = spawn(process.execPath, [path.join(ROOT, "scripts", "start.mjs")], { stdio: "inherit", env });
  p.on("exit", (code) => process.exit(code ?? 0));
  await new Promise(() => {});
}
/** 新版本用不了，换回上一版 */
async function back(why) {
  say(`\n⚠️  新版本没装成功（${why}），正在换回原来的版本…\n`);
  await stop();
  const sha = version(ROOT);
  step("正在恢复原来的版本");
  goBack(ROOT);
  tell({ failed: { sha, why, at: Date.now() }, version: version(ROOT), last: st.was });
  await handOver();
}

/** 下载并换上新版本。下载时工作台照常开着，换文件时才停。换好了不会回来 */
async function update(to) {
  const d = await download(settings(), to.sha);
  if (d.err) return d.err;
  step("正在更新", "   下载好了，正在换上新版本…");
  await stop();
  await hang();
  try {
    apply(ROOT, d.src, to.sha);
  } catch (e) {
    d.done();
    if (hasPrev(ROOT)) goBack(ROOT);
    return "换文件时出错：" + e.message;
  }
  d.done();
  tell({ version: to.sha, was: st.last, last: { msg: to.msg, at: Date.now() }, next: null, failed: null });
  say(`   已更新到最新版本${to.msg ? "：" + to.msg : ""}\n`);
  await handOver();
}

const settings = () => readJson(SETTINGS, {});
async function check() {
  const s = settings();
  if (!s.updateRepo) return null;
  const n = await latest(ROOT, s);
  const fresh = n.sha && n.sha !== version(ROOT) ? { sha: n.sha, msg: n.msg, news: n.news } : null;
  tell({ checked: Date.now(), err: n.err ?? "", next: n.err ? st.next : fresh });
  return n.err ? { err: n.err } : fresh;
}

/* ========== 从这里开始跑 ========== */

if (!process.env.WORKBENCH_AGAIN) {
  say("========================================");
  say("        小红书爆款工作台 · 启动中");
  say("========================================\n");
}

// 1. Node 版本：需要 22.13+（内置 SQLite 数据库）
const [maj, min] = process.versions.node.split(".").map(Number);
if (maj < 22 || (maj === 22 && min < 13)) {
  say(`\n❌ Node.js 版本太旧（当前 ${process.versions.node}），请到 https://nodejs.org/zh-cn 下载安装最新的 LTS 版本后再双击启动。\n`);
  pause();
  process.exit(1);
}

putBat();

// 开了「开机自动运行」的，双击启动就是把后台那个叫起来，不另开一个
if (!BG && autoOn()) {
  register(); // 程序文件夹挪过地方的话，顺手改对
  const up = () => fetch(`http://127.0.0.1:${PORT}/login`, { signal: AbortSignal.timeout(15000) }).then((r) => r.ok, () => false);
  if (boss()?.bg && (readJson(STATUS)?.state === "busy" || (await up()))) say("工作台已经在后台运行。");
  else {
    say("正在后台启动工作台…");
    startHidden();
  }
  if (await waitHidden(say)) {
    say("\n✅ 可以用了，这个窗口可以关掉。\n");
    addresses().forEach((l) => say(l));
    say("\n   要重新启动或者更新，到网页的「设置」里点；不想后台运行了，双击「开机自动运行.bat」。\n");
    openPage();
    process.exit(0);
  }
  say("\n❌ 后台的工作台没启动好。把这个窗口截图，再看一下「爆款工作台数据\\运行\\运行记录.txt」最后几行。\n");
  process.exit(1);
}

// 2. 上一个还开着就先停掉。它不停，新版本的页面文件它读不到，打开只有文字没有样式，也点不动
// 先请管着它的启动程序自己退出，不然它会以为工作台意外停了，又开一个
const other = boss();
if (other) {
  say("⏹  上一个工作台还开着，正在关掉它…");
  saveJson(ASK, { do: "quit" });
  for (let i = 0; i < 24 && boss(); i++) await sleep(500);
  if (boss()) kill(other.pid);
}
if (await portBusy()) {
  if (!other) say("⏹  上一个工作台还开着，正在关掉它…");
  oldServers().forEach(kill);
  for (let i = 0; i < 20 && (await portBusy()); i++) await sleep(500);
  while (await portBusy()) {
    say(`\n❌ 上一个工作台还开着，没能自动关掉。先把其他黑色窗口都关了，再双击启动；还不行就重启一下电脑。（${PORT} 端口被占用）\n`);
    if (!BG) {
      pause();
      process.exit(1);
    }
    tell({ state: "err", text: "无法启动，端口被其他程序占用" });
    await sleep(60000);
  }
}
if (other) say("   关好了\n");
drop(ASK);
saveJson(PROC, { pid: process.pid, bg: BG, root: ROOT, at: Date.now() });
tell({});
await hang();
const bye = async () => {
  if (leaving) return;
  leaving = true;
  await stop();
  if (readJson(PROC)?.pid === process.pid) drop(PROC);
  process.exit(0);
};
for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(s, bye);

// 3. 旧配置、数据、密钥
fs.mkdirSync(HOME, { recursive: true });
// 把旧版放在程序文件夹里的配置（.env.local）和数据（data）搬到固定位置，只搬一次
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


// 4. 自动更新（设置.json 里填了更新源才会检查）
if (!process.env.WORKBENCH_SKIP_UPDATE && settings().updateRepo) {
  step("正在检查更新", "🔄 检查更新…");
  const n = await check();
  if (n?.err) say(`   ${n.err}，先用当前版本\n`);
  else if (!n) say("   已经是最新版本\n");
  else if (st.failed?.sha === n.sha) say("   最新的版本上次没装成功，先用当前版本\n"); // 不然每次开机都要白等一遍
  else {
    say("   有新版本，正在下载…");
    const err = await update(n);
    say(`   ${err}，先用当前版本\n`);
  }
}
delete process.env.WORKBENCH_SKIP_UPDATE;

// 5. 准备好，跑起来，然后一直看着
let poor = 0; // 连着几次没起来，或者起来没几分钟又停
const WAIT = [1, 3, 10, 30, 60];

const about = () => {
  if (shown || BG) return;
  shown = true;
  say("\n✅ 工作台已启动！\n");
  addresses().forEach((l) => say(l));
  say("\n   · 同事要和这台电脑连同一个 Wi-Fi / 网络，不在一个地方的打不开");
  say("   · 同事打开一直转圈？多半是被防火墙拦住了：双击「允许局域网访问.bat」，弹窗点「是」");
  say(`   · 配置和数据在：${HOME}（每天自动备份）`);
  if (isWin) say("   · 不想每次都双击启动、留着这个窗口？双击「开机自动运行.bat」");
  if (!settings().aiApiKey) say("   · 第一次使用：先在网页上创建管理员账号，再到「设置」里填大模型 API Key");
  say("\n   ⚠️  这个窗口不要关，关掉工作台就停了。\n");
  if (process.env.WORKBENCH_AGAIN !== "1") openPage();
};

/** 网页、别的窗口要我们做的事 */
let doing = false;
async function asked() {
  if (doing || leaving || !fs.existsSync(ASK)) return;
  doing = true;
  const a = readJson(ASK);
  drop(ASK);
  try {
    if (a?.do === "quit") {
      say("\n工作台换到别的窗口或者后台运行了，这个窗口可以关掉。\n");
      await bye();
    } else if (a?.do === "check") await check();
    else if (a?.do === "restart" && st.state === "run") {
      say("\n网页上点了重新启动…");
      step("正在重新启动");
      await handOver();
    } else if (a?.do === "update" && st.state === "run") {
      const n = await check();
      if (n?.err) tell({ failed: { sha: "", why: n.err, at: Date.now() } });
      else if (n) {
        say("\n网页上点了更新，正在下载新版本…");
        tell({ text: "正在下载新版本" });
        const err = await update(n);
        say(`   ${err}`);
        tell({ failed: { sha: n.sha, why: err, at: Date.now() } });
        if (server?.over) await handOver(); // 换文件时停掉了，重新开起来
        tell({ state: "run", text: "" });
      }
    }
  } catch (e) {
    log("做网页上点的事时出错：" + (e?.stack || e));
  } finally {
    doing = false;
  }
}
setInterval(asked, 1000);
setInterval(() => st.state === "run" && !doing && !leaving && Date.now() - st.checked > (st.err ? 5 : 30) * 60000 && check().catch(() => {}), 60000);

while (!leaving) {
  try {
    await hang();
    await prepare();
  } catch (e) {
    if (leaving) break;
    if (hasPrev(ROOT)) await back(e.web ?? e.message);
    say(`\n❌ ${e.message}\n`);
    if (!BG) {
      await unhang();
      drop(PROC);
      pause();
      process.exit(1);
    }
    tell({ state: "err", text: "未能启动，稍后自动重试" });
    await sleep(5 * 60000);
    continue;
  }
  if (leaving) break;
  step(poor ? "正在重新启动" : "正在启动");
  await unhang();
  const from = Date.now();
  const p = serve();
  const wrong = await ready(p);
  if (leaving) break;
  if (!wrong) {
    if (poor) say(`✅ ${new Date().toLocaleTimeString("zh-CN", { hour12: false })} 已经重新打开，可以接着用。\n`);
    if (hasPrev(ROOT)) dropPrev(ROOT);
    tell({ state: "run", text: "", version: version(ROOT) });
    log("工作台已启动");
    about();
    if (!st.checked) check().catch(() => {}); // 刚更新完、重新启动过的，网页上马上能看到是不是最新的
  } else {
    if (hasPrev(ROOT) && poor >= 1) await back("新版本无法启动，请联系技术人员");
    await stop();
  }
  const code = await p.gone;
  if (leaving || (meant && !wrong)) {
    if (leaving) break;
    // 是更新那边停的，等它做完
    while (doing && !leaving) await sleep(500);
    continue;
  }
  if (Date.now() - from > 5 * 60000) poor = 0;
  const wait = WAIT[Math.min(poor, WAIT.length - 1)];
  poor++;
  if (!wrong) tell({ stops: [{ at: Date.now(), code: String(code) }, ...st.stops].slice(0, 20) });
  say(`\n⚠️  ${new Date().toLocaleTimeString("zh-CN", { hour12: false })} 工作台${wrong ? `没启动好（${wrong}）` : `自己停了（代码 ${code}）`}，${wait} 秒后自动重新打开…`);
  tell({ state: "busy", text: "正在重新启动" });
  await hang();
  await sleep(wait * 1000);
}
await new Promise(() => {}); // 交给接手的那个，或者正在退出
