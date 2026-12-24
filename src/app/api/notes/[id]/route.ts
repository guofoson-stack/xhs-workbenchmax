import { NextResponse } from "next/server";
import { get, run } from "@/lib/db";
import { HttpError, errorResponse, requireAdmin, requireUser } from "@/lib/session";
import { toTrash } from "@/lib/trash";
import { SCENES } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

/** 修改场景标签；管理员审核：{ review: "ok" | "rejected" | "pending", note?: 退回原因 } */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const b = await req.json();
    if (typeof b.scene === "string") {
      await requireUser();
      if (b.scene && !SCENES.includes(b.scene)) return NextResponse.json({ error: "场景不在列表里" }, { status: 400 });
      run("update notes set scene = ? where id = ?", b.scene || null, id);
    }
    // 填错了能改：标题、赞藏评
    if (b.title !== undefined || b.likes !== undefined || b.collects !== undefined || b.comments !== undefined) {
      const me = await requireUser();
      const n = get<{ created_by: string | null }>("select created_by from notes where id = ?", id);
      if (!n) throw new HttpError(404, "这篇对标已经不在了");
      if (me.role !== "admin" && n.created_by !== me.id) throw new HttpError(403, "只有加它的人和管理员能改");
      const title = String(b.title ?? "").trim().slice(0, 100);
      if (!title) throw new HttpError(400, "标题不能空着");
      const nums = [b.likes, b.collects, b.comments].map((v) => Math.round(Number(v || 0)));
      if (nums.some((v) => !Number.isFinite(v) || v < 0)) throw new HttpError(400, "数据要填数字");
      run("update notes set title = ?, likes = ?, collects = ?, comments = ? where id = ?", title, ...nums, id);
    }
    if (typeof b.review === "string") {
      const me = await requireAdmin();
      if (!["ok", "rejected", "pending"].includes(b.review)) throw new HttpError(400, "审核状态不对");
      const reason = b.review === "rejected" ? String(b.note ?? "").trim().slice(0, 200) || null : null;
      run(
        "update notes set review = ?, review_note = ?, reviewed_by = ?, reviewed_at = datetime('now','localtime') where id = ?",
        b.review,
        reason,
        b.review === "pending" ? null : me.id,
        id
      );
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 放进回收站，30 天内能找回 */
export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    return NextResponse.json({ ok: true, trash: toTrash("hit", (await ctx.params).id, me) });
  } catch (e) {
    return errorResponse(e);
  }
}
