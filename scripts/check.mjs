// 次图验收：把素材库里的资料在每种样式里真排一遍，量出毛病，存成成绩表。
// 量法和网页里的“体检”（/check）是同一份（public/flow/check.js），这里只是开几个窗口一起跑，再和上一次比。
//
//   node scripts/check.mjs 成绩.json                 跑一遍，存成绩
//   node scripts/check.mjs 成绩.json --against 旧.json  跑完和旧成绩比，变差了就报错退出
//
// 要先把工作台开起来（npm run build 再 npm start），里面要有资料。资料不放在仓库里。
// 环境变量：WB 网址（默认 http://localhost:3000），WB_USER、WB_PASS 登录名和密码，
// LAY 知识点强制用哪种排版（A 讲义、B 紧凑、C 双栏、D 左标题右正文、E 宽松），不给就用每份资料自己该用的那种。
// E 宽松是照新笔记查的（重新编号、题库只出选择题、时政也排成宽松），张数和别的排版不一样，不要拿去和别的排版的成绩比。
// PLAYWRIGHT 装着 playwright 的 node_modules 目录，CHROME 浏览器路径，TABS 开几个窗口（默认 4）。
import fs from "node:fs";
import { createRequire } from "node:module";

const [out, flag, old] = process.argv.slice(2);
if (!out || (flag && (flag !== "--against" || !old))) {
  console.error("用法：node scripts/check.mjs 成绩.json [--against 旧成绩.json]");
  process.exit(2);
}
const URL0 = process.env.WB || "http://localhost:3000";
const TABS = +process.env.TABS || 4;
const { chromium } = createRequire((process.env.PLAYWRIGHT || process.cwd() + "/node_modules") + "/x.js")("playwright");

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
const login = await ctx.request.post(URL0 + "/api/login", { data: { name: process.env.WB_USER, password: process.env.WB_PASS } });
if (!login.ok()) {
  console.error("登录不上，看看 WB_USER 和 WB_PASS");
  process.exit(2);
}

/** 开一个窗口，查分给它的那几种样式。卷子的版式只让第一个窗口查 */
const runTab = async (stys, withPapers) => {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.error("网页报错：", e.message.slice(0, 300)));
  await page.goto(`${URL0}/check?auto=1&sty=${stys.join(",")}&pap=${withPapers ? 1 : 0}${process.env.LAY ? "&lay=" + process.env.LAY : ""}`);
  let frame;
  while (!(frame = page.frames().find((f) => /check\.html/.test(f.url())))) await page.waitForTimeout(100);
  await frame.waitForFunction(() => window.__done, null, { timeout: 20 * 60 * 1000, polling: 500 });
  const r = await frame.evaluate(() => window.__done);
  await page.close();
  return r.pages;
};

const t0 = Date.now();
const first = await ctx.newPage();
await first.goto(URL0 + "/check");
let f0;
while (!(f0 = first.frames().find((f) => /check\.html/.test(f.url())))) await first.waitForTimeout(100);
const names = await f0.evaluate(() => Object.fromEntries([...window.frameElement.__flow.styles, ...window.frameElement.__flow.papers]));
const stys = await f0.evaluate(() => window.frameElement.__flow.styles.map((s) => s[0]));
await first.close();
const groups = Array.from({ length: Math.min(TABS, stys.length) }, (_, i) => stys.filter((_, k) => k % TABS === i));
const pages = (await Promise.all(groups.map((g, i) => runTab(g, i === 0)))).flat();
await browser.close();
fs.writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), pages }));

/* ---------- 加起来，说结果 ---------- */
/* 没上图的字只看整份连着排的那一遍；空四分之一以上不算每份资料的最后一张 */
const sum = (list) => {
  const o = { pages: list.length, flow: 0, torn: 0, pile: 0, over: 0, drift: 0, fail: 0, gap: 0, all: 0, gone: 0, miss: new Set() };
  for (const r of list) {
    o.pile += r.pile ? 1 : 0;
    o.over += r.over ? 1 : 0;
    o.drift += r.drift ? 1 : 0;
    o.fail += r.fail ? 1 : 0;
    o.torn += r.torn ? 1 : 0;
    o.gap += r.gap > 25 && !r.end ? 1 : 0;
    if (r.flow) {
      o.flow++;
      o.all += r.all;
    }
    o.gone += r.gone;
    for (const c of r.miss) o.miss.add(c);
  }
  return o;
};
const line = (name, o) => `${name}：${o.pages} 张（整份连着排 ${o.flow} 张），字叠在一起 ${o.pile}，字跑到图外 ${o.over}，比排版时多折行 ${o.drift}，没排出来 ${o.fail}，空四分之一以上 ${o.gap}，一道题拆成两张 ${o.torn}，没上图的字 ${o.all ? ((o.gone / o.all) * 100).toFixed(1) + "%" : "不算"}${o.miss.size ? "，字体里没有的字 " + [...o.miss].join("") : ""}`;
console.log(`用了 ${Math.round((Date.now() - t0) / 1000)} 秒`);
console.log(line("全部", sum(pages)));
for (const k of [...new Set(pages.map((r) => r.sty))]) console.log(line(names[k] || k, sum(pages.filter((r) => r.sty === k))));

/* ---------- 和上一次比 ---------- */
if (old) {
  const key = (r) => `${r.id}|${r.sty}|${r.at}`;
  const was = new Map(JSON.parse(fs.readFileSync(old, "utf8")).pages.map((r) => [key(r), r]));
  const say = (r) => `${r.name} · ${names[r.sty] || r.sty} · ${r.at}`;
  const worse = [];
  let changed = 0, both = 0;
  for (const r of pages) {
    const w = was.get(key(r));
    if (!w) continue;
    both++;
    if (w.hash !== r.hash) changed++;
    const why = [r.fail && !w.fail && "排不出来了", r.pile > w.pile && "字叠在一起", r.over > w.over && "字跑到图外", r.drift > (w.drift ?? r.drift) && "比排版时多折了行", r.gone > w.gone && `没上图的字从 ${w.gone} 变成 ${r.gone}`, r.gap > 25 && !r.end && w.gap <= 25 && "空出四分之一以上", r.torn && !w.torn && "拆开了一道题", r.miss.some((c) => !w.miss.includes(c)) && "多了字体里没有的字"].filter(Boolean);
    if (why.length) worse.push(`${say(r)}：${why.join("，")}`);
  }
  console.log(`\n和旧成绩比：两边都有的 ${both} 张，画面变了 ${changed} 张，变差 ${worse.length} 张。${pages.length - both ? `新多出 ${pages.length - both} 张没法比。` : ""}`);
  for (const t of worse.slice(0, 40)) console.log("  " + t);
  if (worse.length > 40) console.log(`  ……还有 ${worse.length - 40} 张`);
  if (worse.length) process.exit(1);
}
