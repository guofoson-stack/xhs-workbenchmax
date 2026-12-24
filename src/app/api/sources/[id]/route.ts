import { NextResponse, connection } from "next/server";
import { errorResponse, requireUser } from "@/lib/session";
import { keepFile, patchSource, sourceOf } from "@/lib/sources";
import { toTrash } from "@/lib/trash";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  await connection();
  try {
    const me = await requireUser();
    return NextResponse.json(sourceOf((await ctx.params).id, me));
  } catch (e) {
    return errorResponse(e);
  }
}

/** 改名字，或者改状态：ready 传完了 / ok 核对完了 / check 要重新核对 */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    patchSource(id, await req.json(), me);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 留一份原文件 */
export async function PUT(req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    const file = (await req.formData()).get("file");
    if (file instanceof File) await keepFile((await ctx.params).id, file, me);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 放进回收站，30 天内能找回 */
export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    return NextResponse.json({ ok: true, trash: toTrash("src", (await ctx.params).id, me) });
  } catch (e) {
    return errorResponse(e);
  }
}
