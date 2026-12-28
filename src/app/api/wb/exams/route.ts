import { examKind, cityOf } from "@/lib/examName";
import { NextResponse, connection } from "next/server";
import { guessCat } from "@/lib/cats";
import { get, newId, run } from "@/lib/db";
import { emptyInfo, todayStr } from "@/lib/examInfo";
import { catRows, examRows, photoRows } from "@/lib/factory";
import { HttpError, errorResponse, requireUser } from "@/lib/session";

/** 热点：最近要考的考试 */
export async function GET() {
  await connection();
  try {
    const me = await requireUser();
    return NextResponse.json({ exams: examRows(me), cats: catRows(), photos: photoRows(), today: todayStr() });
  } catch (e) {
    return errorResponse(e);
  }
}


/** 录一个考试：考试名、城市、笔试日期 */
export async function POST(req: Request) {
  try {
    const me = await requireUser();
    const b = await req.json();
    const name = String(b.name ?? "").trim().slice(0, 40);
    const city = cityOf(b.city); // 空着就是全国性的考试
    const short = String(b.short ?? "").trim().slice(0, 24);
    const date = String(b.date ?? "");
    if (!name) throw new HttpError(400, "考试名要填");
    if (date && !/^20\d\d-\d\d-\d\d$/.test(date)) throw new HttpError(400, "笔试日期不对");
    if (get("select id from exams where name = ? or short_name = ?", name, name)) throw new HttpError(400, "这个考试已经有了");
    const cats = catRows();
    // 类目：给了就用给的，没给按考试名认
    const cat = cats.find((c) => c.id === b.cat_id)?.id ?? (guessCat(name, cats) || null);
    const id = newId();
    const info = { ...emptyInfo(), timeline: date ? [{ date, event: "笔试", basis: "本届" }] : [] };
    run("insert into exams (id, name, short_name, category, city, cat_id, info, created_by) values (?,?,?,?,?,?,?,?)", id, name, short || null, examKind(name), city, cat, JSON.stringify(info), me.id);
    return NextResponse.json({ id });
  } catch (e) {
    return errorResponse(e);
  }
}
