import { NextResponse, connection } from "next/server";
import { all, get, newId, run, tx } from "@/lib/db";
import { HttpError, errorResponse, requireUser } from "@/lib/session";
import { activeTickets, examOf, log, matchExam, stageOf } from "@/lib/tickets";
import { SCENES } from "@/lib/types";

/** 进行中的选题单 + 建单要用的下拉选项 */
export async function GET() {
  await connection();
  try {
    await requireUser();
    return NextResponse.json({ items: activeTickets(), ...options() });
  } catch (e) {
    return errorResponse(e);
  }
}

function options() {
  return {
    people: all("select id, name from users where active = 1 order by created_at"),
    accounts: all<{ account: string }>("select account, max(created_at) as at from tickets where account is not null group by account order by at desc limit 30").map((r) => r.account),
  };
}

/** 新建选题单：{ topic_id? , exam_name?, exam_id?, scene?, owner_id?, account?, due_at? } */
export async function POST(req: Request) {
  try {
    const me = await requireUser();
    const b = await req.json();
    const topic = b.topic_id ? get<{ id: string; name: string; exam_id: string | null }>("select id, name, exam_id from topics where id = ?", String(b.topic_id)) : undefined;
    if (b.topic_id && !topic) throw new HttpError(404, "这个热点不在了");
    const name = (topic?.name ?? String(b.exam_name ?? "")).trim().slice(0, 60);
    if (!name) throw new HttpError(400, "请填考试名称");
    const exam = examOf(topic ? topic.exam_id : b.exam_id ? String(b.exam_id) : matchExam(name));
    const owner = b.owner_id ? String(b.owner_id) : me.id;
    if (!get("select id from users where id = ? and active = 1", owner)) throw new HttpError(400, "负责人不在成员列表里");
    if (owner !== me.id && me.role !== "admin") throw new HttpError(403, "只有管理员能把选题单派给别人");
    const scene = SCENES.includes(b.scene) ? b.scene : stageOf(exam).scene;
    const id = newId();
    tx(() => {
      run(
        "insert into tickets (id, topic_id, exam_id, exam_name, scene, owner_id, account, due_at, created_by) values (?,?,?,?,?,?,?,?,?)",
        id,
        topic?.id ?? null,
        exam?.id ?? null,
        name,
        scene,
        owner,
        String(b.account ?? "").trim().slice(0, 40) || null,
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(b.due_at ?? "") ? b.due_at : null,
        me.id
      );
      log(id, me, "建了这张选题单");
    });
    return NextResponse.json({ id });
  } catch (e) {
    return errorResponse(e);
  }
}
