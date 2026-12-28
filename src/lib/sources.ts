import "server-only";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { COVER_DIR, all, get, newId, parseJsonCol, run, tx } from "@/lib/db";
import { ANSWERS, catsBySource, labelOf, maybePaper } from "@/lib/factory";
import { textOf } from "@/lib/reader/blocks";
import { HttpError, type User } from "@/lib/session";
import { KIND_LABEL, READER, TEXT_KINDS, type Kind, type PieceBody, type PieceRow, type Source, type SourceDetail, type SourcePage } from "@/lib/sourceTypes";

/** 内容库：资料拆成一段一段，核对过全组都能用 */

const MAX_PAGES = 400;
const MAX_PIECES = 12000;

interface SourceDb extends Omit<Source, "blank" | "ocr" | "missing" | "can_delete" | "cards" | "label" | "exam_id" | "exam" | "stale" | "maybe" | "file"> {
  subject: string | null;
  area: string | null;
  label: string | null;
  exam_id: string | null;
  exam: string | null;
  blank: string | null;
  ocr: string | null;
  ver: number;
  hash: string | null;
  file: string | null;
  paper: string | null;
  answers: number;
  missing: string | null;
  created_by: string | null;
  chars: number;
  pics: number;
  qs: number;
}
const SQL = `select s.*, u.name as who, c.name as checker, (select e.name from exams e where e.id = s.exam_id) as exam,
  (select count(*) from pieces p where p.source_id = s.id and p.warn is not null and p.off = 0) as warns,
  (select coalesce(sum(length(p.body)), 0) from pieces p where p.source_id = s.id and p.off = 0 and p.type <> 'img') as chars,
  (select count(*) from pieces p where p.source_id = s.id and p.off = 0 and p.type = 'img') as pics,
  (select count(*) from pieces p where p.source_id = s.id and p.off = 0 and p.type = 'q') as qs,
  ${ANSWERS} as answers
  from sources s left join users u on u.id = s.created_by left join users c on c.id = s.checked_by`;

const mayDelete = (s: { created_by: string | null }, me: User) => me.role === "admin" || s.created_by === me.id;

/** 大约能出几张：题一张 6 到 7 道，知识点一张五六百字，图占四分之一张 */
const cardsOf = (s: SourceDb) => Math.max(1, Math.round(s.kind === "quiz" ? s.qs / 6.6 : s.total / 580 + s.pics / 4));

const toSource = (s: SourceDb, me: User, cats?: Map<string, string[]>): Source => ({
  id: s.id,
  name: s.name,
  format: s.format,
  kind: s.kind,
  pages: s.pages,
  status: s.status,
  total: s.total,
  missing: s.missing ?? "",
  blank: parseJsonCol<number[]>(s.blank, []),
  ocr: parseJsonCol<number[]>(s.ocr, []),
  who: s.who,
  created_at: s.created_at,
  checker: s.checker,
  checked_at: s.checked_at,
  cards: cardsOf(s),
  used: get<{ n: number }>("select count(*) as n from uses u join tickets t on t.id = u.ticket_id where u.source_id = ? and t.status <> 'dropped'", s.id)?.n ?? 0,
  warns: s.warns,
  can_delete: mayDelete(s, me),
  label: labelOf(s),
  exam_id: s.exam_id ?? "",
  exam: s.exam_id ? (s.exam ?? "已经删掉的考试") : "",
  cats: s.exam_id ? [] : (cats?.get(s.id) ?? []),
  stale: s.format !== "Word" && s.ver < READER,
  maybe: maybePaper(s),
  file: s.file ?? "",
});

export const imagesOf = (id: string) => path.join(/*turbopackIgnore: true*/ COVER_DIR, "资料", id);

export async function removeSource(id: string) {
  run("delete from sources where id = ?", id);
  if (/^[\w-]{10,}$/.test(id)) await fs.rm(imagesOf(id), { recursive: true, force: true });
}

export async function listSources(me: User): Promise<Source[]> {
  // 传到一半关掉网页的，过两小时清掉
  for (const s of all<{ id: string }>("select id from sources where status = 'loading' and created_at < datetime('now','localtime','-2 hours')")) await removeSource(s.id);
  // 被新读法换掉的，没有笔记再用了就清掉（回收站里的笔记还能找回，也算在用）
  for (const s of all<{ id: string }>("select id from sources where past = 1 and paper is null and not exists (select 1 from tickets t where t.spec like '%' || sources.id || '%')")) await removeSource(s.id);
  const cats = catsBySource();
  return all<SourceDb>(`${SQL} where s.status <> 'loading' and s.past = 0 order by s.created_at desc, s.name`).map((s) => toSource(s, me, cats));
}

