import { NextResponse, connection } from "next/server";
import { kitOf } from "@/lib/factory";
import { errorResponse, requireUser } from "@/lib/session";

/** 全部零件：内容分段、照片、考试、对标。样式和排版那一页也用它出样图 */
export async function GET() {
  await connection();
  try {
    return NextResponse.json({ kit: kitOf(await requireUser()) });
  } catch (e) {
    return errorResponse(e);
  }
}
