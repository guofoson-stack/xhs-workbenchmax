import { NextResponse } from "next/server";
import { run } from "@/lib/db";
import { todayStr } from "@/lib/examInfo";
import { asShared, defaultExpiry, deletePages, editablePage } from "@/lib/materials";
import { errorResponse, requireUser } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };

/** 改名、放进共性内容（shared 传空是拿出来）、标成要更新（stale） */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    const p = editablePage(id, me);
    const b = await req.json();
    if ("label" in b) run("update pages set label = ? where id = ?", String(b.label ?? "").trim().slice(0, 20) || null, id);
    if ("shared" in b) {
      const shared = asShared(b.shared);
      // 单独传的共性内容不属于任何资料包，拿出来就找不到了，所以只能换分类
      if (shared || p.pack_id) run("update pages set shared = ?, expires_at = coalesce(expires_at, ?) where id = ?", shared, defaultExpiry(shared), id);
    }
    if ("stale" in b) run("update pages set expires_at = ? where id = ?", b.stale ? todayStr() : defaultExpiry(p.shared), id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    await deletePages([editablePage((await ctx.params).id, me)]);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
