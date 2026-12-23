"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { api } from "@/lib/api";

/** 各页共用的小零件 */

/* ---------- 底下的提示条 ---------- */
interface Toast {
  text: string;
  undo?: () => void;
  n: number;
}
let now: Toast | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());
export function toast(text: string, undo?: () => void) {
  now = { text, undo, n: (now?.n ?? 0) + 1 };
  clearTimeout(timer);
  timer = setTimeout(() => ((now = null), tell()), undo ? 6000 : 4500);
  tell();
}
export function Toaster() {
  const t = useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => now,
    () => null,
  );
  const ref = useRef<HTMLDivElement>(null);
  // 弹窗开着时提示条也要在最上面
  useEffect(() => {
    const e = ref.current;
    if (!e?.showPopover) return;
    if (t) {
      if (e.matches(":popover-open")) e.hidePopover();
      e.showPopover();
    } else if (e.matches(":popover-open")) e.hidePopover();
  }, [t]);
  return (
    <div id="toast" ref={ref} popover="manual" role="status" hidden={!t}>
      <span>{t?.text}</span>
      {t?.undo && (
        <button
          onClick={() => {
            const f = t.undo;
            now = null;
            tell();
            f?.();
          }}
        >
          撤销
        </button>
      )}
    </div>
  );
}

/* ---------- 弹窗 ---------- */
export function Dlg({ title, big, onClose, children, head }: { title: ReactNode; big?: boolean; onClose: () => void; children: ReactNode; head?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    // 弹窗开着时按浏览器的返回，先关弹窗
    return () => d.close();
  }, []);
  const down = useRef(false);
  return (
    <dialog
      ref={ref}
      className={big ? "big" : ""}
      onCancel={(e) => {
        e.preventDefault();
        close.current();
      }}
      onMouseDown={(e) => (down.current = e.target === ref.current)}
      onClick={(e) => e.target === ref.current && down.current && close.current()}
    >
      <div className="row sp" style={{ marginBottom: 12 }}>
        <h2>{title}</h2>
        <div className="row">
          {head}
          <button className="gh sm" onClick={() => close.current()}>
            关闭
          </button>
        </div>
      </div>
      {children}
    </dialog>
  );
}
export function Ask({ title, text, yes, onYes, onClose }: { title: string; text: string; yes: string; onYes: () => Promise<unknown> | void; onClose: () => void }) {
  const [act, busy, err] = useAct();
  return (
    <Dlg title={title} onClose={onClose}>
      <div className="st">
        <p>{text}</p>
        {err && <p className="bad">{err}</p>}
        <div className="row">
          <button className="btn" disabled={busy} onClick={() => act(async () => onYes())}>
            {yes}
          </button>
          <button className="gh" onClick={onClose}>
            先不了
          </button>
        </div>
      </div>
    </Dlg>
  );
}

export const Tag = ({ t = "", children }: { t?: "" | "t1" | "t2" | "t3" | "t4"; children: ReactNode }) => <span className={`tag ${t}`}>{children}</span>;
export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="f">
    {label}
    {children}
  </label>
);
export const Err = ({ text, retry }: { text: string; retry?: () => void }) => (
  <div role="alert" className="card">
    <span className="bad">{text}</span>{" "}
    {retry && (
      <button className="lk" onClick={retry}>
        再试一次
      </button>
    )}
  </div>
);
export const Wait = () => <p className="mut">正在打开…</p>;

/* ---------- 读数据、点按钮 ---------- */
/** 读一个接口。切回这个页面时自动读一遍新的，读失败时留着旧的 */
export function useLoad<T>(url: string) {
  const [s, set] = useState<{ d: T | null; err: string }>({ d: null, err: "" });
  const load = useCallback(() => {
    return api<T>(url).then(
      (d) => set({ d, err: "" }),
      (e: Error) => set((o) => ({ d: o.d, err: e.message })),
    );
  }, [url]);
  useEffect(() => {
    load();
    const back = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [load]);
  return { d: s.d, err: s.err, load, put: (d: T) => set({ d, err: "" }) };
}
/** 点一下做一件事：做完之前不能再点，出错了把话显示出来 */
export function useAct(): [(f: () => Promise<unknown>) => Promise<void>, boolean, string, (e: string) => void] {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const on = useRef(false);
  const act = useCallback(async (f: () => Promise<unknown>) => {
    if (on.current) return;
    on.current = true;
    setBusy(true);
    setErr("");
    try {
      await f();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      on.current = false;
      setBusy(false);
    }
  }, []);
  return [act, busy, err, setErr];
}
export const md = (d: string) => (d ? `${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日` : "");
export const dayStr = (d = new Date()) => d.toLocaleDateString("sv-SE");
/** 今天 20:30 只写 20:30 */
export function atText(due: string) {
  if (!due) return "没定时间";
  const [d, t] = due.split("T");
  const n = Math.round((Date.parse(d) - Date.parse(dayStr())) / 86400000);
  return `${n === 0 ? "" : n === 1 ? "明天 " : n === -1 ? "昨天 " : md(d) + " "}${t} 发`;
}
/** 默认今晚九点发，过了九点就明晚 */
export function dueNext() {
  const n = new Date();
  if (n.getHours() >= 21) n.setDate(n.getDate() + 1);
  return dayStr(n) + "T21:00";
}
