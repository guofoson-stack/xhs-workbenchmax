"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** 今日和全部笔记之间切换 */
export default function NoteTabs() {
  const path = usePathname();
  return (
    <nav className="tabs" aria-label="笔记">
      {[
        ["/", "今日"],
        ["/notes", "全部笔记"],
      ].map(([h, n]) => (
        <Link key={h} href={h} className="gh" aria-current={path === h ? "page" : undefined}>
          {n}
        </Link>
      ))}
    </nav>
  );
}
