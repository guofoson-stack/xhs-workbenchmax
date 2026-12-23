import { NextResponse, connection } from "next/server";
import { errorResponse, requireUser } from "@/lib/session";
import { createSource, listSources } from "@/lib/sources";

export async function GET() {
  await connection();
  try {
    return NextResponse.json({ sources: await listSources(await requireUser()) });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 存拆好的内容。每一页的图接着传到 /pages，传完再把状态改成 ready */
export async function POST(req: Request) {
  try {
    const me = await requireUser();
    return NextResponse.json(await createSource(await req.json(), me));
  } catch (e) {
    return errorResponse(e);
  }
}
