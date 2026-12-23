import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { runChecks } from "@/lib/checks";
import { readSettings } from "@/lib/config";
import { COVER_DIR, all, db, get, newId, parseJsonCol, run } from "@/lib/db";
import { isCurrent, parseInfo, progressOf, targetScenes, todayStr } from "@/lib/examInfo";
import { examBlock } from "@/lib/retrieve";
import { findHits } from "@/lib/sensitive";
import { allRules } from "@/lib/sensitiveStore";
import { HttpError, type User } from "@/lib/session";
import { MAX_FILE_MB, stepOf, type BenchNote, type TicketDetail, type TicketRow, type TicketStatus } from "@/lib/ticketTypes";
import type { CoverSpec, ElementType, Exam } from "@/lib/types";

/** 数据库里的一行选题单 */
export interface TicketDb {
  id: string;
  topic_id: string | null;
  exam_id: string | null;
  exam_name: string;
  scene: string | null;
  owner_id: string | null;
  account: string | null;
  due_at: string | null;
  status: TicketStatus;
  note_id: string | null;
  cover_options: string | null;
  cover_spec: string | null;
  cover_path: string | null;
  inner_done: number;
  titles: string | null;
  title: string | null;
  body: string | null;
  tags: string | null;
  back_step: string | null;
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  submitted_at: string | null;
  ai_labelled: number;
  post_url: string | null;
  published_at: string | null;
  likes: number | null;
  collects: number | null;
  comments: number | null;
  recap_at: string | null;
  created_by: string | null;
  created_at: string;
}

export function ticketOf(id: string) {
  const t = get<TicketDb>("select * from tickets where id = ?", id);
  if (!t) throw new HttpError(404, "这张选题单不在了");
  return t;
}

export const canEdit = (t: { owner_id: string | null }, me: User) => me.role === "admin" || t.owner_id === me.id;

/** 改内容之前都走这里：必须是负责人或管理员，而且单子还在制作中 */
export function editable(id: string, me: User) {
  const t = ticketOf(id);
  if (!canEdit(t, me)) throw new HttpError(403, "只有负责人和管理员能改这张选题单");
  if (t.status !== "making") throw new HttpError(409, t.status === "dropped" ? "这张选题单已作废" : "已经提交了，要改先点「撤回修改」");
  return t;
}

export function log(ticketId: string, user: User, text: string) {
  run("insert into ticket_logs (ticket_id, user_id, text) values (?,?,?)", ticketId, user.id, text);
}

/** 更新若干列；列名只来自代码，不接收外部输入 */
export function patchTicket(id: string, cols: Record<string, string | number | null>) {
  const keys = Object.keys(cols);
  if (!keys.length) return;
  run(
    `update tickets set ${keys.map((k) => `${k} = ?`).join(", ")}, updated_at = datetime('now','localtime') where id = ?`,
    ...keys.map((k) => cols[k]),
    id
  );
}

/* ================= 列表 ================= */

const ROW_SQL = `select t.*, u.name as owner from tickets t left join users u on u.id = t.owner_id`;

function toRow(t: TicketDb & { owner: string | null }): TicketRow {
  return {
    id: t.id,
    exam_id: t.exam_id,
    exam_name: t.exam_name,
    scene: t.scene,
    owner_id: t.owner_id,
    owner: t.owner,
    account: t.account,
    due_at: t.due_at,
    status: t.status,
    step: stepOf(t),
    back_step: t.back_step,
    review_note: t.review_note,
    title: t.title,
    cover_path: t.cover_path,
    published_at: t.published_at,
    created_at: t.created_at,
  };
}

/** 还没发布的选题单，按截止时间排（没定时间的排最后） */
export function activeTickets() {
  return all<TicketDb & { owner: string | null }>(
    `${ROW_SQL} where t.status in ('making','review','approved') order by t.due_at is null, t.due_at, t.created_at`
  ).map(toRow);
}

export function ticketsOfTopics(ids: string[]) {
  if (!ids.length) return [];
  return all<TicketDb & { owner: string | null }>(
    `${ROW_SQL} where t.status != 'dropped' and t.topic_id in (${ids.map(() => "?").join(",")}) order by t.created_at`,
    ...ids
  ).map((t) => ({ ...toRow(t), topic_id: t.topic_id }));
}

