import "server-only";
import { readSettings } from "@/lib/config";
import { all, get, newId, parseJsonCol, run, tx } from "@/lib/db";
import { runChecks } from "@/lib/checks";
import { bare, isShortFact, isShortQuiz, quizLines, toFact } from "@/lib/draw/blocks";
import { MAX_IMGS, PAPERS, STYS, isKind, kindOf, type KindName, type Lay, type Mode, type Sty } from "@/lib/draw/meta";
import { draftBody, draftTags, draftTitles } from "@/lib/draftCopy";
import { isCurrent, parseInfo, progressOf, todayStr } from "@/lib/examInfo";
import { shortExam } from "@/lib/examName";
import { cleanMan } from "@/lib/man";
import type { End, ExamRow, Hit, Kit, NoteCard, NoteFull, Photo, Row, Seg, Spec, Subject, Use, UseSet } from "@/lib/factoryTypes";
import { STEPS, SUBJECTS } from "@/lib/factoryTypes";
import { listPapers } from "@/lib/papers";
import { picSize } from "@/lib/picSize";
import { allRules } from "@/lib/sensitiveStore";
import { HttpError, type User } from "@/lib/session";
import { READER, type Kind, type PieceBody, type PieceRow } from "@/lib/sourceTypes";
import { benchOf, canEdit, examOf, factsOf, log, patchTicket, ticketOf, type TicketDb } from "@/lib/tickets";

/** 组装台的数据：内容库里有哪些段、谁用过哪些、一篇笔记现在什么样 */

const dayAgo = (n: number) => new Date(Date.now() - n * 86400000).toLocaleDateString("sv-SE");

/* ================= 内容 ================= */

interface SrcDb {
  id: string;
  name: string;
  kind: "note" | "quiz";
  subject: string | null;
  area: string | null;
  label: string | null;
  exam_id: string | null;
  rev: string;
}
export const subjectOf = (s: { subject: string | null; kind: string; name: string }): Subject =>
  SUBJECTS.includes(s.subject as Subject) ? (s.subject as Subject) : s.kind === "quiz" || /时政|时事|热点/.test(s.name) ? "时政" : /省情/.test(s.name) ? "省情" : /市情|区情|县情/.test(s.name) ? "市情" : /判断|推理|数量|资料分析|言语|行测|职测|图形|逻辑/.test(s.name) ? "行测" : /公基|法律|常识|马克思|哲学|经济|公文|管理|历史|党/.test(s.name) ? "公基" : "其他";

/** 资料叫什么。没起过名字的旧资料按原来的分类叫，省情市情带上是哪里的 */
export function labelOf(s: { label: string | null; subject: string | null; area: string | null; kind: string; name: string }): string {
  if (s.label?.trim()) return s.label.trim();
  const sub = subjectOf(s);
  return sub === "省情" || sub === "市情" ? (s.area ?? "") + sub : sub;
}

