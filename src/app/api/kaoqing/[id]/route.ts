import { NextResponse, connection } from "next/server";
import { kqDoc } from "@/lib/kaoqing";
import { HttpError, errorResponse, requireUser } from "@/lib/session";

/** 一份考情 */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  try {
    await requireUser();
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });
    const d = kqDoc((await params).id, today);
    if (!d) throw new HttpError(404, "该考情不存在或已更名，请返回列表查找");
    return NextResponse.json({ ...d, today });
  } catch (e) {
    return errorResponse(e);
  }
}