export function reviewCount() {
  return get<{ n: number }>("select count(*) as n from tickets where status = 'review'")?.n ?? 0;
}

/* ================= 对标 ================= */

interface NoteDb {
  id: string;
  title: string;
  url: string | null;
  body: string | null;
  cover_path: string | null;
  cover_text: string | null;
  likes: number | null;
  collects: number | null;
  comments: number | null;
  scene: string | null;
  exam_category: string | null;
  summary: string | null;
  published_at: string | null;
  created_at: string;
  image_count: number | null;
}

const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toLocaleDateString("sv-SE");

/** 笔记 → 页面要的对标信息（一次查完积木和使用情况） */
function toBench(notes: NoteDb[], ticketId: string): BenchNote[] {
  if (!notes.length) return [];
  const s = readSettings();
  const since = daysAgo(s.benchDays);
  const ids = notes.map((n) => n.id);
  const marks = ids.map(() => "?").join(",");
  const els = all<{ note_id: string; type: ElementType; template: string; pattern: string | null; detail: string | null }>(
    `select note_id, type, template, pattern, detail from elements where note_id in (${marks}) order by rating desc, created_at`,
    ...ids
  );
  const used = all<{ note_id: string; exam_name: string }>(
    `select note_id, exam_name from tickets where status != 'dropped' and id != ? and created_at >= ? and note_id in (${marks})`,
    ticketId,
    daysAgo(30),
    ...ids
  );
  const attached = new Set(all<{ note_id: string }>("select note_id from ticket_notes where ticket_id = ?", ticketId).map((r) => r.note_id));
  return notes.map((n) => {
    const elements: BenchNote["elements"] = {};
    for (const e of els) if (e.note_id === n.id && !elements[e.type]) elements[e.type] = { template: e.template, pattern: e.pattern, detail: parseJsonCol(e.detail, {}) };
    return {
      ...n,
      likes: n.likes ?? 0,
      collects: n.collects ?? 0,
      comments: n.comments ?? 0,
      attached: attached.has(n.id),
      // 没记发布日期的旧笔记按入库日期算
      fit: (n.published_at || n.created_at).slice(0, 10) >= since && (n.likes ?? 0) + (n.collects ?? 0) >= s.benchHeat,
      used_by: [...new Set(used.filter((u) => u.note_id === n.id).map((u) => u.exam_name))],
      elements,
    };
  });
}

/**
 * 给选题单推荐对标：先是专门为它采的，再按「够门槛 → 没被别的单子用过 → 同场景 → 同类别 → 收藏」排。
 */
export function recommend(t: TicketDb, limit = 30) {
  const category = t.exam_id ? get<{ category: string }>("select category from exams where id = ?", t.exam_id)?.category : undefined;
  const notes = all<NoteDb>("select * from notes where review != 'rejected' order by coalesce(collects,0) desc limit 1000");
  const list = toBench(notes, t.id);
  const mine = new Set([t.note_id]);
  const score = (n: BenchNote) =>
    (n.attached || mine.has(n.id) ? 1000 : 0) + (n.fit ? 100 : 0) + (n.used_by.length ? 0 : 50) + (t.scene && n.scene === t.scene ? 30 : 0) + (category && n.exam_category === category ? 10 : 0);
  return list
    .map((n) => ({ n, s: score(n) }))
    .sort((a, b) => b.s - a.s || b.n.collects - a.n.collects)
    .slice(0, limit)
    .map((x) => x.n);
}

export function benchOf(t: { id: string; note_id: string | null }) {
  if (!t.note_id) return null;
  const n = get<NoteDb>("select * from notes where id = ?", t.note_id);
  return n ? toBench([n], t.id)[0] : null;
}

/** 把一篇入库笔记挂到选题单上；还没选主对标时直接设为主对标 */
export function attachNote(t: TicketDb, noteId: string, me: User) {
  const n = get<{ title: string; review: string }>("select title, review from notes where id = ?", noteId);
  if (!n) throw new HttpError(404, "爆款库里没有这篇笔记");
  if (n.review === "rejected") throw new HttpError(400, "这篇被管理员退回过，换一篇吧");
  run("insert or ignore into ticket_notes (ticket_id, note_id) values (?,?)", t.id, noteId);
  if (!t.note_id) patchTicket(t.id, { note_id: noteId });
  log(t.id, me, `挂上对标《${n.title}》`);
}

