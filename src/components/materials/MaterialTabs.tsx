"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMe } from "@/components/useMe";

const TABS = [
  { href: "/content", label: "内容" },
  { href: "/library", label: "爆款对标" },
  { href: "/ingest", label: "入库拆解" },
  { href: "/review", label: "入库审核", admin: true },
  { href: "/exams", label: "考情" },
  { href: "/radar", label: "销量雷达" },
  { href: "/materials", label: "旧资料页" },
];
/** 1.x 的功能，流程里已经不用了，从旧资料页最下面进 */
const OLD = [
  { href: "/generate", label: "一键生成" },
  { href: "/history", label: "生成记录" },
];

export const inMaterials = (path: string) => [...TABS, ...OLD].some((t) => path.startsWith(t.href));

/** 素材库里各个页面之间的切换条，不在素材库里就不显示 */
export default function MaterialTabs() {
  const path = usePathname();
  const me = useMe();
  if (!inMaterials(path)) return null;
  const old = OLD.some((t) => path.startsWith(t.href));
  return (
    <>
      <h1 className="h1 mb-[18px]">素材库</h1>
      <nav aria-label="素材库" className="mb-[18px] flex gap-2 overflow-x-auto p-0.5 md:flex-wrap">
        {[...TABS.filter((t) => !t.admin || me?.user.role === "admin"), ...(old ? OLD : [])].map((t) => {
          const on = path.startsWith(t.href);
          return (
            <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined} className={`flex min-h-[42px] shrink-0 items-center rounded-lg border px-3.5 text-[15px] font-medium ${on ? "border-ink bg-ink text-white" : "border-[#cfcfc9] bg-white hover:border-ink"}`}>
              {t.label}
              {t.href === "/review" && !!me?.pending && <span className="ml-1.5 rounded-full bg-brand px-1.5 text-xs font-normal text-white">{me.pending}</span>}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
