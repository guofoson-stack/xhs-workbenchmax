"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { refreshMe, useMe } from "@/components/useMe";
import { api } from "@/lib/api";
import { STEP_LABELS, fmtDue, isLate, type Step, type TicketDetail } from "@/lib/ticketTypes";
import { SCENES } from "@/lib/types";
import BenchmarkStep from "./BenchmarkStep";
import CopyStep from "./CopyStep";
import CoverStep from "./CoverStep";
import FinalStep from "./FinalStep";
import InnerStep from "./InnerStep";
import type { StepProps, View } from "./shared";

const VIEWS: { key: View; label: string; title: string }[] = [
  { key: "benchmark", label: "对标", title: "找对标" },
  { key: "cover", label: "封面", title: "做封面" },
  { key: "inner", label: "次图", title: "做次图" },
  { key: "copy", label: "标题正文", title: "写标题和正文" },
  { key: "final", label: "审核发布", title: "审核和发布" },
];

const viewOf = (s: Step): View => (s === "review" || s === "publish" || s === "done" || s === "dropped" ? "final" : s);

function doneOf(t: TicketDetail, v: View) {
  if (v === "benchmark") return !!t.note_id;
  if (v === "cover") return !!t.cover_path;
  if (v === "inner") return t.inner_done;
  if (v === "copy") return t.status !== "making" && t.status !== "dropped";
  return t.status === "published";
}

