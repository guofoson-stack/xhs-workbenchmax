import { NextResponse, connection } from "next/server";
import { piecesOf } from "@/lib/factory";
import { errorResponse, requireUser } from "@/lib/session";

/** 一份资料拆好的内容，做图时用 */
export async function GET(req: Request) {
  await connection();
  try {
    await requireUser();
    return NextResponse.json({ pieces: piecesOf(new URL(req.url).searchParams.get("src") ?? "") });
  } catch (e) {
    return errorResponse(e);
  }
}
