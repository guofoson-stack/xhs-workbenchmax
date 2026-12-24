import "server-only";
import { createHash } from "node:crypto";
import { chatJson } from "@/lib/ai";
import { all, get, newId, parseJsonCol, run } from "@/lib/db";
import type { PaperInfo } from "@/lib/factoryTypes";
import { picSize } from "@/lib/picSize";
import { paperNoteSystem } from "@/lib/prompts";
import { HttpError, type User } from "@/lib/session";

/** 押题卷和历年真题：读好的题、批注，和谁用过哪道题 */

export interface Question {
  src: number; // 在整份卷子里的顺序，从 1 开始
  no: number; // 卷子上的题号
  sec: string;
  q: string[]; // 题干，第一行之后是 ①②③ 这样的小项
  o: string[];
  a: string;
  e: string;
  skip: string; // 不能用的原因，空的就是能用
  m?: string[]; // 这道题要带的材料，一段一行。同一组题每道都带着同一份
  mg?: number; // 同一段材料的题是一组，记的是这组第一道的题号
  im?: Pic[]; // 题里的图，印在题干后面。四个选项都是空的，就是选项也在图里
}
/** 一张图：p 是存在哪，w、h 是它真正的宽高（像素，原卷上 1 磅是 4 像素） */
export interface Pic {
  p: string;
  w: number;
  h: number;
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
  exam_id: string | null;
  kind: "yt" | "zt";
  qs: string;
  created_by: string | null;
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const texts = (v: unknown, n: number, max: number) => (Array.isArray(v) ? v.slice(0, n).map((x) => text(x, max)) : []);

/** 图的记号，和 public/flow/yati/paper.js 的 PIC 是同一个字。材料里一行只有它加地址的，就是一张图 */
const PIC = "\uFFFC";
/** 图只认内容库里存着的，宽高从文件里读。读不到（没存下来、被删了）就是 null */
function picOf(v: unknown): Pic | null {
  const p = (typeof v === "string" ? v : text((v as Pic | null)?.p, 200)).split("|")[0];
  const z = p.startsWith("资料/") && !p.includes("..") ? picSize(p) : null;
  return z && z[0] > 0 && z[1] > 0 ? { p, w: z[0], h: z[1] } : null;
}

function toQuestions(v: unknown): Question[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 400).map((x, i) => {
    let lost = false;
    const keep = <T>(p: T | null) => ((lost ||= !p), p);
    const im = (Array.isArray(x?.im) ? x.im.slice(0, 6) : []).map((p: unknown) => keep(picOf(p))).filter(Boolean) as Pic[];
    // 材料里的图：地址后面记上宽高，排版时不用等图下载下来就知道占多大
    const m = texts(x?.m, 40, 1200).map((t) => {
      if (!t.startsWith(PIC)) return t;
      const p = keep(picOf(t.slice(1)));
      return p ? `${PIC}${p.p}|${p.w}|${p.h}` : "";
    });
    return {
      src: i + 1,
      no: Math.max(1, Math.trunc(Number(x?.no)) || i + 1),
      sec: text(x?.sec, 40) || "题目",
      q: texts(x?.q, 14, 1500),
      o: texts(x?.o, 5, 600),
      a: text(x?.a, 5),
      e: text(x?.e, 4000),
      skip: text(x?.skip, 40) || (lost ? "图没存下来" : ""),
      ...(m.some(Boolean) && { m: m.filter(Boolean), mg: Math.trunc(Number(x?.mg)) || 0 }),
      ...(im.length && { im }),
    };
  });
}

/** 四个选项的，或者判断题 */
const full = (o: string[]) => o.length >= 4 || (o.length === 2 && /^(正确|对|√)$/.test(o[0]) && /^(错误|错|×)$/.test(o[1]));
const good = (q: Question) => !q.skip && !!q.q[0] && full(q.o) && /^[A-E]+$/.test(q.a);

/** 存一份读好的卷子，只给一个考试用。同一个考试再传一次就用以前那份，批注和用过的题都接着用 */
export function savePaper(b: Record<string, unknown>, me: User) {
  const qs = toQuestions(b.qs);
  if (!qs.some(good)) throw new HttpError(400, "没有认出能用的题目。每道题要有 4 个选项和答案");
  const exam = get<{ id: string; name: string }>("select id, name from exams where id = ?", text(b.exam_id, 60));
  if (!exam) throw new HttpError(400, "先选好这份卷子是哪个考试的");
  const kind = b.kind === "zt" ? "zt" : "yt";
  const fp = createHash("sha1").update(exam.id + "|" + qs.map((q) => q.q.join("")).join("|").replace(/\s/g, "")).digest("hex");
  // 读法改进以后，个别题干会读得和以前不一样（比如以前把下一节的标题接到了题干后面），指纹就对不上了。
  // 同一个考试、题数一样、九成以上题干一字不差的，还是原来那份，不另存一份
  const twin = (l: Question[]) => l.length === qs.length && l.filter((q, i) => q.q.join("") === qs[i].q.join("")).length >= qs.length * 0.9;
  const old =
    get<{ id: string; qs: string }>("select id, qs from papers where fp = ?", fp) ??
    all<{ id: string; qs: string }>("select id, qs from papers where exam_id = ?", exam.id).find((p) => twin(parseJsonCol<Question[]>(p.qs, [])));
  if (old) {
    // 再传一次时答案更全就更新；读得比原来少（比如答案缺了几道），保留原来的
    const had = parseJsonCol<Question[]>(old.qs, []);
    const n = (l: Question[]) => l.filter((q) => !q.skip).length;
    if (n(qs) >= n(had)) {
      run("update papers set qs = ?, kind = ?, fp = ? where id = ?", JSON.stringify(qs), kind, fp, old.id);
      // 答案改了的题，原来的批注就不对了
      for (const q of qs) if (had[q.src - 1]?.a && had[q.src - 1].a !== q.a) run("delete from paper_notes where paper_id = ? and src = ?", old.id, q.src);
    }
    return { id: old.id, existed: true };
  }
  const id = newId();
  run("insert into papers (id, title, exam, exam_id, kind, fp, qs, created_by) values (?,?,?,?,?,?,?,?)", id, text(b.title, 60).trim() || (kind === "zt" ? "历年真题" : "押题卷"), exam.name, exam.id, kind, fp, JSON.stringify(qs), me.id);
  return { id, existed: false };
}

