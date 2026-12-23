import { NextResponse, connection } from "next/server";
import { get, newId, run } from "@/lib/db";
import { emptyInfo, todayStr } from "@/lib/examInfo";
import { examRows, photoRows } from "@/lib/factory";
import { HttpError, errorResponse, requireUser } from "@/lib/session";

/** 热点：最近要考的考试 */
export async function GET() {
  await connection();
  try {
    const me = await requireUser();
    return NextResponse.json({ exams: examRows(me), photos: photoRows(), today: todayStr() });
  } catch (e) {
    return errorResponse(e);
  }
}

const kindOf = (n: string) => (["事业单位", "银行", "公务员", "教师", "军队文职"].find((c) => n.includes(c)) ?? (/国企|集团|公司|烟草|电网/.test(n) ? "国企" : /卫|医/.test(n) ? "医疗卫生" : /国考|省考|选调/.test(n) ? "公务员" : /事业|联考/.test(n) ? "事业单位" : "其他"));

/** 录一个考试：考试名、城市、笔试日期 */
export async function POST(req: Request) {
  try {
    const me = await requireUser();
    const b = await req.json();
    const name = String(b.name ?? "").trim().slice(0, 40);
    const city = String(b.city ?? "").trim().replace(/市$/, "").slice(0, 12); // 空着就是全国性的考试
    const short = String(b.short ?? "").trim().slice(0, 24);
    const date = String(b.date ?? "");
    if (!name) throw new HttpError(400, "考试名要填");
    if (date && !/^20\d\d-\d\d-\d\d$/.test(date)) throw new HttpError(400, "笔试日期不对");
    if (get("select id from exams where name = ? or short_name = ?", name, name)) throw new HttpError(400, "这个考试已经有了");
    const id = newId();
    const info = { ...emptyInfo(), timeline: date ? [{ date, event: "笔试", basis: "本届" }] : [] };
    run("insert into exams (id, name, short_name, category, city, info, created_by) values (?,?,?,?,?,?,?)", id, name, short || null, kindOf(name), city, JSON.stringify(info), me.id);
    return NextResponse.json({ id });
  } catch (e) {
    return errorResponse(e);
  }
}