/** 印在图上的标题：文件名去掉页数、年月、版本这类字。剩下的太长或者不成话，就用这份资料叫什么 */
export const shortOf = (name: string, label = "") => {
  const s = name
    .replace(/\.(pdf|docx?)$/i, "")
    .replace(/[（(【[].*?[)）\]】]/g, "")
    .replace(/[《》“”"_-]/g, "")
    .replace(/\d+\s*(页|题|道)|三色笔记|三色|新版|完整版|电子版|背诵版|高频常识|高频考点|讲义|笔记|重点/g, "")
    .replace(/(?:20)?\d\d\s*年(?:\s*\d{1,2}\s*月)?(?:\s*\d{1,2}\s*日)?|\d{1,2}\s*月(?:\s*\d{1,2}\s*日)?|20\d\d版?/g, "")
    .replace(/\s+/g, "")
    .replace(/^[—–~至到和与及、，,.·]+|[—–~至到和与及、，,.·]+$/g, "")
    .replace(/非法$/, "常识");
  const t = s.length >= 2 && s.length <= 12 && !/[—–~]/.test(s) ? s : label || s.slice(0, 10) || name.slice(0, 10);
  return /(题|卷|汇总|速记|清单|手册|大全|合集)$/.test(t) ? t : t + "重点";
};

const FULL = 1000; // 一张图大约放得下多少字
const STEM = /^\s*(\[[a-z]+\])*\s*(\d+[.、．]|【例)/;
/** 表格一行占多少：再短也要占一行多 */
const rowW = (r: (string | null)[]) => Math.max(40, r.reduce((m, c) => m + bare(c ?? "").length, 0) * 1.15);
const weigh = (p: PieceRow) => {
  const b = p.body;
  if (p.t === "img") {
    // 按图排出来大概多高算（和 draw/forms.ts 里定大小的办法一样）
    const m = b.im?.[0];
    const [pw, ph] = m ? (m.pw && m.ph ? [m.pw / 4, m.ph / 4] : [m.x1 - m.x0, m.y1 - m.y0]) : [0, 0];
    if (!(pw > 0 && ph > 0)) return 230;
    return Math.round(Math.min(860, ((pw > 420 ? 1000 : Math.min(640, pw * 1.6)) * ph) / pw) / 1.3) + 40;
  }
  const g = b.g ? b.g.reduce((n, r) => n + rowW(r), 0) : 0;
  return Math.max(16, bare(b.s).length) + g + (b.im?.some((m) => m.y1 - m.y0 > 60) ? 200 : 0);
};
const clip = (s: string, n = 18) => {
  const t = bare(s).replace(/^[（(]?[一二三四五六七八九十\d]+[)）、.．]\s*/, "").replace(/[：:。]$/, "").trim();
  return [...t].length > n ? [...t].slice(0, n - 1).join("") + "…" : t;
};

/** 切成一段一段，每段大约排满一张图。从标题开始切，练习不拆开 */
export function noteSegs(rows: PieceRow[]): Seg[] {
  const l = rows.filter((p) => !p.off && p.t !== "h0" && p.t !== "q");
  const out: Seg[] = [];
  let from = 0;
  let w = 0;
  let quiz = false;
  let head = "";
  let headAt = 0;
  // 这一段是从一张长表的中间起的：起点记成“第几段.第几行”，比如 12.008 是第 12 段那张表的第 8 行
  let mid: number | null = null;
  const push = (to: number, end?: number) => {
    const part = l.slice(from, to);
    if (!part.length) return;
    const h = part.find((p) => /^h/.test(p.t) || p.t === "ex");
    const own = h && part.indexOf(h) <= 2 ? clip(h.body.s) : "";
    out.push({ a: mid ?? part[0].n, b: end ?? part[part.length - 1].n, title: mid != null ? (head ? clip(head, 14) : clip((part[0].body.g?.[0] ?? []).join(" "))) + "（接着）" : own || (head ? clip(head, 14) + "（接着）" : clip(part[0].body.s)) });
    mid = null;
  };
  l.forEach((p, i) => {
    const isHead = /^h/.test(p.t);
    if (p.t === "ex") quiz = true;
    else if (isHead) quiz = false;
    const start = isHead || p.t === "ex" || (quiz ? STEM.test(p.body.s) : p.t !== "tip" && p.t !== "img" && !p.body.cap);
    const joint = i && /^h|ex/.test(l[i - 1].t); // 刚起了标题就别切
    if (i > from && start && !joint && ((isHead && w >= FULL * 0.95) || w >= FULL * 1.25)) {
      push(i);
      from = i;
      w = 0;
      if (headAt < i) head = l.slice(0, i).findLast((x) => /^h/.test(x.t))?.body.s ?? "";
      headAt = i;
    }
    const g = p.t === "tb" && !p.body.im?.length ? p.body.g : null;
    if (!g || g.length < 9 || g.length > 999 || weigh(p) < FULL * 1.1) {
      w += weigh(p);
      return;
    }
    // 一张图放不下的长表：分成几段接着排，表头每段都带上。不然只有前面一截能上图
    let room = Math.max(FULL * 0.35, FULL - w);
    let acc = rowW(g[0]);
    let since = 0;
    for (let r = 1; r < g.length; r++) {
      if (acc + rowW(g[r]) > room && since >= 4 && g.length - r >= 3) {
        push(i + 1, Number((p.n + r / 1000 - 0.0005).toFixed(4)));
        head = l.slice(0, i + 1).findLast((x) => /^h/.test(x.t))?.body.s ?? "";
        headAt = i;
        from = i;
        mid = Number((p.n + r / 1000).toFixed(3));
        room = FULL * 0.9;
        acc = rowW(g[0]);
        since = 0;
      }
      acc += rowW(g[r]);
      since++;
    }
    w = acc;
  });
  // 最后剩一小点就不单独成一张；剩大半张的，往前多带几条，把这一张排满
  if (w >= FULL * 0.45 || !out.length) {
    if (out.length && w < FULL * 1.25 && mid == null) {
      const prev = l.findIndex((p) => p.n === out[out.length - 1].a);
      const ok = (i: number) => /^h/.test(l[i].t) || (l[i].t === "p" && !/^h|ex/.test(l[i - 1].t));
      let best = 0;
      for (let i = from - 1, x = w; i > prev && x < FULL * 1.6; i--) {
        x += weigh(l[i]);
        if (x < FULL * 1.25 || !ok(i)) continue;
        best ||= i;
        if (/^h/.test(l[i].t)) {
          best = i;
          break;
        }
      }
      if (best) {
        from = best;
        head = l.slice(0, best).findLast((x) => /^h/.test(x.t))?.body.s ?? "";
      }
    }
    push(l.length);
  }
  return out;
}
/** 时政：速记一段 24 条；题目按排出来几行切，一段大约一张图，短题最多 14 道，长题少一些 */
const QUIZ_FULL = 37.5;
function quizSegs(rows: PieceRow[], mode: "S" | "Q"): Seg[] {
  const l = rows.map((p) => toFact(p)).filter((x) => x !== null).filter(mode === "S" ? isShortFact : isShortQuiz);
  const [most, full] = mode === "S" ? [24, Infinity] : [14, QUIZ_FULL];
  const sum = (from: number, to: number) => l.slice(from, to).reduce((n, x) => n + quizLines(x), 0);
  /** 每一段从第几条开始 */
  const cuts: number[] = [];
  for (let i = 0; i < l.length; ) {
    let [n, w] = [0, 0];
    while (n < most && i + n < l.length && (!n || w + quizLines(l[i + n]) <= full)) w += quizLines(l[i + n++]);
    if (cuts.length && n < most / 2 && mode === "S") return done(i);
    cuts.push(i);
    i += n;
  }
  // 最后剩几道不够一张：和前一张匀一匀，不丢题，也不空半张
  if (cuts.length > 1 && l.length - cuts[cuts.length - 1] < most / 2 && sum(cuts[cuts.length - 1], l.length) < full / 2) {
    const from = cuts[cuts.length - 2];
    const half = sum(from, l.length) / 2;
    let k = l.length - 1;
    while (k > from + 1 && sum(k, l.length) < half) k--;
    cuts[cuts.length - 1] = k;
  }
  return done(l.length);

  function done(end: number): Seg[] {
    return cuts.map((from, i) => {
      const to = cuts[i + 1] ?? end;
      const [x, y] = [l[from].d, l[to - 1].d];
      return { a: l[from].n, b: l[to - 1].n, title: x && y ? (x === y ? x : `${x} 到 ${y}`) : `第 ${from + 1} 到 ${to} 条` };
    });
  }
}

const segCache = new Map<string, { rev: string; F: Seg[]; S: Seg[]; Q: Seg[]; chs: string[]; lay: Lay; fit: string }>();
/** 这份资料里什么多：q 例题，f 公式，t 表格，i 图。选样式那步拿它把合适的样式排前面 */
export const fitFor = (rows: PieceRow[]): string => {
  const l = rows.filter((r) => !r.off && r.t !== "q");
  const n = (f: (r: PieceRow) => boolean) => l.filter(f).length;
  return [
    n((r) => r.t === "ex") >= 5 || n((r) => r.t === "p" && /^\s*(\[\w+\])?[A-D][.．、]/.test(r.body.s ?? "")) >= 10 ? "q" : "",
    n((r) => /\[i\d+\]/.test(r.body.s ?? "")) >= 8 ? "f" : "",
    n((r) => r.t === "tb") >= 5 ? "t" : "",
    n((r) => r.t === "img") >= 8 ? "i" : "",
  ].join("");
};
/**
 * 这份资料的知识点默认用哪种排版，照内容挑：
 * 带例题的（行测那种）用紧凑；宽表、图多的用讲义（通栏，最像原文件）；小标题多、每个下面话不长的用左标题右正文；
 * 一条一条都很短的用双栏。拿不准的都是紧凑。修改图片时能换。
 */
export const layFor = (rows: PieceRow[]): Lay => {
  const l = rows.filter((r) => !r.off && r.t !== "q");
  const of = (t: Kind) => l.filter((r) => r.t === t);
  const len = (r: PieceRow) => bare(r.body.s ?? "").length;
  const mid = (v: number[]) => (v.length ? v.sort((a, b) => a - b)[v.length >> 1] : 0);
  const [P, H3, TB] = [of("p"), of("h3"), of("tb")];
  if (l.length < 12 || of("ex").length >= 5 || P.filter((r) => /^\s*(\[\w+\])?[A-D][.．、]/.test(r.body.s ?? "")).length >= 10) return "B";
  const wide = TB.filter((r) => (r.body.g?.[0]?.length ?? 0) >= 4).length;
  if ((TB.length >= 5 && wide * 3 >= TB.length) || of("img").length * 7 >= l.length) return "A";
  // 每个小标题下面有多少字（表格、图各算 60 字）
  const under: number[] = [];
  let cur = -1;
  for (const r of l) {
    if (/^h\d$|^ex$/.test(r.t)) {
      if (cur >= 0) under.push(cur);
      cur = r.t === "h3" ? 0 : -1;
    } else if (cur >= 0) cur += r.t === "p" || r.t === "tip" ? len(r) : 60;
  }
  if (cur >= 0) under.push(cur);
  if (H3.length >= 8 && H3.length * 8 >= l.length && mid(H3.map(len)) <= 10 && mid(under) <= 220) return "D";
  if (P.length >= 30 && mid(P.map(len)) <= 30 && !wide) return "C";
  return "B";
};
/** 一份资料分成哪几章：有两个以上一级标题就按一级标题分，不然按二级标题分。顺手给每一段记上它在第几章 */
function chapters(rows: PieceRow[], segs: Seg[]): string[] {
  const live = rows.filter((p) => !p.off);
  const heads = ["h1", "h2"].map((t) => live.filter((p) => p.t === t)).find((l) => l.length > 1) ?? [];
  for (const s of segs) {
    const i = heads.findLastIndex((h) => h.n <= Math.floor(s.a));
    if (i >= 0) s.ch = i;
  }
  return heads.map((h) => {
    const t = [...bare(h.body.s).trim()];
    return t.length > 26 ? t.slice(0, 25).join("") + "…" : t.join("");
  });
}
const withSizes = (b: PieceBody): PieceBody => {
  for (const m of b.im ?? []) {
    const z = m.path ? picSize(m.path) : null;
    if (z && z[0] > 0 && z[1] > 0) [m.pw, m.ph] = z;
  }
  return b;
};
export const piecesOf = (id: string): PieceRow[] =>
  all<{ n: number; page: number; type: Kind; body: string; orig: string | null; off: number; warn: string | null }>("select n, page, type, body, orig, off, warn from pieces where source_id = ? order by n", id).map((p) => ({
    n: p.n,
    page: p.page,
    t: p.type,
    body: withSizes(JSON.parse(p.body) as PieceBody),
    edited: !!p.orig,
    off: !!p.off,
    warn: p.warn,
  }));

/** 有几段是“12．【答案】B”这样开头的 */
export const ANSWERS = "(select count(*) from pieces p where p.source_id = s.id and p.off = 0 and p.type <> 'q' and json_extract(p.body, '$.s') glob '[0-9]*答案*')";
/** 像不像一份卷子。只是粗看，真要收的时候再逐题认（reader/paper.ts） */
export const maybePaper = (s: { name: string; kind: string; label: string | null; paper: string | null; answers: number; qs: number }) =>
  !s.paper && !/时政/.test(s.name + (s.label ?? "")) && (s.answers >= 15 || (/真题|押题|模拟卷|试卷/.test(s.name) && s.answers + s.qs >= 15));

/** 能拿来做图的资料。extra 是这篇已经用到的，后来改回没核对也还能显示 */
/** 每份通用资料给哪几个类目用 */
export function catsBySource(): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const r of all<{ source_id: string; cat_id: string }>("select source_id, cat_id from source_cats where cat_id in (select id from cats)")) m.set(r.source_id, [...(m.get(r.source_id) ?? []), r.cat_id]);
  return m;
}
export const catRows = () => all<{ id: string; name: string }>("select id, name from cats order by pos, name");
export function rowsOf(extra: string[] = []): Row[] {
  const check = readSettings().mustCheck;
  const cats = catsBySource();
  const srcs = all<SrcDb & { status: string; past: number; ver: number; format: string; paper: string | null; answers: number; qs: number }>(
    `select s.id, s.name, s.kind, s.subject, s.area, s.label, s.exam_id, s.status, s.past, s.ver, s.format, s.paper, ${ANSWERS} as answers,
       (select count(*) from pieces p where p.source_id = s.id and p.off = 0 and p.type = 'q') as qs,
       (select count(*) || '.' || coalesce(sum(length(p.body)), 0) || '.' || coalesce(sum(length(p.type)), 0) || '.' || coalesce(sum(p.off * (p.n + 1)), 0) || '.' || coalesce(max(p.edited_at), '') from pieces p where p.source_id = s.id) as rev
     from sources s where s.status <> 'loading' order by s.created_at, s.name`,
  ).filter((s) => extra.includes(s.id) || (!s.past && (!check || s.status === "ok")));
  return srcs.flatMap((s) => {
    let c = segCache.get(s.id);
    if (c?.rev !== s.rev) {
      const rows = piecesOf(s.id);
      const quiz = rows.some((r) => r.t === "q" && !r.off);
      const F = s.kind === "quiz" ? [] : noteSegs(rows);
      c = { rev: s.rev, F, S: quiz ? quizSegs(rows, "S") : [], Q: quiz ? quizSegs(rows, "Q") : [], chs: chapters(rows, F), lay: F.length ? layFor(rows) : "B", fit: F.length ? fitFor(rows) : "" };
      segCache.set(s.id, c);
    }
    const label = labelOf(s);
    const base = { src: s.id, from: s.name, label, exam_id: s.exam_id ?? "", cats: s.exam_id ? [] : (cats.get(s.id) ?? []), rev: s.rev, ...(s.past && { past: true }), ...(s.format !== "Word" && s.ver < READER && { stale: true }), ...(maybePaper(s) && { maybe: true }), ...(s.past && s.paper && { paper: s.paper }) };
    const mk = (mode: Mode, name: string, short: string, segs: Seg[]): Row[] => (segs.length ? [{ ...base, key: s.id + mode, mode, name, short, segs, ...(mode === "F" && c.chs.length > 1 && { chs: c.chs }), ...(mode === "F" && c.lay !== "B" && { lay: c.lay }), ...(mode === "F" && c.fit && { fit: c.fit }) }] : []);
    const isNews = label.includes("时政");
    const news = isNews ? label : s.name.slice(0, 10);
    return [...mk("F", shortOf(s.name, label).replace(/重点$/, ""), shortOf(s.name, label), c.F), ...mk("S", news + "速记", isNews ? news + "速记" : news, c.S), ...mk("Q", news + "题", isNews ? news + "必刷题" : news, c.Q)];
  });
}

