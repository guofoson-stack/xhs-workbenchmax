import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { readSettings } from "@/lib/config";
import { COVER_DIR, all, db, get, newId, parseJsonCol, run } from "@/lib/db";
import { parseInfo, progressOf, targetScenes } from "@/lib/examInfo";
import { examBlock } from "@/lib/retrieve";
import { HttpError, type User } from "@/lib/session";
import { MAX_FILE_MB, type BenchNote, type TicketStatus } from "@/lib/ticketTypes";
import type { ElementType, Exam } from "@/lib/types";

/** 数据库里的一篇笔记（tickets 表） */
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
  if (!t) throw new HttpError(404, "这篇笔记不在了");
  return t;
}

export const canEdit = (t: { owner_id: string | null }, me: User) => me.role === "admin" || t.owner_id === me.id;

/** 改内容之前都走这里：必须是负责人或管理员，而且还在制作中 */
export function editable(id: string, me: User) {
  const t = ticketOf(id);
  if (!canEdit(t, me)) throw new HttpError(403, "只有做这篇的人和管理员能改");
  if (t.status !== "making") throw new HttpError(409, t.status === "dropped" ? "这篇已经不做了" : "已经提交了，要改先撤回来");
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

export function benchOf(t: { id: string; note_id: string | null }) {
  if (!t.note_id) return null;
  const n = get<NoteDb>("select * from notes where id = ?", t.note_id);
  return n ? toBench([n], t.id)[0] : null;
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

/* ================= 图片 ================= */

/** 按文件头认图片格式，不信文件名 */
function sniff(b: Buffer): "png" | "jpg" | "webp" | null {
  if (b.length > 8 && b.readUInt32BE(0) === 0x89504e47) return "png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.length > 12 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "webp";
  return null;
}

/** 存到 data/covers/<dir>/（“选题单”是笔记图片的老文件夹名，换名字会找不到以前的图），返回相对路径 */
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

export async function removeImage(rel: string | null) {
  if (!rel?.startsWith("选题单/") && !rel?.startsWith("素材/") && !rel?.startsWith("资料/")) return;
  const file = path.resolve(/*turbopackIgnore: true*/ COVER_DIR, rel);
  if (file.startsWith(path.resolve(COVER_DIR) + path.sep)) await fs.rm(file, { force: true });
}
