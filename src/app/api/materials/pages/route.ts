import { NextResponse } from "next/server";
import { newId, run } from "@/lib/db";
import { asShared, defaultExpiry, editablePack } from "@/lib/materials";
import { HttpError, errorResponse, requireUser } from "@/lib/session";
import { saveImage } from "@/lib/tickets";

/** 传一页：带 pack_id 是资料包的页，带 shared 是共性内容，至少要有一个 */
export async function POST(req: Request) {
  try {
    const me = await requireUser();
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) throw new HttpError(400, "没收到图片");
    const pack = form.get("pack_id") ? editablePack(String(form.get("pack_id")), me).id : null;
    const shared = asShared(form.get("shared"));
    if (!pack && !shared) throw new HttpError(400, "选一下放到哪个分类");
    const p = await saveImage("素材", file);
    const id = newId();
    run(
      `insert into pages (id, pack_id, shared, path, label, text, expires_at, created_by, position)
       values (?,?,?,?,?,?,?,?,(select coalesce(max(position), -1) + 1 from pages where pack_id is ?))`,
      id,
      pack,
      shared,
      p,
      String(form.get("label") ?? "").trim().slice(0, 20) || null,
      String(form.get("text") ?? "").slice(0, 5000) || null,
      defaultExpiry(shared),
      me.id,
      pack
    );
    return NextResponse.json({ id });
  } catch (e) {
    return errorResponse(e);
  }
}