/* ================= 考试、照片、对标 ================= */

/** 考试名里的城市：先认存过照片的，再按写法猜 */
export function guessCity(name: string): string {
  const known = all<{ city: string }>("select distinct city from photos union select distinct city from exams where city is not null").map((r) => r.city);
  const hit = known.filter((c) => c && name.includes(c)).sort((a, b) => b.length - a.length)[0];
  if (hit) return hit;
  const s = name.replace(/^[\s\d年度届]+/, "");
  const m = /^([\u4e00-\u9fa5]{2,4}?)(省|市|区|县|事业|公务|国企|银行|教师|社区|公安|辅警|三支|特岗|选调|招聘|军队|农商|卫健|医院)/.exec(s);
  return m && !/^(全国|国家|中国|军队|联考|统考|中央)/.test(m[1]) ? m[1] : "";
}
const NEXT = /笔试/;
export function examRow(e: { id: string; name: string; short_name: string | null; city: string | null; cat_id?: string | null; info: string | null; exam_time: string | null; features: string | null; researched_at: string | null; created_by: string | null }, photos: Map<string, number>, me: User): ExamRow {
  const info = parseInfo(e.info);
  const rows = info?.timeline.filter((r) => isCurrent(r.basis) && r.date && NEXT.test(r.event) && !/确认|成绩|准考证|大纲/.test(r.event)) ?? [];
  const m = /(20\d\d)[年.\-/](\d{1,2})[月.\-/](\d{1,2})/.exec(e.exam_time ?? "");
  const date = rows[0]?.date || (m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : "");
  const city = e.city ?? guessCity(e.name);
  const p = info && progressOf(info);
  const facts = info
    ? [
        ...(p && p.label !== "时间待公布" ? [/^待开始$/.test(p.label) ? "" : p.label] : []),
        ...info.subjects.slice(0, 3).map((s) => `考${s.name}${s.detail ? `，${s.detail}` : ""}`),
        ...(info.papers ?? []).slice(0, 2).map((x) => `${x.subject}：${[x.duration, x.total, x.parts.map((y) => `${y.type}${y.count ? ` ${y.count} 题` : ""}`).join("、")].filter(Boolean).join("，")}`),
        ...info.facts.slice(0, 3).map((f) => `${f.label}：${f.value}`),
      ].filter(Boolean)
        .map((x) => x.slice(0, 90))
    : e.features
      ? [e.features.slice(0, 120)]
      : [];
  return { id: e.id, name: e.name, short: e.short_name || shortExam(e.name), city, date, cat: e.cat_id ?? "", photos: photos.get(city) ?? 0, facts, checked: !!e.researched_at, can_delete: me.role === "admin" || e.created_by === me.id };
}
export function examRows(me: User): ExamRow[] {
  const photos = new Map(all<{ city: string; n: number }>("select city, count(*) as n from photos group by city").map((r) => [r.city, r.n]));
  const today = todayStr();
  return all<Parameters<typeof examRow>[0]>("select id, name, short_name, city, cat_id, info, exam_time, features, researched_at, created_by from exams")
    .map((e) => examRow(e, photos, me))
    .sort((a, b) => Number(!!a.date && a.date < today) - Number(!!b.date && b.date < today) || Number(!a.date) - Number(!b.date) || a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}
/** 还不能直接用的资料：没核对过的 */
function waitRows(): Kit["wait"] {
  const check = readSettings().mustCheck;
  const cats = catsBySource();
  return all<Omit<SrcDb, "rev"> & { status: string }>("select id, name, kind, subject, area, label, exam_id, status from sources where status <> 'loading' and past = 0 order by created_at desc")
    .map((s) => ({ id: s.id, name: s.name, label: labelOf(s), exam_id: s.exam_id ?? "", cats: s.exam_id ? [] : (cats.get(s.id) ?? []), ok: !check || s.status === "ok" }))
    .filter((s) => !s.ok);
}
/** 每个考试最近一次做笔记是哪天。没做过的按建考试那天算 */
export const examUsedAt = () =>
  new Map(
    all<{ id: string; at: string }>(
      "select e.id, coalesce((select max(date(t.created_at)) from tickets t where t.exam_id = e.id and t.status <> 'dropped'), date(e.updated_at)) as at from exams e",
    ).map((r) => [r.id, r.at ?? ""]),
  );
/** 今天谁在做哪个考试，和考试是谁建的 */
function examTeam() {
  const by = new Map<string, string[]>();
  for (const t of all<{ exam_id: string; who: string }>(
    "select distinct t.exam_id, u.name as who from tickets t join users u on u.id = t.owner_id where t.exam_id is not null and t.status <> 'dropped' and date(t.created_at) = date('now','localtime')",
  ))
    by.set(t.exam_id, [...(by.get(t.exam_id) ?? []), t.who]);
  return { by, who: new Map(all<{ id: string; who: string }>("select e.id, u.name as who from exams e join users u on u.id = e.created_by").map((e) => [e.id, e.who])) };
}
export const photoRows = () => all<Photo & Record<string, unknown>>("select id, city, path, y, exam_id, kind from photos order by city, created_at");

interface HitDb {
  id: string;
  title: string;
  url: string | null;
  scene: string | null;
  summary: string | null;
  cover_path: string | null;
  cover_text: string | null;
  likes: number | null;
  collects: number | null;
  comments: number | null;
  image_count: number | null;
  published_at: string | null;
  created_at: string;
  created_by: string | null;
  review: string;
}
const HOW: [string, string][] = [["title", "标题"], ["cover", "首图"], ["structure", "正文"], ["hook", "开头"], ["cta", "结尾"]];
export function hitRows(me: User, limit = 200): Hit[] {
  const s = readSettings();
  const since = dayAgo(s.benchDays);
  const l = all<HitDb & Record<string, unknown>>(
    "select id, title, url, scene, summary, cover_path, cover_text, likes, collects, comments, image_count, published_at, created_at, created_by, review from notes where review <> 'rejected' order by created_at desc limit 1000",
  );
  const els = all<{ note_id: string; type: string; template: string }>("select note_id, type, template from elements order by rating desc, created_at");
  const by = new Map<string, Map<string, string>>();
  for (const e of els) {
    const m = by.get(e.note_id) ?? new Map<string, string>();
    if (!m.has(e.type)) m.set(e.type, e.template);
    by.set(e.note_id, m);
  }
  return l
    .map((n): Hit => {
      const day = (n.published_at || n.created_at).slice(0, 10);
      const m = by.get(n.id);
      const how = [...(n.image_count ? [`一共 ${n.image_count} 张图`] : []), ...HOW.filter(([k]) => m?.get(k)).map(([k, t]) => `${t}：${m!.get(k)}`), ...(n.summary ? [n.summary] : [])];
      return {
        id: n.id,
        title: n.title,
        kind: n.scene || "没分类",
        likes: n.likes ?? 0,
        collects: n.collects ?? 0,
        comments: n.comments ?? 0,
        day,
        url: n.url,
        cover: n.cover_path,
        how: how.length ? how : ["还没拆解过，先看它的标题和首图。"],
        fit: day >= since && (n.likes ?? 0) + (n.collects ?? 0) >= s.benchHeat && n.review !== "pending",
        wait: n.review === "pending",
        can_delete: me.role === "admin" || (n.created_by === me.id && n.review === "pending"),
      };
    })
    .sort((a, b) => Number(b.fit) - Number(a.fit) || b.collects - a.collects)
    .slice(0, limit);
}

/** 每种样式平均多少收藏 */
export const styleAvg = () => Object.fromEntries(all<{ sty: string; n: number }>("select sty, round(avg(collects)) as n from tickets where status = 'published' and sty is not null and collects is not null group by sty").map((r) => [r.sty, r.n]));

/** 每份资料最近一篇用到了哪几段，下一篇接着往后取。不管是谁做的、哪个考试的 */
function endsOf(except: string): Record<string, End> {
  const out: Record<string, End & { id: string }> = {};
  for (const u of all<{ src: string; id: string; a: number; b: number; day: string; who: string | null; ex: string | null }>(
    `select u.source_id as src, u.ticket_id as id, u.a, u.b, date(t.created_at) as day, x.name as who, t.exam_name as ex
     from uses u join tickets t on t.id = u.ticket_id left join users x on x.id = t.owner_id
     where t.status <> 'dropped' and u.ticket_id <> ? order by t.created_at desc, t.id, u.a`,
    except,
  )) {
    const o = (out[u.src] ??= { id: u.id, day: u.day, who: u.who ?? "同事", ex: u.ex ?? "", r: [] });
    if (o.id === u.id) o.r.push([u.a, u.b]);
  }
  return Object.fromEntries(Object.entries(out).map(([k, { day, who, ex, r }]) => [k, { day, who, ex, r }]));
}

/** 做一篇要用的零件。except 是正在做的这篇，不算“用过” */
export function kitOf(me: User, except = "", extra: string[] = []): Kit {
  const s = readSettings();
  const team = examTeam();
  const usedAt = examUsedAt();
  return {
    rows: rowsOf(extra),
    uses: all<Use & { owner_id: string | null } & Record<string, unknown>>(
      `select u.source_id as src, u.mode, u.a, u.b, coalesce(x.name, '同事') as who, t.owner_id, date(u.at) as day
       from uses u join tickets t on t.id = u.ticket_id left join users x on x.id = t.owner_id
       where t.status <> 'dropped' and u.ticket_id <> ? and u.at >= ?`,
      except,
      dayAgo(s.gapDays),
    ).map(({ owner_id, ...u }) => ({ ...u, mine: owner_id === me.id })),
    ends: endsOf(except),
    today: all<{ id: string; sty: string | null; lay: string | null; cov: string | null; exam_id: string | null; who: string | null; owner_id: string | null }>(
      `select t.id, t.sty, t.lay, cast(t.cov as text) as cov, t.exam_id, u.name as who, t.owner_id from tickets t left join users u on u.id = t.owner_id
       where t.id <> ? and t.status <> 'dropped' and (t.sty is not null or t.cov is not null) and (date(t.created_at) = date('now','localtime') or date(t.published_at) = date('now','localtime')) order by t.created_at desc`,
      except,
    ).map(({ owner_id, who, ...t }) => ({ ...t, who: who ?? "同事", mine: owner_id === me.id })),
    papers: listPapers(me, except),
    photos: photoRows(),
    exams: examRows(me).map(({ id, name, short, city, cat }) => ({ id, name, short, city, cat, at: usedAt.get(id) ?? "", who: team.who.get(id) ?? "", by: team.by.get(id) ?? [] })),
    cats: catRows(),
    wait: waitRows(),
    lends: all<{ exam_id: string; ref: string }>("select exam_id, ref from lends"),
    hits: hitRows(me).filter((h) => !h.wait),
    people: all<{ id: string; name: string }>("select id, name from users where active = 1 order by created_at"),
    accounts: all<{ account: string }>("select account, max(created_at) as at from tickets where account is not null and account <> '' group by account order by at desc limit 30").map((r) => r.account),
    off: s.offCombos,
    avg: styleAvg(),
    set: { type: s.imgType, quality: s.imgQuality, day: s.recapDays, ai: s.aiMark, gap: s.gapDays },
    me: { id: me.id, name: me.name, admin: me.role === "admin" },
  };
}

/* ================= 一篇笔记 ================= */

type NoteDb = TicketDb & { kind: string | null; spec: string | null; sty: string | null; lay: string | null; cov: string | null; imgs: number; draft: string | null; thumb: string | null; owner?: string | null };
const LANE = { making: 1, review: 2, approved: 3, published: 4, dropped: 4 } as const;
export const laneOf = (t: Pick<NoteDb, "status" | "owner_id">) => (t.status === "making" && !t.owner_id ? 0 : LANE[t.status]);
const thumbs = (t: NoteDb) => {
  const [c, i] = (t.thumb ?? "").split("|");
  return { cover: c || t.cover_path, thumb: i || null };
};
/** 有几张次图。以前的版本没记，按存下来的图数 */
const imgsOf = (t: Pick<NoteDb, "id" | "imgs">) => t.imgs || (get<{ n: number }>("select count(*) as n from ticket_images where ticket_id = ?", t.id)?.n ?? 0);
/** 做图记录。以前版本的格式不一样，当成还没开始做 */
/** 旧笔记的张数是按固定的七类记的，换成现在的写法。省情市情的张数打开时按图上已有的补 */
const OLD_PICK: Record<string, string> = { gj: "c:公基", zc: "c:行测", sz: "c:时政", yt: "yt", zt: "zt" };
const PICK_KEY = /^(yt|zt|[co]:[^\s~]{1,12})$/;
const pickOf = (v: unknown, old: boolean): Record<string, number> =>
  Object.fromEntries(
    Object.entries(obj(v))
      .map(([k, n]) => [old ? (OLD_PICK[k] ?? "") : k, int(n, 0, MAX_IMGS)] as const)
      .filter(([k]) => PICK_KEY.test(k))
      .slice(0, 40),
  );
const offsOf = (v: unknown): Record<string, 1> => Object.fromEntries(Object.keys(obj(v)).filter((k) => /^[\w-]{6,40}$/.test(k)).slice(0, 200).map((k) => [k, 1 as const]));
const chsOf = (v: unknown): Record<string, number[]> =>
  Object.fromEntries(
    Object.entries(obj(v))
      .filter(([k, l]) => /^[\w-]{6,40}$/.test(k) && Array.isArray(l) && l.length)
      .slice(0, 200)
      .map(([k, l]) => [k, [...new Set((l as unknown[]).map((i) => int(i, 0, 999)))].slice(0, 200)]),
  );
export const specOf = (raw: string | null): Spec | null => {
  const s = parseJsonCol<(Omit<Spec, "f"> & { f: number }) | null>(raw, null);
  if (s?.f === 2) return { ...s, f: 3, pick: pickOf(s.pick, true) };
  return s?.f === 3 ? (s as Spec) : null;
};
/** 这个考试上一篇放了哪些内容 */
function lastPick(exam_id: string | null, except: string): NoteFull["last"] {
  if (!exam_id) return null;
  const r = get<{ f: number; pick: string | null; offs: string | null }>(
    "select json_extract(spec, '$.f') as f, json_extract(spec, '$.pick') as pick, json_extract(spec, '$.offs') as offs from tickets where exam_id = ? and id <> ? and status <> 'dropped' and spec is not null order by created_at desc limit 1",
    exam_id,
    except,
  );
  if (!r?.pick) return null;
  const pick = pickOf(parseJsonCol(r.pick, {}), r.f === 2);
  // 上一篇放的是当时按普通资料收的真题，现在收成卷子了，张数跟着过去
  for (const s of all<SrcDb & { to: "yt" | "zt" }>("select s.*, p.kind as 'to' from sources s join papers p on p.id = s.paper where s.past = 1 and p.exam_id = ?", exam_id)) {
    const k = "o:" + labelOf(s);
    const live = all<SrcDb>("select * from sources where past = 0 and exam_id = ?", exam_id).some((o) => "o:" + labelOf(o) === k);
    if (pick[k] && !live) {
      pick[s.to] = (pick[s.to] ?? 0) + pick[k];
      pick[k] = 0;
    }
  }
  return { pick, offs: offsOf(parseJsonCol(r.offs, {})) };
}

/** 特1 到 特3 顶上要放图：这个考试自己的，或者它那个城市的。都没有的话，在卡片上说一声 */
function lackPhoto(t: NoteDb) {
  if (!t.sty?.startsWith("T") || (t.status !== "making" && t.status !== "review")) return null;
  const { city } = namesOf(t);
  return get("select 1 from photos where exam_id = ? or (exam_id is null and city = ? and city <> '')", t.exam_id, city) ? null : "这个考试";
}

export function cardOf(t: NoteDb, me: User): NoteCard {
  return {
    id: t.id,
    exam: t.exam_name,
    who: t.owner_id ? (t.owner ?? "已停用的同事") : null,
    mine: t.owner_id === me.id,
    st: laneOf(t),
    at: t.due_at ?? "",
    sty: t.sty,
    lay: t.lay,
    ...thumbs(t),
    count: imgsOf(t),
    back: t.status === "making" ? t.review_note : null,
    title: t.title,
    lack: lackPhoto(t),
    late: (t.status === "making" || t.status === "approved") && !!t.due_at && t.due_at < new Date().toLocaleString("sv-SE").replace(" ", "T").slice(0, 16),
  };
}

/** 图上写的考试名：有简称用简称 */
export function namesOf(t: { exam_id: string | null; exam_name: string }) {
  const e = t.exam_id ? get<{ name: string; short_name: string | null; city: string | null }>("select name, short_name, city from exams where id = ?", t.exam_id) : undefined;
  return { ex: (e?.short_name || shortExam(t.exam_name)).slice(0, 24), city: e ? (e.city ?? guessCity(e.name)) : guessCity(t.exam_name) };
}

const noteDb = (id: string) => ticketOf(id) as NoteDb;
export function noteOf(id: string, me: User): { note: NoteFull; kit: Kit } {
  const t = noteDb(id);
  const spec = specOf(t.spec);
  const { ex, city } = namesOf(t);
  const tags = parseJsonCol<string[]>(t.tags, []);
  const exam = examOf(t.exam_id);
  const info = exam ? parseInfo(exam.info) : null;
  return {
    kit: kitOf(me, id, [...new Set(spec?.vers?.flat().map((k) => k.split("~")[1]) ?? [])]),
    note: {
      ...cardOf({ ...t, owner: t.owner_id ? get<{ name: string }>("select name from users where id = ?", t.owner_id)?.name : null }, me),
      exam_id: t.exam_id,
      last: lastPick(t.exam_id, id),
      ex,
      city,
      owner_id: t.owner_id,
      account: t.account ?? "",
      due: t.due_at ?? "",
      kind: kindNow(t, spec),
      note_id: t.note_id,
      spec,
      facts: info,
      titles: parseJsonCol<{ title: string }[]>(t.titles, []).map((x) => x.title),
      title: t.title ?? "",
      body: t.body ?? "",
      tags,
      link: t.post_url ?? "",
      status: t.status,
      images: [...(t.cover_path ? [t.cover_path] : []), ...all<{ path: string }>("select path from ticket_images where ticket_id = ? order by position", id).map((r) => r.path)],
      can_edit: canEdit(t, me) && t.status === "making",
      can_delete: canEdit(t, me) && t.status !== "dropped",
      can_review: me.role === "admin",
      checks: checksOf(t, spec?.words ?? "", imgsOf(t) + 1, benchOf(t), info?.timeline.map((r) => r.date).filter(Boolean) ?? [], !!exam, tags),
    },
  };
}
const kindNow = (t: Pick<NoteDb, "kind">, spec: Spec | null): KindName => (spec ? kindOf(spec.pick) : isKind(t.kind) ? t.kind : "重点笔记");
function checksOf(t: NoteDb, words: string, count: number, bench: ReturnType<typeof benchOf>, dates: string[], linked: boolean, tags: string[]) {
  const mine = all<{ exam_name: string; title: string | null; body: string | null }>("select exam_name, title, body from tickets where id <> ? and status in ('review','approved','published') and created_at >= ?", t.id, dayAgo(30));
  return runChecks({
    title: t.title ?? "",
    body: t.body ?? "",
    tags,
    coverText: words,
    imageCount: count,
    rules: allRules(),
    bench: bench ? { title: bench.title, body: bench.body ?? "" } : null,
    // 正文初稿都从同几句来，只比标题
    mine: mine.map((m) => ({ exam_name: m.exam_name, title: m.title ?? "", body: "", sameBench: false })),
    facts: linked ? factsOf(t) : null,
    dates,
    from: [todayStr(), ...(t.due_at ? [t.due_at.slice(0, 10)] : [])],
  });
}

/* ---------- 存 ---------- */
const str = (v: unknown, n: number) => String(v ?? "").slice(0, n);
const int = (v: unknown, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.trunc(Number(v)) || 0));
const own = (v: unknown, id: string) => typeof v === "string" && v.startsWith(`选题单/${id}/`) && !v.includes("..");

