"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { inMaterials } from "@/components/materials/MaterialTabs";
import { useMe } from "@/components/useMe";

const MAIN = [
  { href: "/", label: "今日" },
  { href: "/topics", label: "热点" },
  { href: "/yati", label: "做次图" },
  { href: "/materials", label: "素材库" },
  { href: "/recap", label: "复盘" },
];
const ADMIN = [
  { href: "/team", label: "团队" },
  { href: "/settings", label: "设置" },
];

export default function Nav() {
  const path = usePathname();
  const me = useMe();
  const [menu, setMenu] = useState(false);
  if (path === "/login") return null;
  const isAdmin = me?.user.role === "admin";

  async function changePassword() {
    setMenu(false);
    const old = prompt("原密码");
    if (old === null) return;
    const next = prompt("新密码（至少 4 位）");
    if (!next) return;
    const r = await fetch("/api/me/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ old, next }) });
    alert(r.ok ? "密码改好了" : (await r.json()).error);
  }

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    location.replace("/login");
  }

  const t = me?.task;
  const active = (href: string) => (href === "/" ? path === "/" || path.startsWith("/tickets") : href === "/materials" ? inMaterials(path) : path.startsWith(href));
  const count = (href: string) => (!isAdmin || !me ? 0 : href === "/" ? me.ticketReview : href === "/materials" ? me.pending : 0);
  return (
    <header className="sticky top-0 z-20 flex shrink-0 items-center gap-2 border-b border-line bg-white px-3 py-2 md:h-screen md:w-44 md:flex-col md:items-stretch md:gap-0 md:border-b-0 md:border-r md:px-3 md:py-5">
      <Link href="/" className="shrink-0 px-2 font-bold leading-snug md:mb-[18px] md:px-3.5">
        <span className="hidden md:block">小红书</span>
        爆款工作台
      </Link>
      <nav aria-label="主导航" className="flex min-w-0 flex-1 gap-1 overflow-x-auto md:flex-col md:overflow-y-auto md:overflow-x-visible">
        {MAIN.map((l) => {
          const n = count(l.href);
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active(l.href) ? "page" : undefined}
              className={`flex shrink-0 items-center justify-between rounded-lg px-2.5 py-1.5 text-[15px] md:min-h-11 md:px-3.5 ${active(l.href) ? "bg-brand-soft font-bold text-brand" : "font-medium hover:bg-paper"}`}
            >
              {l.label}
              {!!n && (
                <span className="ml-1 rounded-full bg-brand px-1.5 text-xs font-normal text-white" title={l.href === "/" ? "等你审核的选题单" : "等你审核的爆款"}>
                  {n}
                </span>
              )}
            </Link>
          );
        })}
        {isAdmin && (
          <div className="flex gap-1 md:mt-3.5 md:flex-col md:gap-0 md:border-t md:border-line md:pt-2.5">
            {ADMIN.map((l) => (
              <Link key={l.href} href={l.href} aria-current={active(l.href) ? "page" : undefined} className={`shrink-0 rounded-lg px-2.5 py-1.5 text-sm md:px-3.5 ${active(l.href) ? "bg-brand-soft font-bold text-brand" : "text-muted hover:bg-paper"}`}>
                {l.label}
              </Link>
            ))}
          </div>
        )}
      </nav>
      {me && (
        <div className="relative flex shrink-0 items-center gap-2 md:flex-col md:items-stretch md:border-t md:border-line md:pt-3">
          {t && t.workday && t.target > 0 && t.counted && (
            <Link href="/ingest" className={`rounded-lg px-2 py-1 text-xs ${t.done >= t.target ? "bg-green-100 text-green-800" : "bg-brand-soft text-brand"}`}>
              今日采集 {t.done}/{t.target}
            </Link>
          )}
          <button className="rounded-lg px-2 py-1 text-left text-sm hover:bg-paper" onClick={() => setMenu(!menu)} aria-expanded={menu}>
            {me.user.name}
            {isAdmin && <span className="ml-1 text-xs text-muted">管理员</span>}
          </button>
          {menu && (
            <div className="absolute right-0 top-9 w-32 overflow-hidden rounded-lg border border-line bg-white text-sm shadow-lg md:bottom-10 md:left-0 md:top-auto">
              <button className="block w-full px-3 py-2 text-left hover:bg-paper" onClick={changePassword}>
                改密码
              </button>
              <button className="block w-full px-3 py-2 text-left hover:bg-paper" onClick={logout}>
                退出登录
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
