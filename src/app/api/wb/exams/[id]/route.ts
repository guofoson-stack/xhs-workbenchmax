import { NextResponse } from "next/server";
import { get, run } from "@/lib/db";
import { emptyInfo, isCurrent, parseInfo, type ExamInfo } from "@/lib/examInfo";
import { researchExam } from "@/lib/research";
import { HttpError, errorResponse, requireUser } from "@/lib/session";

export const maxDuration = 300;
type Ctx = { params: Promise<{ id: string }> };
const examDb = (id: string) => {
  const e = get<{ id: string; name: string; info: string | null; created_by: string | null }>("select id, name, info, created_by from exams where id = ?", id);
  if (!e) throw new HttpError(404, "这个考试不在了，刷新一下");
  return e;
};
/** 把人填的笔试日期写进时间线，人填的优先 */
const withDate = (info: ExamInfo, date: string): ExamInfo => ({ ...info, timeline: [...info.timeline.filter((r) => !(isCurrent(r.basis) && /笔试/.test(r.event) && !/确认|成绩|准考证|大纲/.test(r.event))), ...(date ? [{ date, event: "笔试", basis: "本届" }] : [])] });

/** 改城市、改笔试日期、改图上写的名字 */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    await requireUser();
    const e = examDb((await ctx.params).id);
    const b = await req.json();
    if (b.city !== undefined) run("update exams set city = ? where id = ?", String(b.city).trim().replace(/市$/, "").slice(0, 12) || null, e.id);
    if (b.short !== undefined) run("update exams set short_name = ? where id = ?", String(b.short).trim().slice(0, 24) || null, e.id);
    if (b.date !== undefined) {
      if (b.date && !/^20\d\d-\d\d-\d\d$/.test(b.date)) throw new HttpError(400, "笔试日期不对");
      run("update exams set info = ? where id = ?", JSON.stringify(withDate(parseInfo(e.info) ?? emptyInfo(), b.date)), e.id);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 联网查考情：查完直接存。人已经填过的笔试日期不动 */
export async function POST(_req: Request, ctx: Ctx) {
  try {
    await requireUser();
    const e = examDb((await ctx.params).id);
    const old = parseInfo(e.info)?.timeline.find((r) => isCurrent(r.basis) && r.date && /^笔试$/.test(r.event));
    const r = await researchExam(e.name).catch((x: Error) => {
      throw new HttpError(400, x.message);
    });
    const info = old ? withDate(r.info, old.date) : r.info;
    examDb(e.id);
    run("update exams set info = ?, sources = ?, researched_at = datetime('now','localtime'), updated_at = datetime('now','localtime') where id = ?", JSON.stringify(info), JSON.stringify(info.sources ?? []), e.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    const e = examDb((await ctx.params).id);
    if (me.role !== "admin" && e.created_by !== me.id) throw new HttpError(403, "只有录的人和管理员能删");
    run("delete from exams where id = ?", e.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
