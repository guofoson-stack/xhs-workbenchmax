// 考情雷达：检查档案里的网页还在不在。src/lib/kaoqing.ts 单独开一个进程来跑它，
// 一次要访问上千个网站，万一把进程弄崩了，停的是它，不是工作台。
// 标准输入是网址清单（JSON），每查一个先报一行 {u}，查完再报一行 {u, r}
let text = "";
for await (const c of process.stdin) text += c;
const wait = JSON.parse(text);
const say = (v) => process.stdout.write(JSON.stringify(v) + "\n");

/** 只认得出“确实没了”的：404、410、域名没了。拦机器访问的、打开慢的不算坏 */
async function look(u) {
  try {
    const r = await fetch(u, { redirect: "follow", signal: AbortSignal.timeout(15000), headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36", Accept: "text/html,*/*" } });
    r.body?.cancel().catch(() => {});
    return r.status === 404 || r.status === 410 ? "gone" : "ok";
  } catch (e) {
    return e.cause?.code === "ENOTFOUND" ? "nohost" : "ok";
  }
}
async function one() {
  for (let u = wait.pop(); u; u = wait.pop()) {
    say({ u });
    say({ u, r: await look(u) });
  }
}
await Promise.all([one(), one(), one(), one()]);