export default function TicketClient({ id }: { id: string }) {
  const [t, setT] = useState<TicketDetail | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(
    () =>
      api<{ item: TicketDetail }>(`/api/tickets/${id}`).then(
        (j) => {
          setT(j.item);
          // 做完图回来，停在封面或次图这一步
          setView((v) => v ?? (({ "#inner": "inner", "#cover": "cover" }) as Record<string, View>)[window.location.hash] ?? viewOf(j.item.step));
        },
        (e) => setErr(e.message)
      ),
    [id]
  );
  useEffect(() => {
    load();
    // 从别的窗口回来（比如刚用书签采完对标）时刷新
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);

  const act = useCallback<StepProps["act"]>(async (label, url, opts = {}) => {
    setBusy(label);
    setErr("");
    try {
      const j = await api<{ item: TicketDetail }>(url, opts);
      setT(j.item);
      return j.item;
    } catch (e) {
      setErr((e as Error).message);
      return null;
    } finally {
      setBusy("");
    }
  }, []);

  if (!t || !view) return <div className="card text-sm text-muted">{err || "加载中…"}</div>;

  const locked = !t.can_edit || t.status !== "making";
  const go = (v: View) => {
    setView(v);
    window.scrollTo({ top: 0 });
  };
  const props: StepProps = { t, locked, busy, act, go };

  return (
    <div className="space-y-4">
      <h1 className="h1">{VIEWS.find((v) => v.key === view)!.title}</h1>
      <section className="card space-y-4 pb-0">
        <Header t={t} act={act} locked={locked} />
        <ol className="grid grid-cols-5 gap-1">
          {VIEWS.map((v, i) => {
            const done = doneOf(t, v.key);
            const back = t.status === "making" && t.back_step === v.key;
            const now = viewOf(t.step) === v.key;
            const on = view === v.key;
            return (
              <li key={v.key}>
                <button
                  aria-current={on ? "step" : undefined}
                  onClick={() => go(v.key)}
                  className={`w-full border-b-[3px] px-1 pb-2.5 pt-2 text-left text-sm md:px-3.5 ${back || on ? "border-brand" : done ? "border-[#1e6b45]" : "border-line"} ${on ? "" : "hover:bg-paper"}`}
                >
                  <div className={`text-[15px] ${on ? "font-bold" : "font-medium"}`}>
                    <span className="hidden md:inline">{i + 1} </span>
                    {v.label}
                  </div>
                  <div className={`text-xs ${back || (now && !done) ? "text-brand" : done ? "text-[#1e6b45]" : "text-muted"}`}>{back ? "要修改" : done ? "已完成" : now ? "进行中" : v.key === "copy" && t.title && t.body ? "写好了，待提交" : "未开始"}</div>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      {t.status === "making" && t.back_step && (
        <div className="rounded-xl border border-brand bg-brand-soft px-4 py-3 text-sm">
          <b>
            {t.reviewer}退回到「{STEP_LABELS[t.back_step as Step]}」：
          </b>
          {t.review_note}
          <div className="text-muted">改好以后，到「标题正文」重新提交审核。</div>
        </div>
      )}
      {!t.can_edit && <div className="card py-3 text-sm text-muted">这张单子由 {t.owner ?? "别人"} 负责，你可以看，不能改。</div>}
      {t.can_edit && t.status !== "making" && view !== "final" && (
        <div className="card flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
          <span className="text-muted">
            {t.status === "published" ? "已经发布，内容不能再改。" : t.status === "dropped" ? "这张单子已作废。" : "已经提交审核，内容锁住了。要改先撤回，改完重新提交。"}
          </span>
          {(t.status === "review" || t.status === "approved") && (
            <button className="btn-ghost" disabled={!!busy} onClick={() => act("withdraw", `/api/tickets/${t.id}/flow`, { json: { action: "withdraw" } })}>
              撤回修改
            </button>
          )}
        </div>
      )}
      {err && (
        <div role="alert" className="rounded-xl border border-brand bg-white px-4 py-3 text-sm text-brand">
          {err}
        </div>
      )}

      {view === "benchmark" && <BenchmarkStep {...props} />}
      {view === "cover" && <CoverStep {...props} />}
      {view === "inner" && <InnerStep {...props} />}
      {view === "copy" && <CopyStep key={t.status} {...props} />}
      {view === "final" && (
        <FinalStep
          {...props}
          act={async (...a) => {
            const r = await act(...a);
            refreshMe();
            return r;
          }}
        />
      )}

      <details className="text-xs text-muted">
        <summary className="cursor-pointer">这张单子的经过（{t.logs.length}）</summary>
        <ul className="mt-2 space-y-1">
          {t.logs.map((l, i) => (
            <li key={i}>
              {l.created_at.slice(5, 16)}　{l.who ?? "已删除的成员"}　{l.text}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function Header({ t, act, locked }: { t: TicketDetail; act: StepProps["act"]; locked: boolean }) {
  const me = useMe();
  const [opts, setOpts] = useState<{ people: { id: string; name: string }[]; accounts: string[] }>({ people: [], accounts: [] });
  const [account, setAccount] = useState(t.account ?? "");
  const [sure, setSure] = useState(false);
  const from = useRef(t.account);
  useEffect(() => {
    api<typeof opts>("/api/tickets").then(setOpts, () => {});
  }, []);
  useEffect(() => {
    // 别处改了账号（比如发布时填的）就跟着变，正在输入的不动
    if (from.current !== t.account) {
      from.current = t.account;
      setAccount(t.account ?? "");
    }
  }, [t.account]);

  const save = (json: Record<string, unknown>) => act("header", `/api/tickets/${t.id}`, { method: "PATCH", json });
  const open = t.can_edit && t.status !== "published" && t.status !== "dropped";

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="text-[17px] font-bold">{t.exam_name}</h2>
        <select aria-label="选题场景" className="tag tag-warn border-0" value={t.scene ?? ""} disabled={locked} onChange={(e) => save({ scene: e.target.value })}>
          {SCENES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <span className="text-[13px] text-muted">
          {t.exam_linked ? (
            <span className="tag tag-mute">{t.stage}</span>
          ) : (
            <>
              没关联考情，文案里不会写具体时间。
              <Link href="/topics" className="text-brand underline">
                去热点页关联
              </Link>
            </>
          )}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
        <label className="flex items-center gap-1">
          <span className="text-muted">负责人</span>
          {me?.user.role === "admin" && open ? (
            <select className="input w-auto py-1" value={t.owner_id ?? ""} onChange={(e) => save({ owner_id: e.target.value })}>
              {!opts.people.some((p) => p.id === t.owner_id) && <option value={t.owner_id ?? ""}>{t.owner ?? "未分配"}</option>}
              {opts.people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          ) : (
            <span>{t.owner ?? "未分配"}</span>
          )}
        </label>
        <label className="flex items-center gap-1">
          <span className="text-muted">发布账号</span>
          <input
            className="input w-36 py-1"
            list="ticket-accounts"
            value={account}
            disabled={!open}
            placeholder="还没填"
            onChange={(e) => setAccount(e.target.value)}
            onBlur={() => account.trim() !== (t.account ?? "") && save({ account })}
          />
          <datalist id="ticket-accounts">
            {opts.accounts.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
        </label>
        <label className="flex items-center gap-1">
          <span className={isLate(t.due_at) && open ? "text-brand" : "text-muted"}>计划发布{open ? "" : ` ${fmtDue(t.due_at)}`}</span>
          {open && <input className="input w-auto py-1" type="datetime-local" value={t.due_at ?? ""} onChange={(e) => save({ due_at: e.target.value || null })} />}
        </label>
        {open &&
          (sure ? (
            <span className="flex items-center gap-2 text-xs">
              确定作废？
              <button className="text-brand underline" onClick={() => act("drop", `/api/tickets/${t.id}/flow`, { json: { action: "drop" } }).then(() => setSure(false))}>
                作废
              </button>
              <button className="underline" onClick={() => setSure(false)}>
                不了
              </button>
            </span>
          ) : (
            <button className="text-xs text-muted hover:text-brand" onClick={() => setSure(true)}>
              作废这张单子
            </button>
          ))}
      </div>
    </div>
  );
}
