import { NextResponse } from "next/server";
import { HttpError, errorResponse, requireUser } from "@/lib/session";
import { addPage, addShots, uploading } from "@/lib/sources";
import { saveImage } from "@/lib/tickets";

/** 传一页：page 是整页的图，shot_段号_第几张 是这一页上截下来的图和公式。Word 没有整页的图，只传里面的图片 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    const s = uploading(id, me);
    const form = await req.formData();
    const no = Math.trunc(Number(form.get("no")));
    const file = form.get("page");
    const word = s.format === "Word" && !(file instanceof File);
    if ((!word && !(file instanceof File)) || !(no >= 1 && no <= s.pages)) throw new HttpError(400, "没收到这一页");
    const shots: { n: number; i: number; path: string }[] = [];
    for (const [k, v] of form) {
      const m = /^shot_(\d+)_(\d+)$/.exec(k);
      if (m && v instanceof File) shots.push({ n: +m[1], i: +m[2], path: await saveImage(`资料/${id}`, v) });
    }
    if (word) addShots(id, shots);
    else addPage(id, { page: no, path: await saveImage(`资料/${id}`, file as File), w: Number(form.get("w")) || 595, h: Number(form.get("h")) || 842 }, shots);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