/** 正在给哪张单子采集对标：12 小时内有效，单子提交后自动失效 */
export function collectingTicket(me: User) {
  const r = get<{ collect_ticket: string | null; collect_at: string | null }>("select collect_ticket, collect_at from users where id = ?", me.id);
  if (!r?.collect_ticket || !r.collect_at || Date.now() - Date.parse(r.collect_at) > 12 * 3600_000) return null;
  const t = get<TicketDb>("select * from tickets where id = ? and status = 'making'", r.collect_ticket);
  return t && canEdit(t, me) ? t : null;
}

/* ================= 考情 ================= */

export const examOf = (id: string | null) => (id ? (get<Exam>("select * from exams where id = ?", id) ?? null) : null);

/** 写文案用：考情文字版。没关联考情时返回「不许写具体事实」的提示 */
export const factsOf = (t: { exam_id: string | null; exam_name: string }) => examBlock(examOf(t.exam_id), t.exam_name);

/** 这个考试现在适合写什么、处在哪个节点 */
export function stageOf(exam: Exam | null) {
  const info = exam ? parseInfo(exam.info) : null;
  const { scenes, reason } = targetScenes(info);
  const p = info && progressOf(info);
  // 「报名已结束」后面补上下一个节点，不然看不出离笔试还有几天
  const label = p ? (p.phase === "待开始" && p.next ? `${p.label}，${p.daysToNext} 天后${p.next.event}` : p.label) : exam ? exam.stage || "时间待公布" : "没有考情";
  return { scene: scenes[0], scenes, reason, label, linked: !!exam };
}

const squash = (s: string) => s.replace(/\d{4}\s*年?(度)?/g, "").replace(/[\s（）()【】《》·\-—]/g, "").replace(/(公开)?(招聘|招录|考试|笔试|公告)/g, "");

/**
 * 热点名对上考情库里的哪一个。只认全名、简称，或者一方完整包含另一方，而且只对上唯一一个；
 * 拿不准就不对（对错考试会把别的考试的时间写进笔记），让人在页面上选。
 */
export function matchExam(name: string): string | null {
  const exams = all<{ id: string; name: string; short_name: string | null }>("select id, name, short_name from exams");
  const n = squash(name);
  const exact = exams.filter((e) => e.name === name || e.short_name === name || squash(e.name) === n || (e.short_name && squash(e.short_name) === n));
  if (exact.length) return exact.length === 1 ? exact[0].id : null;
  const near = exams.filter((e) =>
    [e.name, e.short_name].some((x) => {
      const m = squash(x ?? "");
      return Math.min([...m].length, [...n].length) >= 5 && (m.includes(n) || n.includes(m));
    })
  );
  return near.length === 1 ? near[0].id : null;
}

/* ================= 详情 ================= */

const coverText = (c: CoverSpec | null) => (c ? [c.main, c.sub, c.badge, ...(c.lines ?? [])].filter(Boolean).join(" ") : "");

