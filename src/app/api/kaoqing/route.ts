import { NextResponse, connection } from "next/server";
import { kqList, kqPeek, kqStat, kqState, kqSync } from "@/lib/kaoqing";
import { errorResponse, requireUser } from "@/lib/session";

/** 考情雷达的列表。?q= 连正文一起搜 */
export async function GET(req: Request) {
  await connection();
  try {
    await requireUser();
    kqPeek();
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });
    return NextResponse.json({ items: kqList(new URL(req.url).searchParams.get("q") ?? ""), stat: kqStat(today), state: kqState(), today });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 马上取一次新的 */
export async function POST() {
  try {
    await requireUser();
    await kqSync();
    return NextResponse.json({ state: kqState() });
  } catch (e) {
    return errorResponse(e);
  }
}
