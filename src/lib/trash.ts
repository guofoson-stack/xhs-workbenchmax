import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { COVER_DIR, all, get, newId, run, tx } from "@/lib/db";
import { HttpError, type User } from "@/lib/session";
import { imagesOf } from "@/lib/sources";
import { canEdit, log, patchTicket } from "@/lib/tickets";
import type { TrashKind, TrashRow } from "@/lib/trashTypes";

/**
 * 回收站。删东西时把它在各张表里的行原样抄一份存起来，再从表里拿掉，所以别的地方查数据不用管“删没删”。
 * 图和原文件先留在磁盘上，彻底删的时候才删。
 */
type Rows = Record<string, Record<string, unknown>[]>;
interface Data {
  rows: Rows;
  /** 笔记删之前是什么状态 */
  status?: string;
  /** 删了以后别的表里会断开的：[表, 列, 那几行的编号] */
  links?: [string, string, string[]][];
}
interface TrashDb {
  id: string;
  kind: TrashKind;
  ref: string;
  name: string;
  by_id: string;
  at: string;
  data: string;
}
export const KEEP = 30;

/** 每一种东西：主表、跟着它走的表、谁能删 */
const DEF: Record<Exclude<TrashKind, "note">, { table: string; more: [string, string][]; links: [string, string][]; none: string; no: string }> = {
  exam: { table: "exams", more: [["lends", "exam_id"]], links: [["tickets", "exam_id"], ["topics", "exam_id"], ["generations", "exam_id"]], none: "这个考试已经不在了", no: "只有建这个考试的人和管理员能删" },
  src: { table: "sources", more: [["source_pages", "source_id"], ["pieces", "source_id"], ["lends", "ref"]], links: [], none: "这份资料已经不在了", no: "只有上传的人和管理员能删这份资料" },
  paper: { table: "papers", more: [["paper_notes", "paper_id"], ["paper_uses", "paper_id"], ["lends", "ref"]], links: [], none: "这份卷子已经不在了", no: "只有上传的人和管理员能删这份卷子" },
  photo: { table: "photos", more: [], links: [], none: "这张照片已经不在了", no: "只有传的人和管理员能删" },
  hit: { table: "notes", more: [["elements", "note_id"], ["ticket_notes", "note_id"]], links: [["tickets", "note_id"]], none: "这篇对标已经不在了", no: "只能删自己加的、还没审核的对标" },
};
const pick = (table: string, col: string, id: string) => all<Record<string, unknown>>(`select * from ${table} where ${col} = ?`, id);

/** 放进回收站，返回回收站里的编号，用来撤销 */
export function toTrash(kind: TrashKind, id: string, me: User): string {
  const no = newId();
  const keep = (name: string, data: Data) => run("insert into trash (id, kind, ref, name, by_id, data) values (?,?,?,?,?,?)", no, kind, id, name.slice(0, 80), me.id, JSON.stringify(data));
  tx(() => {
    if (kind === "note") {
      const t = get<{ status: string; owner_id: string | null; exam_name: string; title: string | null }>("select status, owner_id, exam_name, title from tickets where id = ?", id);
      if (!t || t.status === "dropped") throw new HttpError(404, "这篇已经不在了，刷新一下");
      if (!canEdit(t, me)) throw new HttpError(403, "这篇是别人在做的，你不能删");
      const more = ["uses", "paper_uses", "ticket_images"];
      keep(t.title ? `${t.exam_name}：${t.title}` : t.exam_name, { rows: Object.fromEntries(more.map((x) => [x, pick(x, "ticket_id", id)])), status: t.status });
      for (const x of more) run(`delete from ${x} where ticket_id = ?`, id);
      patchTicket(id, { status: "dropped" });
      log(id, me, "删掉了，在回收站");
      return;
    }
    const d = DEF[kind];
    const [row] = pick(d.table, "id", id);
    if (!row) throw new HttpError(404, d.none);
    const mine = row.created_by === me.id && (kind !== "hit" || row.review === "pending");
    if (me.role !== "admin" && !mine) throw new HttpError(403, d.no);
    keep(String(kind === "photo" ? (row.exam_id ? `${get<{ n: string }>("select coalesce(short_name, name) as n from exams where id = ?", String(row.exam_id))?.n ?? "考试"}的${row.kind === "logo" ? "标志" : "图片"}` : `${row.city}的地标照片`) : (row.name ?? row.title ?? "")), {
      rows: Object.fromEntries([[d.table, [row]], ...d.more.map(([t, c]) => [t, pick(t, c, id)])]),
      links: d.links.map(([t, c]) => [t, c, all<{ id: string }>(`select id from ${t} where ${c} = ?`, id).map((x) => x.id)]),
    });
    run(`delete from ${d.table} where id = ?`, id);
  });
  return no;
}

