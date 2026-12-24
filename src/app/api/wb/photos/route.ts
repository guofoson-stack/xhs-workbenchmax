import { cityOf } from "@/lib/examName";
import { NextResponse } from "next/server";
import { get, newId, run } from "@/lib/db";
import { IMG_W } from "@/lib/draw/meta";
import { HttpError, errorResponse, requireUser } from "@/lib/session";
import { saveImage } from "@/lib/tickets";

/** 标志多小都行，实景照片太小了放大会糊 */
const EXAM_W = 800;

/** 传一张图：file、w、h，再加 city（这个城市的地标照片）或者 exam（只给这个考试用，kind 是 photo 实景照片或 logo 标志） */
export async function POST(req: Request) {
  try {
    const me = await requireUser();
    const f = await req.formData();
    const file = f.get("file");
    const city = cityOf(f.get("city")); // 和考试里的城市同一种写法
    const [w, h] = [Number(f.get("w")), Number(f.get("h"))];
    if (!(file instanceof File) || !file.size) throw new HttpError(400, "没收到照片");
    const id = newId();
    const examId = String(f.get("exam") ?? "");
    if (examId) {
      const exam = get<{ id: string; city: string | null }>("select id, city from exams where id = ?", examId);
      if (!exam) throw new HttpError(400, "这个考试已经不在了");
      const kind = f.get("kind") === "logo" ? "logo" : "photo";
      if (!(w >= (kind === "logo" ? 120 : EXAM_W))) throw new HttpError(400, kind === "logo" ? `这张图宽 ${w || 0} 像素，太小了，换一张清楚点的` : `照片宽 ${w || 0} 像素，太小了，至少要 ${EXAM_W}。是标志的话点“传标志”`);
      run("insert into photos (id, city, path, w, h, exam_id, kind, created_by) values (?,?,?,?,?,?,?,?)", id, exam.city ?? "", await saveImage("素材", file), Math.round(w), Math.round(h) || 1, exam.id, kind, me.id);
      return NextResponse.json({ id });
    }
    if (!city) throw new HttpError(400, "先写是哪个城市");
    if (!(w >= IMG_W)) throw new HttpError(400, `照片宽 ${w || 0} 像素，太小了，至少要 ${IMG_W}`);
    run("insert into photos (id, city, path, w, h, created_by) values (?,?,?,?,?,?)", id, city, await saveImage("素材", file), Math.round(w), Math.round(h) || 1, me.id);
    return NextResponse.json({ id });
  } catch (e) {
    return errorResponse(e);
  }
}
