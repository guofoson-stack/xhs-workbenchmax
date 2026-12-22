import { NextResponse, connection } from "next/server";
import { readSettings } from "@/lib/config";
import { errorResponse, requireUser } from "@/lib/session";
import { recommend, ticketOf } from "@/lib/tickets";

/** 给这张选题单推荐对标 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  try {
    await requireUser();
    const t = ticketOf((await ctx.params).id);
    const s = readSettings();
    return NextResponse.json({ items: recommend(t), rule: { days: s.benchDays, heat: s.benchHeat } });
  } catch (e) {
    return errorResponse(e);
  }
}
