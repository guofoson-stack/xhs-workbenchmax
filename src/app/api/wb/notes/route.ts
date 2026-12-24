import { NextResponse } from "next/server";
import { createNote } from "@/lib/factory";
import { errorResponse, requireUser } from "@/lib/session";

/** 新建一篇：{ exam_id, due?, note_id?, owner_id? }；再来一篇：{ again, exam_id? } */
export async function POST(req: Request) {
  try {
    const me = await requireUser();
    return NextResponse.json({ id: createNote(await req.json(), me) });
  } catch (e) {
    return errorResponse(e);
  }
}
