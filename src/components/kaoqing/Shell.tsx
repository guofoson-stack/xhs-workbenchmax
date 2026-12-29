"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useMe } from "@/components/useMe";
import { toast, useAct, useLoad } from "@/components/wb/ui";
import { api } from "@/lib/api";
import type { KqItem, KqState } from "@/lib/kaoqingTypes";
import { Icon } from "./bits";

export type KqData = { items: KqItem[]; state: KqState; today: string };
export const useKq = (q = "") => useLoad<KqData>(`/api/kaoqing?q=${encodeURIComponent(q)}`);

const NAV = [
  ["/kaoqing", "总览"],
  ["/kaoqing/list", "考试列表"],
  ["/kaoqing/calendar", "笔试日历"],
  ["/kaoqing/log", "录入记录"],
] as const;

/** 考情雷达四个页面共用的页头：标题、同步、切换、搜索 */
export default function Shell({ d, load, children }: { d: KqData; load: () => Promise<unknown>; children: ReactNode }) {
  const path = usePathname();
  const go = useRouter();
  const [q, setQ] = useState("");
  const [act, busy] = useAct();
  const admin = useMe()?.user.role === "admin";
  const sync = () =>
    act(async () => {
      try {
        await api("/api/kaoqing", { method: "POST" });
        toast("已同步至最新数据");
      } catch (e) {
        toast((e as Error).message);
      }
      await load();
    });
  return (
    <>
      <div className="kqhd">
        <div>
          <h1>考情雷达</h1>
          <p className="mut">汇总各类招聘考试的笔试安排、考试内容与题型题量</p>
        </div>
        {d.state.ready && (
          <div className="row">
            {d.state.at && (
              <span className="mut">
                同步时间：{new Date(d.state.at).toLocaleString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).replaceAll("/", "-")}
              </span>
            )}
            <button className="gh sm kqb" disabled={busy} onClick={sync}>
              <Icon n="sync" />
              {busy ? "同步中…" : "同步数据"}
            </button>
          </div>
        )}
      </div>
      <div className="kqnav">
        <nav aria-label="考情雷达">
          {NAV.map(([h, n]) => (
            <Link key={h} href={h} aria-current={path === h ? "page" : undefined}>
              {n}
            </Link>
          ))}
        </nav>
        {path !== "/kaoqing/list" && (
          <form
            className="kqq"
            onSubmit={(e) => {
              e.preventDefault();
              if (q.trim()) go.push(`/kaoqing/list?q=${encodeURIComponent(q.trim())}`);
            }}
          >
            <Icon n="find" />
            <input id="kq-top" type="search" value={q} placeholder="搜索考试，按回车查看结果" aria-label="搜索考试" onChange={(e) => setQ(e.target.value)} />
          </form>
        )}
      </div>
      {(d.state.err || !d.state.ready) && <p className="warn">{d.state.err || (admin ? "尚未配置数据源，请在“设置”中填写访问令牌。" : "尚未配置数据源，请联系管理员。")}</p>}
      {children}
    </>
  );
}

/** 一块内容：标题、右上角的去处、正文 */
export const Box = ({ title, more, href, children }: { title: string; more?: string; href?: string; children: ReactNode }) => (
  <section className="kqbox kqsec">
    <header>
      <h2>{title}</h2>
      {href && (
        <Link href={href}>
          {more}
          <Icon n="right" />
        </Link>
      )}
    </header>
    {children}
  </section>
);
export const None = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="kqno">
    <b>{title}</b>
    {children}
  </div>
);