function rowOf(id: string, me: User) {
  const t = get<TrashDb>("select * from trash where id = ?", id);
  if (!t) throw new HttpError(404, "回收站里没有这一条了，刷新一下");
  if (me.role !== "admin" && t.by_id !== me.id) throw new HttpError(403, "这是别人删的，让管理员来找回");
  return t;
}
function put(table: string, row: Record<string, unknown>) {
  const cols = all<{ name: string }>(`pragma table_info(${table})`).map((c) => c.name).filter((c) => c in row);
  run(`insert into ${table} (${cols.join(",")}) values (${cols.map(() => "?").join(",")})`, ...cols.map((c) => row[c] as string | number | null));
}

/** 放回原来的地方 */
export function restore(id: string, me: User) {
  const t = rowOf(id, me);
  const d = JSON.parse(t.data) as Data;
  tx(() => {
    if (t.kind === "note") {
      if (!get("select id from tickets where id = ?", t.ref)) throw new HttpError(404, "这篇找不回来了");
      patchTicket(t.ref, { status: d.status ?? "making" });
      log(t.ref, me, "从回收站找回来了");
    }
    const main = t.kind === "note" ? "" : DEF[t.kind].table;
    for (const [table, rows] of Object.entries(d.rows))
      for (const r of rows)
        try {
          put(table, r);
        } catch (e) {
          // 用到它的笔记后来被彻底删了，那一条就不用放回去。主表的放不回去才是真的不行
          if (table === main) throw /unique/i.test((e as Error).message) ? new HttpError(409, `已经又有一个一样的“${t.name}”了，不用找回`) : e;
        }
    for (const [table, col, ids] of d.links ?? []) for (const x of ids) run(`update ${table} set ${col} = ? where id = ? and ${col} is null`, t.ref, x);
    run("delete from trash where id = ?", id);
  });
}

/** 彻底删掉，图和原文件一起删 */
export async function purge(id: string, me: User | null) {
  const t = me ? rowOf(id, me) : get<TrashDb>("select * from trash where id = ?", id);
  if (!t) return;
  const d = JSON.parse(t.data) as Data;
  tx(() => {
    if (t.kind === "note") run("delete from tickets where id = ? and status = 'dropped'", t.ref);
    run("delete from trash where id = ?", id);
  });
  const paths = Object.values(d.rows).flat().flatMap((r) => [r.path, r.cover_path]).filter((x): x is string => typeof x === "string");
  for (const p of paths) {
    const file = path.resolve(/*turbopackIgnore: true*/ COVER_DIR, p);
    if (file.startsWith(path.resolve(COVER_DIR) + path.sep)) await fs.rm(file, { force: true });
  }
  if (t.kind === "src" && /^[\w-]{10,}$/.test(t.ref)) await fs.rm(imagesOf(t.ref), { recursive: true, force: true });
}

/** 回收站里有什么。管理员看全部，同事看自己删的。放满 30 天的顺手清掉 */
export async function trashList(me: User): Promise<TrashRow[]> {
  for (const x of all<{ id: string }>("select id from trash where at < datetime('now','localtime',?)", `-${KEEP} days`)) await purge(x.id, null);
  return all<Omit<TrashDb, "data"> & { who: string | null }>(
    `select t.id, t.kind, t.ref, t.name, t.by_id, t.at, u.name as who from trash t left join users u on u.id = t.by_id ${me.role === "admin" ? "" : "where t.by_id = ?"} order by t.at desc, t.rowid desc`,
    ...(me.role === "admin" ? [] : [me.id]),
  ).map((t) => ({ id: t.id, kind: t.kind, name: t.name, who: t.by_id === me.id ? "你" : (t.who ?? "已删除的同事"), at: t.at, left: Math.max(0, KEEP - Math.floor((Date.now() - Date.parse(t.at.replace(" ", "T"))) / 86400000)) }));
}
