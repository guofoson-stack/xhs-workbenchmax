"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMe } from "@/components/useMe";

const TABS = [
  { href: "/materials", label: "总览" },
  { href: "/library", label: "爆款库" },
  { href: "/ingest", label: "入库拆解" },
  { href: "/review", label: "入库审核", admin: true },
  { href: "/exams", label: "考情" },
  { href: "/radar", label: "销量雷达" },
];
/** 1.x 的功能，流程里已经不用了，从素材库最下面进 */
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
    <nav aria-label="素材库" className="mb-4 flex gap-5 overflow-x-auto border-b border-line text-[15px]">
      {[...TABS.filter((t) => !t.admin || me?.user.role === "admin"), ...(old ? OLD : [])].map((t) => {
        const on = path.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined} className={`-mb-px shrink-0 border-b-2 pb-2.5 pt-1 ${on ? "border-brand font-bold text-brand" : "border-transparent text-muted hover:text-ink"}`}>
            {t.label}
            {t.href === "/review" && !!me?.pending && <span className="ml-1 rounded-full bg-brand px-1.5 text-xs font-normal text-white">{me.pending}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