export function sourceDb(id: string) {
  const s = get<SourceDb>(`${SQL} where s.id = ?`, id);
  if (!s) throw new HttpError(404, "这份资料不在了，可能被删掉了");
  return s;
}

interface PieceDb {
  n: number;
  page: number;
  type: Kind;
  body: string;
  orig: string | null;
  off: number;
  warn: string | null;
}
const toPiece = (p: PieceDb): PieceRow => ({ n: p.n, page: p.page, t: p.type, body: JSON.parse(p.body) as PieceBody, edited: !!p.orig, off: !!p.off, warn: p.warn });

export function sourceOf(id: string, me: User): SourceDetail {
  const s = sourceDb(id);
  return {
    source: toSource(s, me, catsBySource()),
    pages: all<SourcePage & Record<string, unknown>>("select page, path, w, h from source_pages where source_id = ? order by page", id),
    pieces: all<PieceDb & Record<string, unknown>>("select n, page, type, body, orig, off, warn from pieces where source_id = ? order by n", id).map(toPiece),
  };
}

/* ---------- 传上来 ---------- */
const str = (v: unknown, max = 20000) => (typeof v === "string" ? v.slice(0, max) : "");
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 10) / 10 : 0);
const boxOf = (v: unknown) => {
  const b = (v ?? {}) as Record<string, unknown>;
  return { x0: num(b.x0), y0: num(b.y0), x1: num(b.x1), y1: num(b.y1) };
};

function cleanBody(v: unknown): PieceBody {
  const b = (v ?? {}) as Record<string, unknown>;
  const q = b.q as Record<string, unknown> | undefined;
  return {
    s: str(b.s),
    box: boxOf(b.box),
    ...(b.lab ? { lab: str(b.lab, 12) } : {}),
    ...(b.cap ? { cap: true } : {}),
    ...(Array.isArray(b.g) ? { g: b.g.slice(0, 400).map((r) => (Array.isArray(r) ? r.slice(0, 20).map((c) => (c === null ? null : str(c, 5000))) : [])), w: (Array.isArray(b.w) ? b.w : []).slice(0, 20).map(num) } : {}),
    ...(q ? { q: { n: Math.trunc(num(q.n)), s: str(q.s, 5000), o: (Array.isArray(q.o) ? q.o : []).slice(0, 5).map((x) => str(x, 2000)), a: str(q.a, 5), e: str(q.e), x: str(q.x) } } : {}),
    ...(Array.isArray(b.im) && b.im.length ? { im: b.im.slice(0, 200).map((x) => ({ ...boxOf(x), page: Math.trunc(num(x?.page)), ...(typeof x?.path === "string" && x.path.startsWith("资料/") && !x.path.includes("..") ? { path: x.path as string } : {}) })) } : {}),
  };
}

/** 资料叫什么：最多 12 个字，不带空格和波浪号（图的编号用它们分段） */
const labelIn = (v: unknown) => str(v, 40).replace(/[\s~:：]/g, "").slice(0, 12);
/** 只给哪个考试用。空着是通用 */
const examIn = (v: unknown) => {
  const id = str(v, 40);
  if (!id) return null;
  if (!get("select id from exams where id = ?", id)) throw new HttpError(400, "这个考试不在了，换一个");
  return id;
};

const pageList = (v: unknown) => JSON.stringify((Array.isArray(v) ? v : []).slice(0, MAX_PAGES).map(num));
const isKind = (v: unknown): v is Kind => typeof v === "string" && v in KIND_LABEL;

interface Twin {
  id: string;
  name: string;
  exam_id: string | null;
  label: string | null;
  ver: number;
  hash: string | null;
}
/** 同一个文件以前传过没有。早先没记文件指纹，就看名字和页数 */
export const twinOf = (hash: string, name: string, pages: number) =>
  hash
    ? get<Twin & Record<string, unknown>>(
        "select id, name, exam_id, label, ver, hash from sources where status <> 'loading' and past = 0 and (hash = ? or (hash is null and format = 'PDF' and name = ? and pages = ?)) order by ver desc, created_at desc limit 1",
        hash,
        name.trim().slice(0, 60),
        pages,
      )
    : undefined;