export function detailOf(id: string, me: User): TicketDetail {
  const t = ticketOf(id);
  const exam = examOf(t.exam_id);
  const info = exam ? parseInfo(exam.info) : null;
  const bench = benchOf(t);
  const rules = allRules();
  const images = all<{ id: string; path: string; role: string | null; text: string | null; expires_at: string | null }>(
    `select i.id, i.path, i.role, p.text, p.expires_at from ticket_images i left join pages p on p.id = i.page_id where i.ticket_id = ? order by i.position`,
    id
  ).map(({ text, expires_at, ...x }) => ({ ...x, stale: !!expires_at && expires_at <= todayStr(), hits: [...new Set(findHits(text ?? "", rules).map((h) => h.text))].slice(0, 5) }));
  const cover = parseJsonCol<CoverSpec | null>(t.cover_spec, null);
  const tags = parseJsonCol<string[]>(t.tags, []);
  const name = (uid: string | null) => (uid ? (get<{ name: string }>("select name from users where id = ?", uid)?.name ?? null) : null);

  const mine = all<{ exam_name: string; title: string | null; body: string | null; note_id: string | null }>(
    "select exam_name, title, body, note_id from tickets where id != ? and status != 'dropped' and created_at >= ? and (title is not null or note_id is not null)",
    id,
    daysAgo(30)
  );
  const today = todayStr();
  const checks = runChecks({
    title: t.title ?? "",
    body: t.body ?? "",
    tags,
    coverText: coverText(cover),
    imageCount: (t.cover_path ? 1 : 0) + images.length,
    rules,
    bench: bench ? { title: bench.title, body: bench.body ?? "" } : null,
    mine: mine.map((m) => ({ exam_name: m.exam_name, title: m.title ?? "", body: m.body ?? "", sameBench: !!t.note_id && m.note_id === t.note_id })),
    facts: exam ? examBlock(exam, t.exam_name) : null,
    dates: info ? info.timeline.filter((r) => isCurrent(r.basis)).flatMap((r) => [r.date, r.end ?? ""]).filter(Boolean) : [],
    from: [today, t.due_at?.slice(0, 10) ?? today],
  });

  return {
    ...toRow({ ...t, owner: name(t.owner_id) }),
    topic_id: t.topic_id,
    note_id: t.note_id,
    cover_options: parseJsonCol<CoverSpec[]>(t.cover_options, []),
    cover_spec: cover,
    inner_done: !!t.inner_done,
    titles: parseJsonCol<TicketDetail["titles"]>(t.titles, []),
    body: t.body,
    tags,
    reviewer: name(t.reviewed_by),
    reviewed_at: t.reviewed_at,
    submitted_at: t.submitted_at,
    ai_labelled: !!t.ai_labelled,
    post_url: t.post_url,
    likes: t.likes,
    collects: t.collects,
    comments: t.comments,
    recap_at: t.recap_at,
    stage: stageOf(exam).label,
    exam_linked: !!exam,
    bench,
    images,
    checks,
    logs: all("select l.text, l.created_at, u.name as who from ticket_logs l left join users u on u.id = l.user_id where l.ticket_id = ? order by l.id desc limit 50", id),
    can_edit: canEdit(t, me),
    can_review: me.role === "admin",
    design_url: readSettings().designUrl,
  };
}

/* ================= 图片 ================= */

/** 按文件头认图片格式，不信文件名 */
function sniff(b: Buffer): "png" | "jpg" | "webp" | null {
  if (b.length > 8 && b.readUInt32BE(0) === 0x89504e47) return "png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.length > 12 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "webp";
  return null;
}

/** 存到 data/covers/<dir>/，返回相对路径 */
export async function saveImage(dir: `选题单/${string}` | `资料/${string}` | "素材", file: File) {
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new HttpError(400, `图片超过 ${MAX_FILE_MB}MB，导出时选小一点`);
  const buf = Buffer.from(await file.arrayBuffer());
  const ext = sniff(buf);
  if (!ext) throw new HttpError(400, "只支持 PNG、JPG、WEBP 图片");
  const rel = `${dir}/${newId()}.${ext}`;
  db(); // 确保 data 目录已建好
  await fs.mkdir(path.join(/*turbopackIgnore: true*/ COVER_DIR, dir), { recursive: true });
  await fs.writeFile(path.join(/*turbopackIgnore: true*/ COVER_DIR, rel), buf);
  return rel;
}

/** 素材页复制一份给选题单：以后素材删了、换了，做好的单子不受影响 */
export async function copyImage(rel: string, ticketId: string) {
  const to = `选题单/${ticketId}/${newId()}${path.extname(rel)}`;
  await fs.mkdir(path.join(/*turbopackIgnore: true*/ COVER_DIR, "选题单", ticketId), { recursive: true });
  await fs.copyFile(path.join(/*turbopackIgnore: true*/ COVER_DIR, rel), path.join(/*turbopackIgnore: true*/ COVER_DIR, to));
  return to;
}

export async function removeImage(rel: string | null) {
  if (!rel?.startsWith("选题单/") && !rel?.startsWith("素材/") && !rel?.startsWith("资料/")) return;
  const file = path.resolve(/*turbopackIgnore: true*/ COVER_DIR, rel);
  if (file.startsWith(path.resolve(COVER_DIR) + path.sep)) await fs.rm(file, { force: true });
}
