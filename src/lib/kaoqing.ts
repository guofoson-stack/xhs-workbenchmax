import "server-only";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { WORKBENCH_HOME, readSettings } from "@/lib/config";
import type { KqDoc, KqItem, KqStat, KqState } from "@/lib/kaoqingTypes";

/**
 * 考情雷达：考情档案存在一个 GitHub 私有仓库里，主机隔一会儿看一眼，有新的就取回来。
 * 取回来的放在「爆款工作台数据\考情雷达\」，断网时照样能看。
 * 仓库里每份档案是「档案/名字.md」，开头几行是简称、地区、笔试时间这些，后面是正文。
 */
const HOME = path.join(/*turbopackIgnore: true*/ WORKBENCH_HOME, "考情雷达");
const DOCS = path.join(/*turbopackIgnore: true*/ HOME, "档案");
const STATE = path.join(/*turbopackIgnore: true*/ HOME, "状态.json");
const LINKS = path.join(/*turbopackIgnore: true*/ HOME, "链接.json");
const API = process.env.WORKBENCH_UPDATE_API || "https://api.github.com";
const EVERY = 10 * 60000; // 有人打开时，最多十分钟看一次有没有新的

type State = { sha: string; at: string; tried: number; err: string };
type Links = Record<string, { ok: boolean; at: number }>;
const json = <T,>(f: string, no: T): T => {
  try {
    return JSON.parse(fs.readFileSync(f, "utf8")) as T;
  } catch {
    return no;
  }
};
const save = (f: string, v: unknown) => {
  fs.mkdirSync(HOME, { recursive: true });
  fs.writeFileSync(f + ".tmp", JSON.stringify(v));
  fs.renameSync(f + ".tmp", f);
};
const state = () => json<State>(STATE, { sha: "", at: "", tried: 0, err: "" });

export const kqId = (file: string) => createHash("sha1").update(file).digest("hex").slice(0, 10);

/** 「哪一场，时长|单选,60题,60分|作文,,40分」，几套卷用 || 隔开 */
const paperOf = (s = "") =>
  s
    .split("||")
    .map((t) => {
      const [title, ...rows] = t.split("|").map((c) => c.trim());
      return { title, rows: rows.map((l) => l.split(",").map((c) => c.trim())).filter((l) => l.length === 3 && l[0]) };
    })
    .filter((t) => t.rows.length);

/** 开头的「字段: 内容」和正文分开 */
export function parseKq(file: string, raw: string): KqDoc {
  const m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(raw);
  const f: Record<string, string> = {};
  for (const l of (m?.[1] ?? "").split(/\r?\n/)) {
    const i = l.indexOf(":");
    if (i > 0) f[l.slice(0, i).trim()] = l.slice(i + 1).trim();
  }
  const body = m ? raw.slice(m[0].length) : raw;
  const day = (s = "") => (/^\d{4}-\d\d-\d\d$/.test(s) ? s : "");
  return {
    id: kqId(file),
    name: f.name || file,
    region: f.region || "",
    type: f.type || "其他",
    date: day(f.date),
    note: f.note || "",
    what: f.what || "",
    form: f.form || "",
    paper: paperOf(f.paper),
    change: f.change || "",
    added: day(f.added) || day(f.updated),
    updated: day(f.updated),
    was: /^[^@]*@\d{4}-\d\d-\d\d$/.test(f.was ?? "") ? { date: day(f.was.split("@")[0]), at: f.was.split("@")[1] } : null,
    part: f.part ? kqId(f.part) : "",
    body,
  };
}

let cache: { key: string; docs: KqDoc[] } | null = null;
function docs(): KqDoc[] {
  let files: string[] = [];
  try {
    files = fs.readdirSync(DOCS).filter((f) => f.endsWith(".md"));
  } catch {}
  const key = files.map((f) => f + fs.statSync(path.join(DOCS, f)).mtimeMs).join("|");
  if (cache?.key !== key) cache = { key, docs: files.map((f) => parseKq(f.slice(0, -3), fs.readFileSync(path.join(DOCS, f), "utf8"))) };
  return cache.docs;
}