/** 有人在里面手动改过字 */
const fixed = (id: string) => !!get("select 1 from pieces where source_id = ? and orig is not null limit 1", id);
/** 已经用现在的读法读过的，就不用再读一遍 */
export function readBefore(hash: string, name: string, pages: number) {
  const s = twinOf(hash, name, pages);
  return s && s.ver >= READER ? { id: s.id, name: s.name, existed: true, exam_id: s.exam_id ?? "" } : null;
}

/**
 * 以前读过的同一份，字一个没变，只是读法细处变了（词中间的空格、哪段是标题、图注、哪些要提醒）：
 * 没人改过的段落换成新读的，图还用存着的；人关掉的提醒、点了“不用”的照旧
 */
function refresh(id: string, rows: { t: Kind; body: PieceBody; off: number; warn: string | null }[]) {
  const had = all<{ body: string; orig: string | null; off: number; warn: string | null }>("select body, orig, off, warn from pieces where source_id = ? order by n", id);
  if (had.length !== rows.length) return;
  const bare = (b: PieceBody) => textOf(b).replace(/\s/g, "");
  tx(() =>
    rows.forEach((r, n) => {
      const o = had[n];
      const ob = JSON.parse(o.body) as PieceBody;
      if (o.orig || bare(ob) !== bare(r.body)) return;
      run("update pieces set type = ?, body = ?, off = ?, warn = ? where source_id = ? and n = ?", r.t, JSON.stringify({ ...r.body, ...(ob.im && { im: ob.im }) }), o.off || r.off ? 1 : 0, o.warn === null ? null : r.warn, id, n);
    }),
  );
}

/** 存拆好的内容，图后面一页一页传。同一份资料已经有了就返回以前那份；以前是旧读法读的，传完就换成这份新的 */
/** 给哪几个类目用：只留真有的类目 */
const catsIn = (v: unknown) => {
  const have = new Set(all<{ id: string }>("select id from cats").map((c) => c.id));
  return [...new Set((Array.isArray(v) ? v : []).map((x) => str(x, 40)).filter((x) => have.has(x)))];
};
const setCats = (id: string, cats: string[]) => {
  run("delete from source_cats where source_id = ?", id);
  for (const c of cats) run("insert into source_cats (source_id, cat_id) values (?,?)", id, c);
};
export async function createSource(b: Record<string, unknown>, me: User) {
  const list = Array.isArray(b.pieces) ? (b.pieces as Record<string, unknown>[]) : [];
  const pages = Math.trunc(num(b.pages));
  if (!list.length || pages < 1) throw new HttpError(400, "这份资料里没有读到内容");
  if (pages > MAX_PAGES || list.length > MAX_PIECES) throw new HttpError(400, `一份最多 ${MAX_PAGES} 页，拆成几份再传`);
  const rows = list.filter((p) => isKind(p.t)).map((p) => ({ t: p.t as Kind, page: Math.trunc(num(p.page)), body: cleanBody(p), off: p.off ? 1 : 0, warn: str(p.warn, 200) || null }));
  const fp = createHash("sha1").update(pages + "|" + rows.map((r) => textOf(r.body)).join("|").replace(/\s/g, "")).digest("hex");
  const old = get<{ id: string; name: string; status: string; created_by: string | null; exam_id: string | null; ver: number }>("select id, name, status, created_by, exam_id, ver from sources where fp = ?", fp);
  const hash = str(b.hash, 60);
  if (old && old.status !== "loading" && old.ver < READER) refresh(old.id, rows);
  if (old && old.status !== "loading") run("update sources set ver = ?, hash = coalesce(hash, ?), past = 0, paper = case when paper = '-' then '-' end where id = ?", READER, hash || null, old.id);
  if (old && old.status !== "loading") return { id: old.id, name: old.name, existed: true, exam_id: old.exam_id ?? "" };
  if (old) await removeSource(old.id); // 上次传到一半断了，重新来
  const id = newId();
  const twin = twinOf(hash, str(b.name, 60), pages);
  // 换掉旧的那份时，名字、叫什么、给谁用都照旧
  const name = twin?.name ?? (str(b.name, 60).trim() || "没起名字的资料");
  const exam = twin ? twin.exam_id : examIn(b.exam_id);
  tx(() => {
    run(
      "insert into sources (id, name, format, label, exam_id, kind, pages, fp, total, missing, blank, ocr, ver, hash, swap, created_by) values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      id, name, b.format === "Word" ? "Word" : "PDF", (twin ? twin.label : labelIn(b.label)) || null, exam, b.kind === "quiz" ? "quiz" : "note", pages, fp, Math.trunc(num(b.total)), str(b.missing, 500) || null, pageList(b.blank), pageList(b.ocr), READER, hash || null, twin?.id ?? null, me.id,
    );
    rows.forEach((r, n) => run("insert into pieces (source_id, n, page, type, body, off, warn) values (?,?,?,?,?,?,?)", id, n, r.page, r.t, JSON.stringify(r.body), r.off, r.warn));
    // 换掉旧的那份时，给哪几个类目用也照旧
    if (twin) run("insert into source_cats (source_id, cat_id) select ?, cat_id from source_cats where source_id = ?", id, twin.id);
    else if (!exam) setCats(id, catsIn(b.cats));
  });
  return { id, name, existed: false, again: !!twin && !fixed(twin.id), kept: !!twin && fixed(twin.id), exam_id: exam ?? "" };
}

