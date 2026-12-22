"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useMe } from "@/components/useMe";

interface NavLink {
  href: string;
  label: string;
  admin?: boolean;
  badge?: "review";
}

const GROUPS: { title?: string; links: NavLink[] }[] = [
  {
    links: [
      { href: "/", label: "今日" },
      { href: "/topics", label: "热点" },
      { href: "/recap", label: "复盘" },
    ],
  },
  {
    title: "素材",
    links: [
      { href: "/library", label: "爆款库" },
      { href: "/ingest", label: "入库拆解" },
      { href: "/review", label: "入库审核", admin: true, badge: "review" },
      { href: "/exams", label: "考情" },
      { href: "/radar", label: "销量雷达" },
    ],
  },
  {
    title: "旧版",
    links: [
      { href: "/generate", label: "一键生成" },
      { href: "/history", label: "生成记录" },
    ],
  },
  {
    title: "管理",
    links: [
      { href: "/team", label: "团队", admin: true },
      { href: "/settings", label: "设置", admin: true },
    ],
  },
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
  const active = (href: string) => (href === "/" ? path === "/" || path.startsWith("/tickets") : path.startsWith(href));
  return (
    <header className="sticky top-0 z-20 flex shrink-0 items-center gap-2 border-b border-line bg-white px-3 py-2 md:h-screen md:w-48 md:flex-col md:items-stretch md:gap-0 md:border-b-0 md:border-r md:px-3 md:py-5">
      <Link href="/" className="shrink-0 px-2 font-bold leading-tight text-brand md:mb-4 md:text-lg">
        <span className="hidden md:block">小红书</span>
        爆款工作台
      </Link>
      <nav aria-label="主导航" className="flex min-w-0 flex-1 gap-1 overflow-x-auto md:flex-col md:overflow-y-auto md:overflow-x-visible">
        {GROUPS.map((g, i) => {
          const links = g.links.filter((l) => !l.admin || isAdmin);
          if (!links.length) return null;
          return (
            <div key={i} className="flex gap-1 md:flex-col md:pb-3">
              {g.title && <div className="hidden px-2 pb-0.5 text-xs text-muted md:block">{g.title}</div>}
              {links.map((l) => {
                const n = l.badge === "review" ? me?.pending : 0;
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    aria-current={active(l.href) ? "page" : undefined}
                    className={`flex shrink-0 items-center justify-between rounded-lg px-2 py-1.5 text-sm ${active(l.href) ? "bg-brand-soft font-medium text-brand" : "text-ink hover:bg-paper"}`}
                  >
                    {l.label}
                    {!!n && <span className="ml-1 rounded-full bg-brand px-1.5 text-xs text-white">{n}</span>}
                  </Link>
                );
              })}
            </div>
          );
        })}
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