/** 图的编号，格式见 Spec */
const KEY = /^(D~[\w-]{1,40}~\d{1,4}|[FSQ]~[\w-]{1,40}~\d{1,7}(\.\d{1,3})?|Y~[\w-]{1,40}~(\d{1,4}|A\d))$/;
const MAX_SPEC = 24_000_000;
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** 前端传来的做图记录：编号和张数查一遍，画面原样存 */
export function cleanSpec(v: unknown, id: string): Spec {
  const s = obj(v);
  if (s.f !== 3) throw new HttpError(400, "页面是旧的，刷新一下再改");
  const keys = (l: unknown) => (Array.isArray(l) ? [...new Set(l.map(String))].filter((k) => KEY.test(k)).slice(0, MAX_IMGS) : []);
  const vers = Array.isArray(s.vers) && s.vers.length ? s.vers.slice(0, 3).map(keys) : null;
  const at = int(s.v, 0, vers ? vers.length - 1 : 0);
  const cov = s.cov && typeof s.cov === "object" ? obj(s.cov) : null;
  const man = cleanMan(s.man);
  const out: Spec = {
    f: 3,
    ...(man && { man }),
    ex: str(s.ex, 40),
    far: int(s.far, 1, STEPS.length),
    pick: pickOf(s.pick, false),
    offs: offsOf(s.offs),
    chs: chsOf(s.chs),
    st: Object.fromEntries(Object.entries(obj(s.st)).filter(([k]) => /^[\w-]{6,40}$/.test(k)).slice(0, 200).map(([k, v]) => [k, int(v, 0, 999)])),
    lays: Object.fromEntries(Object.entries(obj(s.lays)).filter(([k, v]) => /^[\w-]{6,40}$/.test(k) && /^[ABCDE]$/.test(String(v))).slice(0, 200)) as Record<string, Lay>,
    ...(typeof s.lay0 === "string" && { lay0: s.lay0 === "B" || s.lay0 === "E" ? s.lay0 : "" }),
    ...(typeof s.num === "string" && { num: s.num === "keep" ? "keep" : "" }),
    ...(typeof s.kind0 === "string" && { kind0: s.kind0 === "a" ? "a" : "" }),
    kinds: Object.fromEntries(Object.entries(obj(s.kinds)).filter(([k, v]) => /^[\w-]{6,40}$/.test(k) && /^[qka]$/.test(String(v))).slice(0, 200)) as Record<string, "q" | "k" | "a">,
    tune: { ...(typeof obj(s.tune).ts === "string" && { ts: str(obj(s.tune).ts, 6) }), ...(/^#[0-9a-f]{6}$/i.test(String(obj(s.tune).k)) && { k: String(obj(s.tune).k) }) },
    sty: STYS.includes(s.sty as Sty) ? String(s.sty) : "",
    // 没选过顶部的不写，流程里会给新笔记轮着配一种
    ...(typeof s.top === "string" && { top: ["A", "B", "F"].includes(s.top) ? s.top : "" }),
    pap: PAPERS.some((p) => p[0] === s.pap) ? String(s.pap) : "",
    vers,
    v: at,
    at: int(s.at, 0, MAX_IMGS - 1),
    cov,
    sc: obj(s.sc),
    ed: obj(s.ed),
    ...(s.pgx ? { pgx: obj(s.pgx) } : {}),
    ...(s.phx ? { phx: obj(s.phx) } : {}),
    pics: Object.fromEntries(Object.entries(obj(s.pics)).filter(([k, p]) => /^\w{1,30}$/.test(k) && own(p, id)).map(([k, p]) => [k, String(p)])),
    seen: Object.fromEntries(Object.keys(obj(s.seen)).slice(0, 100).map((k) => [str(k, 80), 1 as const])),
    words: str(s.words, 3000),
    names: (Array.isArray(s.names) ? s.names : []).slice(0, MAX_IMGS).map((x) => str(x, 120)),
    tset: int(s.tset, 0, 9999),
  };
  if (JSON.stringify(out).length > MAX_SPEC) throw new HttpError(400, "这篇改动太多，存不下了。把不用的图删掉几张再试");
  return out;
}

/** 标题正文还是自动写的初稿，就跟着内容换；人改过的不动 */
function drafts(t: NoteDb, kind: KindName, imgs: number, tset: number) {
  const { ex } = namesOf(t);
  const [k0, n0, s0] = (t.draft ?? "").split("|");
  const was = isKind(k0) ? { title: draftTitles(ex, k0, +s0), body: draftBody(ex, k0, +n0, +s0), tags: JSON.stringify(draftTags(ex, k0)) } : null;
  const cols: Record<string, string | null> = { kind };
  if (k0 === kind && +n0 === imgs + 1) return cols;
  const fresh = (now: string | null, old: string | undefined) => !now?.trim() || now === old;
  if (!t.title?.trim() || was?.title.includes(t.title)) {
    const titles = draftTitles(ex, kind, tset);
    const used = new Set(all<{ title: string }>("select title from tickets where title is not null and id <> ? and status <> 'dropped' and created_at >= ?", t.id, dayAgo(30)).map((x) => x.title));
    if (!t.title || k0 !== kind) {
      cols.titles = JSON.stringify(titles.map((title) => ({ title })));
      cols.title = titles.find((x) => !used.has(x)) ?? titles[0];
    }
  }
  if (fresh(t.body, was?.body)) cols.body = draftBody(ex, kind, imgs + 1, tset);
  if (!t.tags || t.tags === "[]" || t.tags === was?.tags) cols.tags = JSON.stringify(draftTags(ex, kind));
  cols.draft = `${kind}|${imgs + 1}|${tset}`;
  return cols;
}

/** 存做图记录，顺手记下用了哪几段、哪几道题，别人就不会再抽到 */
export function saveSpec(id: string, spec: Spec, uses?: Partial<UseSet>) {
  const list = spec.vers?.[spec.v] ?? [];
  const t = noteDb(id);
  const has = (p: string) => list.some((k) => k.startsWith("Y") === (p === "Y"));
  const cov = spec.cov && !spec.cov.own ? str(spec.cov.vid, 20) : "";
  const cols = {
    ...(list.length ? drafts(t, kindOf(spec.pick), list.length, spec.tset) : {}),
    spec: JSON.stringify(spec),
    imgs: list.length,
    // 只算真放进来的：没放卷子就不记卷子的版式
    sty: (has("F") && spec.sty) || (list.length ? null : t.sty),
    lay: (has("Y") && spec.pap) || null,
    cov: cov || null,
  };
  tx(() => {
    patchTicket(id, cols);
    if (!uses) return;
    run("delete from uses where ticket_id = ?", id);
    run("delete from paper_uses where ticket_id = ?", id);
    for (const u of uses.segs ?? [])
      if (list.includes(u.img) && ["F", "S", "Q"].includes(u.mode) && get("select id from sources where id = ?", String(u.src)))
        run("insert or replace into uses (ticket_id, img, source_id, mode, a, b) values (?,?,?,?,?,?)", id, u.img, String(u.src), u.mode, int(u.a, 0, 1e6), int(u.b, 0, 1e6));
    for (const p of uses.papers ?? [])
      if (list.some((k) => k.startsWith(`Y~${p.id}~`)) && get("select id from papers where id = ?", String(p.id)))
        run("insert or replace into paper_uses (ticket_id, paper_id, srcs) values (?,?,?)", id, String(p.id), JSON.stringify((Array.isArray(p.srcs) ? p.srcs : []).map(Number).filter(Number.isInteger).slice(0, 200)));
  });
}

export const dueOf = (v: unknown) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(v ?? "")) ? String(v) : null);

