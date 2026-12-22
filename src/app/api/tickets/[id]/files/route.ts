import { NextResponse } from "next/server";
import { all, get, newId, run, tx } from "@/lib/db";
import { HttpError, errorResponse, requireUser } from "@/lib/session";
import { detailOf, editable, log, patchTicket, removeImage, saveImage } from "@/lib/tickets";
import { MAX_FILE_MB, MAX_INNER } from "@/lib/ticketTypes";

type Ctx = { params: Promise<{ id: string }> };

/** 上传一张图：kind=cover 换封面；kind=inner 加到次图最后（带 image_id 时原位替换） */
export async function POST(req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    const t = editable(id, me);
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) throw new HttpError(400, "没收到图片");
    if (file.size > MAX_FILE_MB * 1024 * 1024) throw new HttpError(400, `图片超过 ${MAX_FILE_MB}MB，导出时选小一点`);

    if (form.get("kind") === "cover") {
      const p = await saveImage(id, file);
      patchTicket(id, { cover_path: p });
      log(id, me, t.cover_path ? "换了封面" : "传了封面");
      await removeImage(t.cover_path);
    } else {
      const old = form.get("image_id") ? get<{ id: string; path: string }>("select id, path from ticket_images where id = ? and ticket_id = ?", String(form.get("image_id")), id) : undefined;
      if (form.get("image_id") && !old) throw new HttpError(404, "要替换的图不在了");
      const count = () => get<{ n: number }>("select count(*) as n from ticket_images where ticket_id = ?", id)!.n;
      if (!old && count() >= MAX_INNER) throw new HttpError(400, `次图最多 ${MAX_INNER} 张（小红书一篇最多 18 张图）`);
      const p = await saveImage(id, file);
      if (old) {
        run("update ticket_images set path = ? where id = ?", p, old.id);
        await removeImage(old.path);
      } else {
        run("insert into ticket_images (id, ticket_id, path, position) values (?,?,?,(select coalesce(max(position), -1) + 1 from ticket_images where ticket_id = ?))", newId(), id, p, id);
      }
    }
    return NextResponse.json({ item: detailOf(id, me) });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 调顺序 { order: [图id…] }，或标这张图放的是什么 { image_id, role } */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    editable(id, me);
    const b = await req.json();
    if (Array.isArray(b.order)) {
      const have = all<{ id: string }>("select id from ticket_images where ticket_id = ?", id).map((r) => r.id);
      const order = b.order.map(String);
      if (order.length !== have.length || new Set(order).size !== have.length || !have.every((x) => order.includes(x))) throw new HttpError(409, "图片有变化，刷新后再排");
      tx(() => order.forEach((x: string, i: number) => run("update ticket_images set position = ? where id = ?", i, x)));
    }
    if (b.image_id) {
      const role = String(b.role ?? "").trim().slice(0, 20);
      run("update ticket_images set role = ? where id = ? and ticket_id = ?", role || null, String(b.image_id), id);
    }
    return NextResponse.json({ item: detailOf(id, me) });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    const me = await requireUser();
    const { id } = await ctx.params;
    editable(id, me);
    const image = new URL(req.url).searchParams.get("image") ?? "";
    const old = get<{ path: string }>("select path from ticket_images where id = ? and ticket_id = ?", image, id);
    if (old) {
      run("delete from ticket_images where id = ?", image);
      await removeImage(old.path);
    }
    return NextResponse.json({ item: detailOf(id, me) });
  } catch (e) {
    return errorResponse(e);
  }
}
