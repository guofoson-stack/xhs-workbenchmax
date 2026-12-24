"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  ["/content", "内容"],
  ["/photos", "地标照片"],
  ["/styles", "样式和版式"],
  ["/hits", "爆款对标"],
] as const;

/** 素材库上面的四个页签 */
export default function LibTabs() {
  const path = usePathname();
  if (!TABS.some(([h]) => path === h)) return null;
  return (
    <>
      <div className="hd">
        <h1>素材库</h1>
      </div>
      <nav className="tabs" aria-label="素材库">
        {TABS.map(([h, n]) => (
          <Link key={h} href={h} className="gh" aria-current={path === h ? "page" : undefined}>
            {n}
          </Link>
        ))}
      </nav>
    </>
  );
}
