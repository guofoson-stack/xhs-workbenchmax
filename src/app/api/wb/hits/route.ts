import { NextResponse, connection } from "next/server";
import { readSettings } from "@/lib/config";
import { hitRows } from "@/lib/factory";
import { errorResponse, requireUser } from "@/lib/session";

/** 爆款对标：等管理员看的排最前 */
export async function GET() {
  await connection();
  try {
    const me = await requireUser();
    const s = readSettings();
    const l = hitRows(me, 500).filter((h) => !h.wait || me.role === "admin" || h.can_delete);
    return NextResponse.json({ hits: [...l.filter((h) => h.wait), ...l.filter((h) => !h.wait)], days: s.benchDays, heat: s.benchHeat, admin: me.role === "admin" });
  } catch (e) {
    return errorResponse(e);
  }
}
