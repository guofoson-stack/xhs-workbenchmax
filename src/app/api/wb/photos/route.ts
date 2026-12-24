import { NextResponse } from "next/server";
import { newId, run } from "@/lib/db";
import { IMG_W } from "@/lib/draw/meta";
import { HttpError, errorResponse, requireUser } from "@/lib/session";
import { saveImage } from "@/lib/tickets";

/** 传一张地标照片：file、city、w、h */
export async function POST(req: Request) {
  try {
    const me = await requireUser();
    const f = await req.formData();
    const file = f.get("file");
    const city = String(f.get("city") ?? "").trim().replace(/市$/, "").slice(0, 12); // 和考试里的城市同一种写法
    const [w, h] = [Number(f.get("w")), Number(f.get("h"))];
    if (!(file instanceof File) || !file.size) throw new HttpError(400, "没收到照片");
    if (!city) throw new HttpError(400, "先写是哪个城市");
    if (!(w >= IMG_W)) throw new HttpError(400, `照片宽 ${w || 0} 像素，太小了，至少要 ${IMG_W}`);
    const id = newId();
    run("insert into photos (id, city, path, w, h, created_by) values (?,?,?,?,?,?)", id, city, await saveImage("素材", file), Math.round(w), Math.round(h) || 1, me.id);
    return NextResponse.json({ id });
  } catch (e) {
    return errorResponse(e);
  }
}
