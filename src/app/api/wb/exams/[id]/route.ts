import { NextResponse } from "next/server";
import { get, run } from "@/lib/db";
import { emptyInfo, isCurrent, parseInfo, type ExamInfo } from "@/lib/examInfo";
import { cityOf, examKind } from "@/lib/examName";
import { namesOf } from "@/lib/factory";
import { researchExam } from "@/lib/research";
import { HttpError, errorResponse, requireUser } from "@/lib/session";
import { toTrash } from "@/lib/trash";

export const maxDuration = 300;
type Ctx = { params: Promise<{ id: string }> };
const examDb = (id: string) => {
  const e = get<{ id: string; name: string; info: string | null; created_by: string | null }>("select id, name, info, created_by from exams where id = ?", id);
  if (!e) throw new HttpError(404, "这个考试不在了，刷新一下");
  return e;
};
/** 把人填的笔试日期写进时间线，人填的优先 */
const withDate = (info: ExamInfo, date: string): ExamInfo => ({ ...info, timeline: [...info.timeline.filter((r) => !(isCurrent(r.basis) && /笔试/.test(r.event) && !/确认|成绩|准考证|大纲/.test(r.event))), ...(date ? [{ date, event: "笔试", basis: "本届" }] : [])] });

/** 改考试名、城市、笔试日期、图上写的名字 */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    await requireUser();
    const e = examDb((await ctx.params).id);
    const b = await req.json();
    const was = namesOf({ exam_id: e.id, exam_name: e.name }).ex;
    if (b.name !== undefined) {
      const name = String(b.name).trim().slice(0, 40);
      if (!name) throw new HttpError(400, "考试名要填");
      if (name !== e.name) {
        if (get("select id from exams where (name = ? or short_name = ?) and id <> ?", name, name, e.id)) throw new HttpError(400, "这个考试已经有了，换个名字");
        run("update exams set name = ?, category = ? where id = ?", name, examKind(name), e.id);
        run("update tickets set exam_name = ? where exam_id = ?", name, e.id);
        run("update papers set exam = ? where exam_id = ?", name, e.id);
      }
    }
    if (b.city !== undefined) run("update exams set city = ? where id = ?", cityOf(b.city), e.id);
    if (b.cat_id !== undefined) {
      const cat = b.cat_id ? get<{ id: string }>("select id from cats where id = ?", String(b.cat_id)) : null;
      if (b.cat_id && !cat) throw new HttpError(400, "该类目已不存在，请刷新后重试");
      run("update exams set cat_id = ? where id = ?", cat?.id ?? null, e.id);
    }
    if (b.short !== undefined) run("update exams set short_name = ? where id = ?", String(b.short).trim().slice(0, 24) || null, e.id);
    // 还在做的笔记，标题正文里写的考试名一起换。图上的打开时自动换
    const now = namesOf({ exam_id: e.id, exam_name: e.name }).ex;
    if (was && now !== was) for (const c of ["title", "body", "titles", "tags"]) run(`update tickets set ${c} = replace(${c}, ?, ?) where exam_id = ? and status = 'making' and ${c} is not null`, was, now, e.id);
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

/** 放进回收站，30 天内能找回 */
export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    return NextResponse.json({ ok: true, trash: toTrash("exam", (await ctx.params).id, me) });
  } catch (e) {
    return errorResponse(e);
  }
}
