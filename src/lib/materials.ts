import "server-only";
import { all, get, run } from "@/lib/db";
import { todayStr } from "@/lib/examInfo";
import { HttpError, type User } from "@/lib/session";
import { removeImage } from "@/lib/tickets";
import { NEWS_DAYS, SHARED, type MaterialPage, type Pack, type Shared } from "@/lib/ticketTypes";

/** 素材库：资料包拆出来的页，和多个考试反复用的共性内容 */

interface PageDb {
  id: string;
  pack_id: string | null;
  shared: Shared | null;
  path: string;
  label: string | null;
  expires_at: string | null;
  created_by: string | null;
}

const mayEdit = (x: { created_by: string | null }, me: User) => me.role === "admin" || x.created_by === me.id;

const toPage = ({ created_by, ...p }: PageDb, me: User): MaterialPage => ({ ...p, stale: !!p.expires_at && p.expires_at <= todayStr(), can_edit: mayEdit({ created_by }, me) });

const COLS = "id, pack_id, shared, path, label, expires_at, created_by";

export const asShared = (v: unknown): Shared | null => (typeof v === "string" && v in SHARED ? (v as Shared) : null);

export const defaultExpiry = (s: Shared | null) => (s === "时政" ? new Date(Date.now() + NEWS_DAYS * 86400000).toLocaleDateString("sv-SE") : null);

export const sharedPages = (me: User) => all<PageDb>(`select ${COLS} from pages where shared is not null order by created_at desc, position`).map((p) => toPage(p, me));

export const packPages = (id: string, me: User) => all<PageDb>(`select ${COLS} from pages where pack_id = ? order by position`, id).map((p) => toPage(p, me));

const PACK_SQL = `select p.id, p.name, p.fits, p.created_at, p.created_by, u.name as who,
  (select count(*) from pages g where g.pack_id = p.id) as pages,
  (select count(*) from pages g where g.pack_id = p.id and g.expires_at <= ?) as stale
  from packs p left join users u on u.id = p.created_by`;
type PackDb = Omit<Pack, "can_edit"> & { created_by: string | null };
const toPack = ({ created_by, ...p }: PackDb, me: User): Pack => ({ ...p, can_edit: mayEdit({ created_by }, me) });

/** 考试名去掉哪儿都有的词，剩下的两字片段用来认资料包是不是这个考试的 */
const keys = (s: string) => {
  const t = s.replace(/事业单位|公开|招聘|招录|考试|笔试|通用|综合|资料|\d+|年度?|[省市区县]|[^\p{Script=Han}A-Za-z]/gu, " ");
  return new Set(t.split(/\s+/).flatMap((w) => Array.from({ length: Math.max(0, w.length - 1) }, (_, i) => w.slice(i, i + 2))));
};

/** 全部资料包。给了考试名时，对得上的排前面 */
export function packs(me: User, exam = ""): (Pack & { match: boolean })[] {
  const want = keys(exam);
  return all<PackDb>(`${PACK_SQL} order by p.created_at desc`, todayStr())
    .map((p) => ({ ...toPack(p, me), match: [...keys(`${p.name} ${p.fits ?? ""}`)].some((k) => want.has(k)) }))
    .sort((a, b) => Number(b.match) - Number(a.match));
}

export function packOf(id: string, me: User) {
  const p = get<PackDb>(`${PACK_SQL} where p.id = ?`, todayStr(), id);
  if (!p) throw new HttpError(404, "这份资料包不在了");
  return toPack(p, me);
}

export function editablePack(id: string, me: User) {
  const p = packOf(id, me);
  if (!p.can_edit) throw new HttpError(403, "只有导入的人和管理员能改这份资料包");
  return p;
}

export function editablePage(id: string, me: User) {
  const p = get<PageDb>(`select ${COLS} from pages where id = ?`, id);
  if (!p) throw new HttpError(404, "这一页不在了");
  if (!mayEdit(p, me)) throw new HttpError(403, "只有导入的人和管理员能改这一页");
  return p;
}

export async function deletePages(list: { id: string; path: string }[]) {
  for (const p of list) {
    run("delete from pages where id = ?", p.id);
    await removeImage(p.path);
  }
}
