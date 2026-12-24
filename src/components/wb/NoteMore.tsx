"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { Del } from "./del";
import { More, toast } from "./ui";

/** 一篇笔记的“更多”：再来一篇、换考试、删除 */
export function NoteMore({ id, exam, title, making, can }: { id: string; exam: string; title?: string | null; making: boolean; can: boolean }) {
  const router = useRouter();
  const [del, setDel] = useState(false);
  return (
    <>
      <More
        label={`${exam}的更多操作`}
        items={[
          ["再来一篇", () => void api<{ id: string }>("/api/wb/notes", { json: { again: id } }).then((j) => router.push(`/note/${j.id}?s=2`), (e: Error) => toast(e.message))],
          can && making && ["换一个考试", () => router.push(`/note/${id}?s=1`)],
          can && ["删除这篇", () => setDel(true)],
        ]}
      />
      {del && <Del kind="note" items={[{ id, name: title || exam }]} onClose={() => setDel(false)} />}
    </>
  );
}