/** 正在传的那一份，只有传的人能接着传 */
export function uploading(id: string, me: User) {
  const s = get<{ status: string; created_by: string | null; pages: number; format: string }>("select status, created_by, pages, format from sources where id = ?", id);
  if (!s) throw new HttpError(404, "这份资料不在了，重新传一次");
  if (s.status !== "loading" || s.created_by !== me.id) throw new HttpError(409, "这份资料已经传完了");
  return s;
}

export function addPage(id: string, page: SourcePage, shots: Shot[]) {
  tx(() => {
    run("insert or replace into source_pages (source_id, page, path, w, h) values (?,?,?,?,?)", id, page.page, page.path, page.w, page.h);
    putShots(id, shots);
  });
}
/** Word 没有整页的图，只收里面的图片 */
export const addShots = (id: string, shots: Shot[]) => tx(() => putShots(id, shots));
type Shot = { n: number; i: number; path: string };
/** 截下来的图各归各的那一段 */
function putShots(id: string, shots: Shot[]) {
  const by = new Map<number, Shot[]>();
  for (const s of shots) by.set(s.n, [...(by.get(s.n) ?? []), s]);
  for (const [n, list] of by) {
    const p = get<{ body: string }>("select body from pieces where source_id = ? and n = ?", id, n);
    if (!p) continue;
    const body = JSON.parse(p.body) as PieceBody;
    for (const s of list) if (body.im?.[s.i]) body.im[s.i].path = s.path;
    run("update pieces set body = ? where source_id = ? and n = ?", JSON.stringify(body), id, n);
  }
}

export function finishUpload(id: string, me: User) {
  const s = uploading(id, me);
  const n = get<{ n: number }>("select count(*) as n from source_pages where source_id = ?", id)!.n;
  // Word 没有整页的图，只存文字
  if (s.format !== "Word" && n < s.pages) throw new HttpError(409, `还差 ${s.pages - n} 页没传完`);
  tx(() => {
    run("update sources set status = 'check' where id = ?", id);
    const old = get<{ swap: string | null }>("select swap from sources where id = ?", id)?.swap;
    if (!old) return;
    run("update or ignore lends set ref = ? where ref = ?", id, old);
    // 手动改过字的不能悄悄换掉，两份都留着，让人自己删
    if (!fixed(old)) run("update sources set past = 1 where id = ?", old);
    run("update sources set swap = null where id = ?", id);
  });
}

/** 留一份原文件：以后读法改好了，点一下就能重新读，不用再找出来传 */
export async function keepFile(id: string, file: File, me: User) {
  uploading(id, me);
  if (file.size > 80 * 1024 * 1024) return;
  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.toString("latin1", 0, 1024).indexOf("%PDF") < 0) throw new HttpError(400, "这个文件不是 PDF");
  await fs.mkdir(imagesOf(id), { recursive: true });
  await fs.writeFile(path.join(imagesOf(id), "原文件.pdf"), buf);
  run("update sources set file = ? where id = ?", `资料/${id}/原文件.pdf`, id);
}

