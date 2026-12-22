import { NextResponse, connection } from "next/server";
import { all, newId, run } from "@/lib/db";
import { packs, sharedPages } from "@/lib/materials";
import { HttpError, errorResponse, requireUser } from "@/lib/session";

/** 素材库首页，也是做次图时的挑选面板（带 ?exam= 时，对得上的资料包排前面） */
export async function GET(req: Request) {
  await connection();
  try {
    const me = await requireUser();
    return NextResponse.json({
      shared: sharedPages(me),
      packs: packs(me, new URL(req.url).searchParams.get("exam") ?? ""),
      notes: all("select id, title, scene, account_type, likes, collects, cover_path from notes where review != 'rejected' order by coalesce(likes,0) + coalesce(collects,0) desc limit 6"),
    });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 新建一份资料包，页随后一张一张传 */
export async function POST(req: Request) {
  try {
    const me = await requireUser();
    const b = await req.json();
    const name = String(b.name ?? "").trim().slice(0, 60);
    if (!name) throw new HttpError(400, "给资料包起个名字");
    const id = newId();
    run("insert into packs (id, name, fits, created_by) values (?,?,?,?)", id, name, String(b.fits ?? "").trim().slice(0, 60) || null, me.id);
    return NextResponse.json({ id });
  } catch (e) {
    return errorResponse(e);
  }
}
