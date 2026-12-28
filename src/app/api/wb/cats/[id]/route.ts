import { NextResponse } from "next/server";
import { get, run, tx } from "@/lib/db";
import { HttpError, errorResponse, requireUser } from "@/lib/session";
import { catName } from "@/lib/cats";

type Ctx = { params: Promise<{ id: string }> };
const catDb = (id: string) => {
  const c = get<{ id: string; name: string }>("select id, name from cats where id = ?", id);
  if (!c) throw new HttpError(404, "该类目已不存在，请刷新后重试");
  return c;
};

/** 重命名类目 */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    await requireUser();
    const c = catDb((await ctx.params).id);
    const name = catName((await req.json()).name);
    if (!name) throw new HttpError(400, "请填写类目名称");
    if (get("select id from cats where name = ? and id <> ?", name, c.id)) throw new HttpError(400, "该类目已存在");
    run("update cats set name = ? where id = ?", name, c.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 删除类目：只能删空的。下面还有考试、或者有只给它用的资料，要先调整 */
export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    if (me.role !== "admin") throw new HttpError(403, "仅管理员可以删除类目");
    const c = catDb((await ctx.params).id);
    const exams = get<{ n: number }>("select count(*) as n from exams where cat_id = ?", c.id)!.n;
    if (exams) throw new HttpError(400, `该类目下还有 ${exams} 个考试，请先将其调整到其他类目`);
    const only = get<{ n: number }>("select count(*) as n from source_cats a where a.cat_id = ? and not exists (select 1 from source_cats b where b.source_id = a.source_id and b.cat_id <> a.cat_id)", c.id)!.n;
    if (only) throw new HttpError(400, `有 ${only} 份资料仅适用于该类目，请先调整其适用范围`);
    tx(() => {
      run("delete from source_cats where cat_id = ?", c.id);
      run("delete from cats where id = ?", c.id);
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
