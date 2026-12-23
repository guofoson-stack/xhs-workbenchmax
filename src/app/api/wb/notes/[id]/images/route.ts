import { NextResponse } from "next/server";
import { all, get, newId, run } from "@/lib/db";
import { MAX_IMGS } from "@/lib/draw/meta";
import { HttpError, errorResponse, requireUser } from "@/lib/session";
import { canEdit, editable, patchTicket, removeImage, saveImage, ticketOf } from "@/lib/tickets";

/**
 * 传图：
 * kind=own 自己做好的首图，返回路径；
 * kind=thumb 今日里显示的小图，cover 和 inner 两张；
 * kind=final 提交时的成品，i=0 是首图，后面一张一张按顺序来
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    const f = await req.formData();
    const kind = f.get("kind");
    const dir = `选题单/${id}` as const;
    const need = (k: string) => {
      const x = f.get(k);
      if (!(x instanceof File) || !x.size) throw new HttpError(400, "没收到图片，再试一次");
      return x;
    };
    if (kind === "thumb") {
      const t = ticketOf(id) as ReturnType<typeof ticketOf> & { thumb: string | null };
      if (!canEdit(t, me)) throw new HttpError(403, "这篇不是你在做的");
      const [a, b] = [await saveImage(dir, need("cover")), f.get("inner") ? await saveImage(dir, need("inner")) : ""];
      patchTicket(id, { thumb: `${a}|${b}` });
      for (const p of (t.thumb ?? "").split("|")) if (p) await removeImage(p);
      return NextResponse.json({ ok: true });
    }
    const t = editable(id, me);
    if (kind === "own") return NextResponse.json({ path: await saveImage(dir, need("file")) });
    if (kind !== "final") throw new HttpError(400, "不认识的图片");
    const i = Math.trunc(Number(f.get("i")));
    if (!(i >= 0 && i <= MAX_IMGS)) throw new HttpError(400, "图太多了");
    if (!i) {
      const p = await saveImage(dir, need("file"));
      // 上次提交存的图先清掉，这次重新存一遍
      const old = all<{ path: string }>("select path from ticket_images where ticket_id = ?", id);
      run("delete from ticket_images where ticket_id = ?", id);
      patchTicket(id, { cover_path: p });
      for (const x of [...old.map((o) => o.path), t.cover_path]) await removeImage(x);
      return NextResponse.json({ ok: true });
    }
    if (get("select id from ticket_images where ticket_id = ? and position = ?", id, i - 1)) throw new HttpError(409, "这篇正在另一个页面里提交，刷新看一下");
    run("insert into ticket_images (id, ticket_id, path, position) values (?,?,?,?)", newId(), id, await saveImage(dir, need("file")), i - 1);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
