import "server-only";
import { createHash } from "node:crypto";
import { chatJson } from "@/lib/ai";
import { all, get, newId, parseJsonCol, run, tx } from "@/lib/db";
import { yatiNoteSystem } from "@/lib/prompts";
import { HttpError, type User } from "@/lib/session";

/** 做图：押题用的试卷和批注，做好的首图和次图 */

export interface Question {
  src: number; // 在整份卷子里的顺序，从 1 开始
  no: number; // 卷子上的题号
  sec: string;
  q: string[]; // 题干，第一行之后是 ①②③ 这样的小项
  o: string[];
  a: string;
  e: string;
  skip: string; // 不能用的原因，空的就是能用
}
/** m 是在印刷字上动笔 [位置, 词, 笔法, 颜色, 改正]；side 是写在旁边的 [位置, 文字, 颜色]。位置：q 题干，1..n 小项，A-E 选项 */
export interface Note {
  m: string[][];
  side: string[][];
}

const L = "ABCDE";
const NEG = /错误|不正确|不符|不属于|不能|不恰当|不准确|不合适|不包括|不是|有误|违反|违法/;
const KEY = /不正确|不相符|不符合|不属于|不恰当|不准确|不合适|不包括|不能[^（，。]{2,4}|错误|违反|违法|最恰当|最准确|最能[^（，。]{2,4}|最适合|最为[^（，。]{2}|正确|相符|符合|可以推出|属于/g;

export const mayRemove = (x: { created_by: string | null }, me: User) => me.role === "admin" || x.created_by === me.id;

/* ================= 试卷 ================= */

interface PaperDb {
  id: string;
  title: string;
  exam: string;
  qs: string;
  created_by: string | null;
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const texts = (v: unknown, n: number, max: number) => (Array.isArray(v) ? v.slice(0, n).map((x) => text(x, max)) : []);

function toQuestions(v: unknown): Question[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 400).map((x, i) => ({
    src: i + 1,
    no: Math.max(1, Math.trunc(Number(x?.no)) || i + 1),
    sec: text(x?.sec, 40) || "题目",
    q: texts(x?.q, 14, 1500),
    o: texts(x?.o, 5, 600),
    a: text(x?.a, 5),
    e: text(x?.e, 4000),
    skip: text(x?.skip, 40),
  }));
}

/** 存一份读好的卷子。题目一样就用以前那份，批注和用过的题都接着用 */
export function savePaper(b: { title?: unknown; exam?: unknown; qs?: unknown }, me: User) {
  const qs = toQuestions(b.qs);
  if (!qs.some((q) => !q.skip && q.q[0] && q.o.length >= 4 && /^[A-E]+$/.test(q.a))) throw new HttpError(400, "没有认出能用的题目");
  const fp = createHash("sha1").update(qs.map((q) => q.q.join("")).join("|").replace(/\s/g, "")).digest("hex");
  const old = get<{ id: string; qs: string }>("select id, qs from papers where fp = ?", fp);
  if (old) {
    // 再传一次时答案更全就更新；读得比原来少（比如答案缺了几道），保留原来的
    const had = parseJsonCol<Question[]>(old.qs, []);
    const n = (l: Question[]) => l.filter((q) => !q.skip).length;
    if (n(qs) >= n(had)) {
      run("update papers set qs = ? where id = ?", JSON.stringify(qs), old.id);
      // 答案改了的题，原来的批注就不对了
      for (const q of qs) if (had[q.src - 1]?.a && had[q.src - 1].a !== q.a) run("delete from paper_notes where paper_id = ? and src = ?", old.id, q.src);
    }
    return { id: old.id, existed: true };
  }
  const id = newId();
  run("insert into papers (id, title, exam, fp, qs, created_by) values (?,?,?,?,?,?)", id, text(b.title, 60).trim() || "押题卷", text(b.exam, 30).trim() || "没写考试名", fp, JSON.stringify(qs), me.id);
  return { id, existed: false };
}

export function paperDb(id: string) {
  const p = get<PaperDb>("select id, title, exam, qs, created_by from papers where id = ?", id);
  if (!p) throw new HttpError(404, "这份试卷不在了，可能被删掉了");
  return p;
}

export function paperOf(id: string) {
  const p = paperDb(id);
  const notes = Object.fromEntries(all<{ src: number; note: string }>("select src, note from paper_notes where paper_id = ?", id).map((n) => [n.src, JSON.parse(n.note) as Note]));
  return { id, title: p.title, exam: p.exam, qs: parseJsonCol<Question[]>(p.qs, []), notes, used: usedOf(id) };
}

export const listPapers = (me: User) =>
  all<{ id: string; title: string; exam: string; qs: string; created_by: string | null; who: string | null; at: string }>(
    "select p.id, p.title, p.exam, p.qs, p.created_by, u.name as who, p.created_at as at from papers p left join users u on u.id = p.created_by order by p.created_at desc, p.title",
  ).map(({ created_by, qs, ...p }) => {
    const used = usedOf(p.id);
    return { ...p, left: parseJsonCol<Question[]>(qs, []).filter((q) => !q.skip && !used[q.src]).length, can_delete: mayRemove({ created_by }, me) };
  });

