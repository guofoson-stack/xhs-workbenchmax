"use client";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

/** 做图：首图、次图的排版和画笔迹的工具是 public/yati 里的独立页面，嵌在这里，样式互不影响 */
function Tool() {
  const at = useSearchParams();
  const q = new URLSearchParams(["ticket", "view"].flatMap((k) => (at.get(k) ? [[k, at.get(k)!]] : []))).toString();
  return (
    <iframe
      key={q}
      title="做图"
      src={`/yati/index.html${q ? `?${q}` : ""}`}
      className="-mx-4 -my-5 block h-[calc(100dvh-53px)] w-[calc(100%+2rem)] border-0 md:-mx-7 md:-mb-8 md:-mt-6 md:h-screen md:w-[calc(100%+3.5rem)]"
    />
  );
}

export default function YatiPage() {
  return (
    <Suspense>
      <Tool />
    </Suspense>
  );
}
