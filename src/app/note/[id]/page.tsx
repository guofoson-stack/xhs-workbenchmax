import { Suspense } from "react";
import Note from "@/components/wb/note/Note";
import { Wait } from "@/components/wb/ui";

/** 组装台 */
async function Open({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Note key={id} id={id} />;
}
export default function NotePage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Wait />}>
      <Open {...props} />
    </Suspense>
  );
}