/* ================= 谁用过哪道题 ================= */

/** 每道题被哪几张图用过（按存的先后） */
export function usedOf(paperId: string) {
  const out: Record<number, { doc: string; uid: string | null; who: string }[]> = {};
  for (const d of all<{ id: string; srcs: string; created_by: string | null; who: string | null }>(
    "select d.id, d.srcs, d.created_by, u.name as who from yati_docs d left join users u on u.id = d.created_by where d.paper_id = ? order by d.created_at",
    paperId,
  ))
    for (const s of parseJsonCol<number[]>(d.srcs, [])) (out[s] ??= []).push({ doc: d.id, uid: d.created_by, who: d.who ?? "以前的同事" });
  return out;
}

/** 今天每一版都有谁用过，提醒别人换一版 */
export const stylesToday = () =>
  all<{ kind: string; type: string; style: number; doc: string; uid: string | null; who: string | null }>(
    "select d.kind, d.type, d.style, d.id as doc, d.created_by as uid, u.name as who from yati_docs d left join users u on u.id = d.created_by where d.kind <> 'tpl' and date(d.updated_at) = date('now','localtime')",
  );

/* ================= 做好的图 ================= */

interface DocDb {
  id: string;
  paper_id: string;
  exam: string;
  doc: string;
  created_by: string | null;
  who: string | null;
  at: string;
}
const DOC_SQL = "select d.id, d.paper_id, d.exam, d.doc, d.created_by, u.name as who, d.updated_at as at from yati_docs d left join users u on u.id = d.created_by";
export const PAGE = 24;

const toDoc = (d: DocDb, me: User) => ({
  id: d.id,
  paper_id: d.paper_id,
  exam: d.exam,
  who: d.who ?? "以前的同事",
  mine: d.created_by === me.id,
  at: d.at,
  can_delete: mayRemove(d, me),
  doc: parseJsonCol(d.doc, {}),
});

/** 存成模板的首图，全组都能用 */
export const listTemplates = (me: User) => all<DocDb>(`${DOC_SQL} where d.kind = 'tpl' order by d.updated_at desc limit 40`).map((d) => toDoc(d, me));

export function listDocs(me: User, skip: number) {
  const rows = all<DocDb>(`${DOC_SQL} where d.kind <> 'tpl' order by d.updated_at desc, d.id limit ? offset ?`, PAGE + 1, skip);
  return {
    more: rows.length > PAGE,
    docs: rows.slice(0, PAGE).map((d) => toDoc(d, me)),
  };
}

const KINDS = ["hand", "cover", "inner", "tpl"];
const TYPES = ["首图", "押题", "考情", "范文", "笔记", "经验"];

export function saveDoc(b: Record<string, unknown>, me: User) {
  const kind = KINDS.includes(String(b.kind)) ? String(b.kind) : "hand";
  const type = TYPES.includes(String(b.type)) ? String(b.type) : "押题";
  const paperId = text(b.paper_id, 60);
  const srcs = Array.isArray(b.srcs) ? [...new Set(b.srcs.map(Number))].filter((n) => Number.isInteger(n) && n > 0) : [];
  const known = new Set(Array.isArray(b.known) ? b.known.map(Number) : []);
  const doc = JSON.stringify(b.doc ?? null);
  const style = Math.trunc(Number(b.style)) || 0;
  if (!b.doc || typeof b.doc !== "object") throw new HttpError(400, "图上还没有内容");
  if (kind === "hand" && !srcs.length) throw new HttpError(400, "图上还没有题目");
  if (doc.length > 12_000_000) throw new HttpError(400, "图上贴的图片太大了，删掉几张再存");
  const old = b.id ? get<{ id: string; created_by: string | null }>("select id, created_by from yati_docs where id = ? and kind = ?", String(b.id), kind) : undefined;
  const mine = old?.created_by === me.id ? old : undefined; // 改别人的图，存成自己的一份

  return tx(() => {
    // 你在排版的时候，同事可能刚好存了同一道题
    const used = usedOf(paperId);
    const clash = srcs.flatMap((s) => (known.has(s) ? [] : (used[s] ?? []).filter((u) => u.doc !== mine?.id).slice(0, 1).map((u) => ({ src: s, who: u.uid === me.id ? "你" : u.who }))));
    if (clash.length) return { clash, used };
    const exam = text(b.exam, 30).trim() || "没写考试名";
    if (mine) {
      run("update yati_docs set exam = ?, style = ?, srcs = ?, doc = ?, updated_at = datetime('now','localtime') where id = ?", exam, style, JSON.stringify(srcs), doc, mine.id);
      return { id: mine.id };
    }
    const id = newId();
    run("insert into yati_docs (id, paper_id, exam, style, srcs, doc, kind, type, created_by) values (?,?,?,?,?,?,?,?,?)", id, paperId, exam, style, JSON.stringify(srcs), doc, kind, type, me.id);
    return { id };
  });
}

