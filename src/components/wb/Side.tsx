"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { refreshMe, useMe } from "@/components/useMe";
import { api } from "@/lib/api";
import { Dlg, Field, toast, useAct } from "./ui";
import { UpdateTip } from "./Update";

const MAIN = [
  ["/", "今日"],
  ["/hot", "热点"],
  ["/kaoqing", "考情雷达"],
  ["/content", "素材库"],
  ["/recap", "复盘"],
] as const;
const ADMIN = [
  ["/team", "团队"],
  ["/settings", "设置"],
] as const;
const LIB = ["/content", "/photos", "/styles", "/hits"];

/** 左边的菜单 */
export default function Side() {
  const path = usePathname();
  const me = useMe();
  const [menu, setMenu] = useState(false);
  const [pwd, setPwd] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // 换页面时数一下还有几篇等审核
  useEffect(() => {
    if (path !== "/login") refreshMe();
  }, [path]);
  useEffect(() => {
    if (!menu) return;
    const off = (e: Event) => {
      if (!(e instanceof KeyboardEvent ? e.key !== "Escape" : box.current?.contains(e.target as Node))) setMenu(false);
    };
    document.addEventListener("pointerdown", off);
    document.addEventListener("keydown", off);
    return () => {
      document.removeEventListener("pointerdown", off);
      document.removeEventListener("keydown", off);
    };
  }, [menu]);
  if (path === "/login") return null;
  const admin = me?.user.role === "admin";
  const on = (h: string) => (h === "/" ? path === "/" || path.startsWith("/note") : h === "/content" ? LIB.some((l) => path.startsWith(l)) : path.startsWith(h));
  const item = ([h, n]: readonly [string, string]) => {
    const wait = h === "/" ? me?.ticketReview : h === "/content" && admin ? me?.pending : 0;
    return (
      <Link key={h} href={h} className="n" aria-current={on(h) ? "page" : undefined}>
        {n}
        {!!wait && <i title={h === "/" ? "等你审核的笔记" : "等你看的对标"}>{wait}</i>}
      </Link>
    );
  };
  return (
    <aside id="side">
      <strong>
        小红书
        <br />
        爆款工作台
      </strong>
      {MAIN.map(item)}
      <hr />
      {admin && ADMIN.map(item)}
      {item(["/trash", "回收站"])}
      {admin && <UpdateTip />}
      {me && (
        <div className="me" ref={box}>
          {menu && (
            <div className="pop">
              <button onClick={() => (setMenu(false), setPwd(true))}>改密码</button>
              <button onClick={() => fetch("/api/logout", { method: "POST" }).then(() => location.replace("/login"))}>退出登录</button>
            </div>
          )}
          <button aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <b>{me.user.name}</b>
            <span>{admin ? "管理员" : "同事"}</span>
          </button>
        </div>
      )}
      {pwd && <Password onClose={() => setPwd(false)} />}
    </aside>
  );
}

function Password({ onClose }: { onClose: () => void }) {
  const [old, setOld] = useState("");
  const [next, setNext] = useState("");
  const [act, busy, err] = useAct();
  return (
    <Dlg title="改密码" onClose={onClose}>
      <form
        className="st"
        onSubmit={(e) => {
          e.preventDefault();
          act(async () => {
            await api("/api/me/password", { json: { old, next } });
            toast("密码改好了");
            onClose();
          });
        }}
      >
        <Field label="原来的密码">
          <input type="password" autoComplete="current-password" value={old} onChange={(e) => setOld(e.target.value)} />
        </Field>
        <Field label="新密码，至少 4 位">
          <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
        {err && <p className="bad">{err}</p>}
        <button className="btn" disabled={busy || !old || next.length < 4}>
          改好了
        </button>
      </form>
    </Dlg>
  );
}
