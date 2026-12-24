import { NextResponse } from "next/server";
import { run } from "@/lib/db";
import { cityOf } from "@/lib/examName";
import { HttpError, errorResponse, requireUser } from "@/lib/session";
import { toTrash } from "@/lib/trash";

type Ctx = { params: Promise<{ id: string }> };

/** 换个城市，改成标志或实景照片，或者挪一下裁哪一段：y 从 0（最上面）到 1（最下面） */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    await requireUser();
    const { id } = await ctx.params;
    const b = await req.json();
    if (b.city !== undefined) {
      const city = cityOf(b.city);
      if (!city) throw new HttpError(400, "写是哪个城市");
      run("update photos set city = ? where id = ?", city, id);
      return NextResponse.json({ ok: true });
    }
    if (b.kind !== undefined) {
      run("update photos set kind = ? where id = ? and exam_id is not null", b.kind === "logo" ? "logo" : "photo", id);
      return NextResponse.json({ ok: true });
    }
    const y = Number(b.y);
    if (!(y >= 0 && y <= 1)) throw new HttpError(400, "位置不对");
    run("update photos set y = ? where id = ?", Math.round(y * 100) / 100, id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 放进回收站，30 天内能找回 */
export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    return NextResponse.json({ ok: true, trash: toTrash("photo", (await ctx.params).id, me) });
  } catch (e) {
    return errorResponse(e);
  }
}