/** 没留原文件的旧资料，用存着的文字和图重新读过以后存成一份新的，换掉旧的。名字、给谁用、核对过没有都照旧，手动改过的字也在里面 */
export async function renewSource(id: string, b: Record<string, unknown>) {
  const s = sourceDb(id);
  const list = Array.isArray(b.pieces) ? (b.pieces as Record<string, unknown>[]) : [];
  if ((s.status as string) === "loading") throw new HttpError(409, "这份资料还没传完");
  if (!list.length || list.length > MAX_PIECES) throw new HttpError(400, "这份资料里没有读到内容");
  if (s.ver >= READER) return { id };
  const now = all<{ page: number; type: string; body: string; off: number }>("select page, type, body, off from pieces where source_id = ? order by n", id);
  const have = new Set(now.flatMap((p) => ((JSON.parse(p.body) as PieceBody).im ?? []).map((x) => x.path)));
  const rows = list.filter((p) => isKind(p.t)).map((p) => {
    const body = cleanBody(p);
    // 只能用这份资料自己的图
    if (body.im) body.im = body.im.map(({ path: x, ...at }) => ({ ...at, ...(x && have.has(x) ? { path: x } : {}) }));
    return { t: p.t as Kind, page: Math.trunc(num(p.page)), body, off: p.off ? 1 : 0, warn: str(p.warn, 200) || null };
  });
  // 读出来和原来一样，就不用换
  if (rows.length === now.length && rows.every((r, i) => r.t === now[i].type && r.off === now[i].off && textOf(r.body) === textOf(JSON.parse(now[i].body) as PieceBody))) {
    run("update sources set ver = ? where id = ?", READER, id);
    return { id };
  }
  const fp = createHash("sha1").update(s.pages + "|" + rows.map((r) => textOf(r.body)).join("|").replace(/\s/g, "")).digest("hex");
  const twin = get<{ id: string }>("select id from sources where fp = ? and id <> ? and status <> 'loading'", fp, id);
  const swap = (to: string) => {
    run("update or ignore lends set ref = ? where ref = ?", to, id);
    // 文字没变、只是分法变了的，两份的 fp 一样，旧的让出来
    run("update sources set past = 1, fp = fp || '-' || id where id = ?", id);
  };
  // 同一份以前传过两次的，并成一份
  if (twin) {
    tx(() => {
      swap(twin.id);
      run("update sources set ver = ?, past = 0 where id = ?", READER, twin.id);
    });
    return { id: twin.id };
  }
  const to = newId();
  const [from, into] = [`资料/${id}/`, `资料/${to}/`];
  const move = (p: string) => (p.startsWith(from) ? into + p.slice(from.length) : p);
  await fs.cp(imagesOf(id), imagesOf(to), { recursive: true });
  try {
    tx(() => {
      swap(to);
      run(
        `insert into sources (id, name, format, label, exam_id, kind, pages, status, fp, total, missing, blank, ocr, ver, hash, file, paper, created_by, checked_by, checked_at)
         select ?, name, format, label, exam_id, ?, pages, status, ?, ?, ?, ?, ?, ?, hash, replace(file, ?, ?), paper, created_by, checked_by, checked_at from sources where id = ?`,
        to, b.kind === "quiz" ? "quiz" : "note", fp, Math.trunc(num(b.total)), str(b.missing, 500) || null, pageList(b.blank), pageList(b.ocr), READER, from, into, id,
      );
      for (const p of all<SourcePage & Record<string, unknown>>("select page, path, w, h from source_pages where source_id = ?", id)) run("insert into source_pages (source_id, page, path, w, h) values (?,?,?,?,?)", to, p.page, move(p.path), p.w, p.h);
      rows.forEach((r, n) => run("insert into pieces (source_id, n, page, type, body, off, warn) values (?,?,?,?,?,?,?)", to, n, r.page, r.t, JSON.stringify({ ...r.body, ...(r.body.im && { im: r.body.im.map((x) => ({ ...x, ...(x.path && { path: move(x.path) }) })) }) }), r.off, r.warn));
    });
  } catch (e) {
    await fs.rm(imagesOf(to), { recursive: true, force: true });
    throw e;
  }
  return { id: to };
}

/** 收成了一份卷子：这份资料不再单独抽，正在做的笔记换成卷子里的题 */
export function turnedPaper(id: string, paper: string) {
  sourceDb(id);
  tx(() => {
    run("insert or ignore into lends (exam_id, ref) select exam_id, ? from lends where ref = ?", paper, id);
    run("update sources set past = 1, paper = ? where id = ?", paper, id);
  });
}

