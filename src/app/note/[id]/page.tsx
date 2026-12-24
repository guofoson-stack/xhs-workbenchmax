import { Suspense } from "react";
import Note from "@/components/wb/note/Note";
import { Wait } from "@/components/wb/ui";

/** 做一篇笔记。/note/new 是新建，选好考试才有编号 */
async function Open({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Note key={id} id={id === "new" ? null : id} />;
}
export default function NotePage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Wait />}>
      <Open {...props} />
    </Suspense>
  );
}
