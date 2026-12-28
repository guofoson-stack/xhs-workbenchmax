import { NextResponse, connection } from "next/server";
import { catName } from "@/lib/cats";
import { get, newId, run } from "@/lib/db";
import { catRows } from "@/lib/factory";
import { HttpError, errorResponse, requireUser } from "@/lib/session";


/** 类目 */
export async function GET() {
  await connection();
  try {
    await requireUser();
    return NextResponse.json({ cats: catRows() });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 新增类目 */
export async function POST(req: Request) {
  try {
    await requireUser();
    const name = catName((await req.json()).name);
    if (!name) throw new HttpError(400, "请填写类目名称");
    if (get("select id from cats where name = ?", name)) throw new HttpError(400, "该类目已存在");
    const id = newId();
    run("insert into cats (id, name, pos) values (?,?,(select coalesce(max(pos), 0) + 1 from cats))", id, name);
    return NextResponse.json({ id });
  } catch (e) {
    return errorResponse(e);
  }
}
