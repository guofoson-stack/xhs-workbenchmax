import { NextResponse, connection } from "next/server";
import { askRunner, others, runState } from "@/lib/runner";
import { HttpError, currentUser, errorResponse, requireAdmin } from "@/lib/session";

/** 有没有新版本、在不在更新。开着的网页会自己来问，所以不算“正在用” */
export async function GET() {
  await connection();
  const u = await currentUser(false);
  if (!u) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const s = runState();
  if (!s) return NextResponse.json({ on: false });
  if (u.role !== "admin") return NextResponse.json({ on: true, id: s.id, state: s.state, text: s.text, version: s.version });
  return NextResponse.json({ on: true, ...s, others: others(u.id) });
}

/** 更新、重新启动、检查更新，只有管理员能点 */
export async function POST(req: Request) {
  try {
    await requireAdmin();
    const { do: what } = (await req.json()) as { do?: string };
    if (what !== "update" && what !== "restart" && what !== "check") throw new HttpError(400, "不支持的操作");
    const s = runState();
    if (!s) throw new HttpError(409, "当前运行方式不支持此操作，请在主机上双击“启动工作台.bat”");
    if (s.state !== "run" || s.text) throw new HttpError(409, "工作台正在处理上一项操作，请稍候");
    askRunner(what);
    return NextResponse.json({ ok: true, id: s.id });
  } catch (e) {
    return errorResponse(e);
  }
}