/** 新建一篇，或者照着一篇再来一篇。再来一篇：首图类型和内容清单照旧，换一版首图、换没用过的内容 */
export function createNote(b: Record<string, unknown>, me: User): string {
  const from = b.again ? noteDb(String(b.again)) : null;
  const exam = examOf(b.exam_id ? String(b.exam_id) : (from?.exam_id ?? null));
  const name = exam?.name ?? from?.exam_name ?? "";
  if (!name) throw new HttpError(400, "先选一个考试");
  // 只有管理员能派给别人或者先不定人
  const owner = me.role !== "admin" || b.owner_id === undefined ? me.id : b.owner_id ? String(b.owner_id) : null;
  if (owner && !get("select id from users where id = ? and active = 1", owner)) throw new HttpError(400, "这个人不在团队里");
  const bench = from ? from.note_id : b.note_id ? String(b.note_id) : null;
  const note = bench && get("select id from notes where id = ? and review <> 'rejected'", bench) ? bench : null;
  const id = newId();
  const old = from ? specOf(from.spec) : null;
  const c = old?.cov;
  const spec: Spec | null = old && {
    f: 3,
    ex: old.ex,
    far: 2,
    pick: old.pick,
    offs: old.offs,
    sty: "",
    pap: "",
    vers: null,
    v: 0,
    at: 0,
    cov: c ? { ...c, vid: "", own: "", ed: {}, add: {}, shift: (Number(c.shift) || 0) + 1 } : null,
    sc: {},
    ed: {},
    pics: {},
    seen: {},
    words: "",
    names: [],
    tset: old.tset + 1,
  };
  tx(() => {
    run(
      "insert into tickets (id, exam_id, exam_name, owner_id, account, due_at, note_id, spec, created_by) values (?,?,?,?,?,?,?,?,?)",
      id, exam?.id ?? null, name, owner, from ? from.account : null, from ? from.due_at : dueOf(b.due), note, spec && JSON.stringify(spec), me.id,
    );
    log(id, me, from ? "照着上一篇再来一篇" : "新建了这篇笔记");
  });
  return id;
}

