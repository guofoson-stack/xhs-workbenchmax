import { NextResponse } from "next/server";
import { get } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { reviewCount } from "@/lib/tickets";

/** 当前登录的人，管理员多看有几件事等着 */
export async function GET() {
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const admin = u.role === "admin";
  return NextResponse.json({
    user: { id: u.id, name: u.name, role: u.role },
    pending: admin ? (get<{ n: number }>("select count(*) as n from notes where review = 'pending'")?.n ?? 0) : 0,
    ticketReview: admin ? reviewCount() : 0,
  });
}