/* ================= AI 批注 ================= */

/** 模型写回来的每一条都和原题、解析对一遍，对不上的扔掉 */
export function checkNote(q: Question, x: Record<string, unknown>): Note | null {
  const m: string[][] = [];
  const side: string[][] = [];
  const src = [...q.q, ...q.o, q.e].join("\n");
  const bank = new Set(src);
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const pair = (v: unknown) => list(v).map(str);
  // 批注里的数字必须在原文里有，汉字至少六成出自原文
  const grounded = (t: string) => {
    const han = [...t].filter((c) => /\p{Script=Han}/u.test(c));
    return (t.match(/\d+(\.\d+)?/g) ?? []).every((n) => src.includes(n)) && (!han.length || han.filter((c) => bank.has(c)).length / han.length >= 0.6);
  };
  const where = (at: string, word: string) => {
    const l = at.toUpperCase();
    if (/^[A-E]$/.test(l)) return q.o[L.indexOf(l)]?.includes(word) ? l : null;
    const i = q.q.findIndex((t) => t.includes(word));
    return i < 0 ? null : i ? String(i) : "q";
  };
  const mark = (at: string, word: string, pen: string, color: string, fix?: string) => {
    const l = word && word.length <= 30 ? where(at, word) : null;
    if (l) m.push(fix ? [l, word, pen, color, fix] : [l, word, pen, color]);
  };

  mark("题干", str(x.key), "o", "b");
  for (const [at = "", word = ""] of list(x.line).slice(0, 2).map(pair)) mark(at, word, "u", "b");
  if (!m.some((e) => e[1] === str(x.hl))) mark(q.a[0], str(x.hl), "h", "b");
  for (const [at = "", word = "", fix = ""] of list(x.fix).slice(0, 4).map(pair)) mark(at, word, "s", "r", fix.length <= 10 && grounded(fix) ? fix : "");
  for (const [at = "", t0 = ""] of list(x.side).slice(0, 4).map(pair)) {
    const t = t0.replace(/[。；]$/, "");
    const p = at.toUpperCase();
    const i = "①②③④⑤⑥⑦⑧⑨".indexOf(p);
    const l = /^[A-E]$/.test(p) && q.o[L.indexOf(p)] != null ? p : p && i >= 0 && q.q[i + 1] ? String(i + 1) : "q";
    if (!t || t.length > 20 || !grounded(t) || side.some((s) => s[0] === l)) continue;
    side.push([l, t, l === q.a || NEG.test(t) || m.some((e) => e[0] === l && e[2] === "s") ? "r" : "b"]);
  }
  if (!m.length && !side.length) return null;
  // 没圈关键词就按常见问法圈一个
  if (!m.some((e) => e[2] === "o")) {
    const at = Math.max(0, q.q.findIndex((t) => /（　　）|？/.test(t)));
    const k = [...q.q[at].matchAll(KEY)].at(-1);
    if (k) m.unshift([at ? String(at) : "q", k[0], "o", "b"]);
  }
  return { m, side };
}

/** 给几道题写批注。keep 为 true 时存下来全组共用；重写单独一道时只给这张图用 */
export async function writeNotes(paperId: string, srcs: number[], keep: boolean, again: boolean, me: User) {
  const paper = paperOf(paperId);
  const have = (s: number) => (!again && paper.notes[s] ? paper.notes[s] : null); // 同事刚写好的直接用
  const notes: Record<number, Note> = Object.fromEntries(srcs.flatMap((s) => (have(s) ? [[s, have(s)!]] : [])));
  const qs = paper.qs.filter((q) => srcs.includes(q.src) && !q.skip && q.e && !notes[q.src]); // 没有解析的不写，免得编
  if (qs.length) {
    const ask = qs.map((q) => ({ id: q.src, 题干: q.q.join("\n"), 选项: Object.fromEntries(q.o.map((t, i) => [L[i], t])), 答案: q.a, 解析: q.e }));
    const r = await chatJson<{ items?: Record<string, unknown>[] }>(
      [
        { role: "system", content: await yatiNoteSystem() },
        { role: "user", content: `题目：\n${JSON.stringify(ask)}` },
      ],
      { text: true, temperature: 0.3 },
    );
    const items = Array.isArray(r.items) ? r.items : [];
    for (const q of qs) {
      const x = items.find((y) => Number(y?.id) === q.src);
      const n = x && checkNote(q, x);
      if (!n) continue;
      notes[q.src] = n;
      if (keep) run("insert into paper_notes (paper_id, src, note, created_by) values (?,?,?,?) on conflict (paper_id, src) do update set note = excluded.note, created_by = excluded.created_by, created_at = datetime('now','localtime')", paperId, q.src, JSON.stringify(n), me.id);
    }
  }
  return notes;
}
