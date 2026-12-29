import { NextResponse, connection } from "next/server";
import { kqDoc } from "@/lib/kaoqing";
import { HttpError, errorResponse, requireUser } from "@/lib/session";

/** 一份考情 */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  try {
    await requireUser();
    const d = kqDoc((await params).id);
    if (!d) throw new HttpError(404, "没有这份考情，可能改了名字，回列表找一下");
    return NextResponse.json(d);
  } catch (e) {
    return errorResponse(e);
  }
}
