import { NextResponse } from "next/server";
import { newId, run, tx } from "@/lib/db";
import type { ElementDraft } from "@/lib/types";
import { canonicalUrl } from "@/lib/xhs";
import { dupMessage } from "@/lib/dup";
import { errorResponse, requireUser } from "@/lib/session";

const TYPES = new Set(["title", "cover", "structure", "hook", "cta", "tags"]);
const s = (v: unknown) => (v === undefined || v === null || v === "" ? null : String(v));

/** 入库：人工确认后的笔记 + 积木一起保存 */
export async function POST(req: Request) {
  try {
    const { note, elements } = (await req.json()) as { note: Record<string, unknown>; elements: ElementDraft[] };
    if (!note?.title) return NextResponse.json({ error: "缺少标题" }, { status: 400 });
    const me = await requireUser();
    const url = canonicalUrl(s(note.url)); // 同一篇笔记不同分享链接也能去重
    const dup = dupMessage(url);
    if (dup) return NextResponse.json({ error: dup }, { status: 400 });

    const id = newId();
    const rows = (elements ?? []).filter((e) => e.template?.trim() && TYPES.has(e.type));
    tx(() => {
      run(
        `insert into notes (id,url,title,body,cover_text,cover_path,likes,collects,comments,exam_name,exam_category,account_type,summary,published_at,scene,image_count,created_by,review)
         values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        id,
        url,
        String(note.title),
        s(note.body),
        s(note.cover_text),
        s(note.cover_path),
        Number(note.likes) || 0,
        Number(note.collects) || 0,
        Number(note.comments) || 0,
        s(note.exam_name),
        s(note.exam_category),
        s(note.account_type),
        s(note.summary),
        s(note.published_at),
        s(note.scene),
        Number(note.image_count) || null,
        me.id,
        me.role === "admin" ? "ok" : "pending" // 同事采的先等管理员看一眼
      );
      for (const e of rows) {
        run(
          "insert into elements (id,note_id,type,template,pattern,detail,rating) values (?,?,?,?,?,?,?)",
          newId(),
          id,
          e.type,
          e.template.trim(),
          s(e.pattern),
          JSON.stringify(e.detail ?? {}),
          Math.min(5, Math.max(1, Number(e.rating) || 3))
        );
      }
    });
    return NextResponse.json({ id, count: rows.length, pending: me.role !== "admin" });
  } catch (e) {
    return errorResponse(e);
  }
}