/** 列表。搜索时正文里提到的也算，带一小段原文 */
export function kqList(q = ""): KqItem[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const all = docs();
  const main = new Map(all.filter((d) => !d.part).map((d) => [d.id, d]));
  const got = new Map<string, KqItem>();
  for (const { body, ...d } of all) {
    const top = [d.name, d.region, d.type, d.what, d.form].join(" ").toLowerCase();
    const low = body.toLowerCase();
    if (!words.every((w) => top.includes(w) || low.includes(w))) continue;
    // 补充材料不单独列，算在主档案上
    const at = d.part && main.get(d.part);
    const inName = words.every((w) => top.includes(w));
    let hit = "";
    if (words.length && !inName) {
      const w = words.find((x) => !top.includes(x))!;
      const i = low.indexOf(w);
      hit = plain(body.slice(Math.max(0, i - 60), i + 90)).slice(0, 110);
    }
    const id = at ? at.id : d.id;
    const old = got.get(id);
    if (old && !old.hit) continue;
    const item: Partial<KqDoc> = { ...(at || d) };
    delete item.body;
    got.set(id, { ...(item as KqItem), hit });
  }
  return [...got.values()];
}
/** 顶上的几个数，按全部考情算，不跟着筛选变 */
export function kqStat(today: string): KqStat {
  const all = docs().filter((d) => !d.part);
  const ref = ({ id, name }: KqDoc) => ({ id, name });
  const until = (n: number) => {
    const end = new Date(Date.parse(today) + n * 86400000).toISOString().slice(0, 10);
    return all.filter((d) => d.date >= today && d.date <= end).length;
  };
  const last = all.reduce((m, d) => (d.added > m ? d.added : m), "");
  return {
    total: all.length,
    added: all.filter((d) => d.added === today).map(ref),
    updated: all.filter((d) => d.updated === today && d.added < today).map(ref),
    month: all.filter((d) => d.added.startsWith(today.slice(0, 7))).length,
    week: until(7),
    next30: until(30),
    last,
    recent: all.filter((d) => d.added === last).map(ref),
  };
}
const plain = (s: string) =>
  s
    .replace(/\]\([^)]*\)?/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[[\]*`#|>]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function kqDoc(id: string) {
  const all = docs();
  const d = all.find((x) => x.id === id);
  if (!d) return null;
  const links = json<Links>(LINKS, {});
  const urls = urlsOf(d.body);
  return {
    doc: d,
    parts: all.filter((x) => x.part && x.part === d.id).map(({ id, name }) => ({ id, name })),
    main: d.part ? (all.filter((x) => x.id === d.part).map(({ id, name }) => ({ id, name }))[0] ?? null) : null,
    dead: urls.filter((u) => links[u]?.ok === false),
  };
}

/* ---------- 取新的 ---------- */
let running: Promise<void> | null = null;

export function kqState(): KqState {
  const s = state();
  return { at: s.at, err: s.err, ready: !!readSettings().kqToken, busy: !!running };
}

/** 打开页面时顺手看一眼，不让人等 */
export function kqPeek() {
  if (readSettings().kqToken && Date.now() - state().tried > EVERY) kqSync().catch(() => {});
}

export function kqSync(): Promise<void> {
  running ??= pull().finally(() => (running = null));
  return running;
}

async function pull() {
  const { kqRepo: repo, kqToken } = readSettings();
  const old = state();
  const fail = (err: string) => {
    save(STATE, { ...old, tried: Date.now(), err });
    throw new Error(err);
  };
  if (!kqToken) return fail("尚未配置访问令牌，请管理员在“设置”中填写");
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return fail("数据仓库格式有误，应为“用户名/仓库名”");
  const headers = { "User-Agent": "xhs-workbench", Accept: "application/vnd.github+json", Authorization: `Bearer ${kqToken}` };
  const get = (p: string, ms: number) => fetch(`${API}/repos/${repo}/${p}`, { headers, redirect: "follow", signal: AbortSignal.timeout(ms) }).catch(() => null);
  const r = await get("commits/HEAD", 15000);
  if (!r) return fail("无法连接数据源，当前显示上次同步的内容");
  if (r.status === 401) return fail("访问令牌无效或已过期，请管理员在“设置”中更换");
  if (r.status === 404 || r.status === 403) return fail("访问令牌无权读取数据仓库，请检查权限");
  if (!r.ok) return fail(`数据同步失败（错误码 ${r.status}）`);
  const sha = ((await r.json()) as { sha: string }).sha;
  if (sha !== old.sha || !fs.existsSync(DOCS)) {
    const z = await get(`zipball/${sha}`, 120000);
    if (!z?.ok) return fail("数据下载失败，请稍后重试");
    const zip = await JSZip.loadAsync(await z.arrayBuffer()).catch(() => null);
    const files = Object.values(zip?.files ?? {}).filter((f) => !f.dir && /^[^/]+\/档案\/[^/\\]+\.md$/.test(f.name));
    if (!files.length) return fail("数据仓库中暂无考情档案");
    fs.mkdirSync(DOCS, { recursive: true });
    const keep = new Set<string>();
    for (const f of files) {
      const name = path.basename(f.name);
      const text = await f.async("string");
      const to = path.join(DOCS, name);
      keep.add(name);
      if (!fs.existsSync(to) || fs.readFileSync(to, "utf8") !== text) fs.writeFileSync(to, text);
    }
    for (const f of fs.readdirSync(DOCS)) if (!keep.has(f)) fs.rmSync(path.join(DOCS, f));
  }
  save(STATE, { sha, at: new Date().toISOString(), tried: Date.now(), err: "" });
  checkLinks().catch(() => {});
}

/* ---------- 查链接 ---------- */
/** 只认得出“确实没了”的：404、410、域名没了。拦机器访问的、打开慢的不算坏 */
const urlsOf = (body: string) => [
  ...new Set([...body.matchAll(/\]\((https?:\/\/(?:[^()\s]|\([^()\s]*\))+)\)|(https?:\/\/[^\s)\]）】｜|，。；、"”、<>《》]+)/g)].map((m) => m[1] ?? m[2])),
];
let checking = false;
async function checkLinks() {
  if (checking) return;
  checking = true;
  try {
    const links = json<Links>(LINKS, {});
    const now = Date.now();
    const wait = [...new Set(docs().flatMap((d) => urlsOf(d.body)))].filter((u) => {
      const l = links[u];
      // 小红书要登录才能看，程序查不出来；坏的过一周再查一次，好的过一个月
      return !/xiaohongshu\.com/.test(u) && (!l || now - l.at > (l.ok ? 30 : 7) * 86400000);
    });
    let n = 0;
    const lost: string[] = [];
    const one = async () => {
      for (let u = wait.pop(); u; u = wait.pop()) {
        const r = await look(u);
        if (r === "nohost") lost.push(u);
        else links[u] = { ok: r === "ok", at: Date.now() };
        if (++n % 40 === 0) save(LINKS, links);
      }
    };
    await Promise.all([one(), one(), one(), one()]);
    // 大半网址都找不到主机，是这台电脑断网了，不是网页没了，这次不算
    if (lost.length * 2 < n) for (const u of lost) links[u] = { ok: false, at: Date.now() };
    if (n) save(LINKS, links);
  } finally {
    checking = false;
  }
}
async function look(u: string): Promise<"ok" | "gone" | "nohost"> {
  try {
    const r = await fetch(u, { redirect: "follow", signal: AbortSignal.timeout(15000), headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36", Accept: "text/html,*/*" } });
    r.body?.cancel().catch(() => {});
    return r.status === 404 || r.status === 410 ? "gone" : "ok";
  } catch (e) {
    return (e as { cause?: { code?: string } }).cause?.code === "ENOTFOUND" ? "nohost" : "ok";
  }
}