export function paperDb(id: string) {
  const p = get<PaperDb>("select id, title, exam, exam_id, kind, qs, created_by from papers where id = ?", id);
  if (!p) throw new HttpError(404, "这份卷子不在了，可能被删掉了");
  return p;
}

/** 整份卷子：题目和已经写好的批注 */
export function paperOf(id: string) {
  const p = paperDb(id);
  const notes = Object.fromEntries(all<{ src: number; note: string }>("select src, note from paper_notes where paper_id = ?", id).map((n) => [n.src, JSON.parse(n.note) as Note]));
  return { id, title: p.title, exam: p.exam, exam_id: p.exam_id, kind: p.kind, qs: parseJsonCol<Question[]>(p.qs, []), notes };
}

/** 以前读不了、现在读得了的：带材料的、带图的。读过以后还用不了的会换成别的说法 */
const OLD_SKIP = /^(要带材料|有图片|材料里有图)$/;
const qsCache = new Map<string, { raw: string; order: { src: number; sec: string }[]; total: number; mat: number }>();
/** 全部卷子，只带题号和谁用过。except 是正在做的这篇，不算用过 */
export function listPapers(me: User, except = ""): PaperInfo[] {
  // 卷子是从哪份资料收来的。带材料的题以前读不了，重新读一遍要回去找那份资料
  const from = new Map(all<{ id: string; paper: string }>("select id, paper from sources where paper is not null and paper <> '-'").map((s) => [s.paper, s.id]));
  return all<PaperDb & Record<string, unknown>>("select id, title, exam, exam_id, kind, qs, created_by from papers order by created_at desc, title").map((p) => {
    let c = qsCache.get(p.id);
    if (c?.raw !== p.qs) {
      const qs = parseJsonCol<Question[]>(p.qs, []);
      c = { raw: p.qs, order: qs.filter(good).map((q) => ({ src: q.src, sec: q.sec })), total: qs.length, mat: qs.filter((q) => OLD_SKIP.test(q.skip)).length };
      qsCache.set(p.id, c);
    }
    const used = usedOf(p.id, except);
    return {
      id: p.id,
      title: p.title,
      kind: p.kind,
      exam_id: p.exam_id,
      exam: p.exam,
      order: c.order.map((o) => ({ ...o, who: used.get(o.src)?.id === me.id ? "你" : (used.get(o.src)?.who ?? "") })),
      total: c.total,
      ...(c.mat && from.has(p.id) && { redo: { from: from.get(p.id)!, n: c.mat } }),
      can_delete: mayRemove(p, me),
    };
  });
}

export function patchPaper(id: string, b: Record<string, unknown>) {
  const p = paperDb(id);
  if (typeof b.title === "string") {
    const t = b.title.trim().slice(0, 60);
    if (!t) throw new HttpError(400, "名字不能空着");
    run("update papers set title = ? where id = ?", t, p.id);
  }
  if (b.exam_id !== undefined && b.exam_id !== p.exam_id) {
    const e = get<{ id: string; name: string }>("select id, name from exams where id = ?", String(b.exam_id));
    if (!e) throw new HttpError(400, "这个考试不在了，刷新一下");
    run("update papers set exam_id = ?, exam = ? where id = ?", e.id, e.name, p.id);
  }
  if (b.kind === "yt" || b.kind === "zt") run("update papers set kind = ? where id = ?", b.kind, p.id);
}

/* ================= 谁用过哪道题 ================= */

/** 每道题最早是谁用的 */
export function usedOf(paperId: string, except = "") {
  const out = new Map<number, { id: string | null; who: string }>();
  for (const d of all<{ srcs: string; uid: string | null; who: string | null }>(
    `select d.srcs, d.created_by as uid, u.name as who, d.created_at as at from yati_docs d left join users u on u.id = d.created_by where d.paper_id = ?
     union all
     select p.srcs, t.owner_id as uid, u.name as who, p.at from paper_uses p join tickets t on t.id = p.ticket_id left join users u on u.id = t.owner_id
     where p.paper_id = ? and p.ticket_id <> ? and t.status <> 'dropped' order by at`,
    paperId,
    paperId,
    except,
  ))
    for (const s of parseJsonCol<number[]>(d.srcs, [])) if (!out.has(s)) out.set(s, { id: d.uid, who: d.who ?? "以前的同事" });
  return out;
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
        { role: "system", content: await paperNoteSystem() },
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