/* ---------- 核对和修改 ---------- */
export function patchSource(id: string, b: Record<string, unknown>, me: User) {
  const s = sourceDb(id);
  if (typeof b.name === "string") {
    const name = b.name.trim().slice(0, 60);
    if (!name) throw new HttpError(400, "名字不能空着");
    run("update sources set name = ? where id = ?", name, id);
  }
  if (b.label !== undefined) {
    const label = labelIn(b.label);
    if (!label) throw new HttpError(400, "给这份资料起个名字，比如公基、企业文化");
    run("update sources set label = ? where id = ?", label, id);
  }
  if (b.exam_id !== undefined) {
    const exam = examIn(b.exam_id);
    tx(() => {
      run("update sources set exam_id = ? where id = ?", exam, id);
      // 变成通用的，或者归了那个考试，就不用再“拿过来”了
      if (exam) run("delete from lends where ref = ? and exam_id = ?", id, exam);
      else run("delete from lends where ref = ?", id);
      if (exam) run("delete from source_cats where source_id = ?", id);
    });
  }
  // 类目通用的给哪几个类目用。空的是所有类目
  if (b.cats !== undefined && !get<{ exam_id: string | null }>("select exam_id from sources where id = ?", id)?.exam_id) tx(() => setCats(id, catsIn(b.cats)));
  // 不是卷子，或者收错了要改回来
  if (b.paper === false) run("update sources set paper = '-', past = 0 where id = ?", id);
  if (b.status === "ready") finishUpload(id, me);
  else if (b.status === "ok" || b.status === "check") {
    if ((s.status as string) === "loading") throw new HttpError(409, "这份资料还没传完");
    if (b.status === "ok") run("update sources set status = 'ok', checked_by = ?, checked_at = datetime('now','localtime') where id = ?", me.id, id);
    else run("update sources set status = 'check', checked_by = null, checked_at = null where id = ?", id);
  }
}

/** 改一段：文字、是标题还是正文、用不用。第一次改之前的样子会留着，随时能还原 */
export function patchPiece(id: string, n: number, b: Record<string, unknown>, me: User): PieceRow {
  sourceDb(id);
  const find = () => get<PieceDb & Record<string, unknown>>("select n, page, type, body, orig, off, warn from pieces where source_id = ? and n = ?", id, n);
  const p = find();
  if (!p) throw new HttpError(404, "这一段不在了，刷新一下");
  const old = JSON.parse(p.body) as PieceBody;
  const orig = p.orig ?? JSON.stringify({ t: p.type, body: old });
  const save = (type: Kind, body: PieceBody, keep: string | null) =>
    run("update pieces set type = ?, body = ?, orig = ?, edited_by = ?, edited_at = datetime('now','localtime') where source_id = ? and n = ?", type, JSON.stringify(body), keep, me.id, id, n);
  if (b.undo) {
    if (p.orig) {
      const o = JSON.parse(p.orig) as { t: Kind; body: PieceBody };
      save(o.t, o.body, null);
    }
  } else if (b.body || b.t) {
    // 位置和图不能改，只收文字
    const next = b.body ? { ...cleanBody(b.body), box: old.box, im: old.im, w: old.w, lab: old.lab } : old;
    if (b.body) {
      if (!!old.g !== !!next.g || (old.g && (next.g!.length !== old.g.length || next.g!.some((r, i) => r.length !== old.g![i].length)))) throw new HttpError(400, "表格的行列对不上，刷新一下再改");
      if (!!old.q !== !!next.q || (old.q && next.q!.o.length !== old.q.o.length)) throw new HttpError(400, "选项数对不上，刷新一下再改");
      // 原文就没写答案的题，改别的地方时答案可以先空着
      if (next.q && !(next.q.a === "" && old.q!.a === "") && (!/^[A-E]+$/.test(next.q.a) || [...next.q.a].some((c) => c.charCodeAt(0) - 65 >= next.q!.o.length))) throw new HttpError(400, "答案要写选项的字母，比如 B 或者 ACD");
      if (next.q) next.q.n = old.q!.n;
      if (!next.g && !next.q && p.type !== "img" && !next.s.trim()) throw new HttpError(400, "这一段不能清空，不想用就点“不用”");
    }
    const t = b.t === undefined ? p.type : (b.t as Kind);
    if (t !== p.type && !(t in TEXT_KINDS && p.type in TEXT_KINDS)) throw new HttpError(400, "这一段不能换成这种");
    const same = JSON.stringify({ t, body: next }) === orig;
    if (JSON.stringify(next) !== p.body || t !== p.type) save(t, next, same ? null : orig);
    // 缺的答案补上了，提醒跟着去掉
    if (old.q && !old.q.a && next.q?.a) run("update pieces set warn = null where source_id = ? and n = ? and warn like '缺答案%'", id, n);
  }
  if (typeof b.off === "boolean") run("update pieces set off = ? where source_id = ? and n = ?", b.off ? 1 : 0, id, n);
  if (b.seen) run("update pieces set warn = null where source_id = ? and n = ?", id, n);
  return toPiece(find()!);
}

export { mayDelete };
