"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import NewTicket, { type NewTicketFrom } from "@/components/ticket/NewTicket";
import { useMe } from "@/components/useMe";
import { api } from "@/lib/api";
import { STEP_LABELS, type TicketRow } from "@/lib/ticketTypes";

interface Topic {
  id: string;
  name: string;
  day: string;
  exam_id: string | null;
  exam_name: string | null;
  who: string | null;
  heat: string | null;
  stage: { scene: string; reason: string; label: string; linked: boolean };
  tickets: TicketRow[];
}
interface Data {
  today: string;
  topics: Topic[];
  reminders: { exam_id: string; name: string; label: string; scene: string }[];
  exams: { id: string; name: string }[];
}

export default function TopicsPage() {
  const me = useMe();
  const [d, setD] = useState<Data | null>(null);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [from, setFrom] = useState<NewTicketFrom | null>(null);

  const load = useCallback(() => api<Data>("/api/topics").then(setD, (e) => setMsg(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  async function add(json: Record<string, unknown>) {
    setBusy(true);
    setMsg("");
    try {
      const r = await api<{ added: number; linked: number; skipped: number }>("/api/topics", { json });
      setMsg(`加了 ${r.added} 个，${r.linked} 个对上了考情${r.skipped ? `，${r.skipped} 个今天已经有了` : ""}`);
      if (json.text) setText("");
      await load();
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  }

  async function act(p: Promise<unknown>) {
    try {
      await p;
      setMsg("");
    } catch (e) {
      setMsg((e as Error).message);
    }
    load();
  }

  const days = [...new Set(d?.topics.map((t) => t.day) ?? [])];

  return (
    <div className="space-y-5">
      <div className="h1">考试热点</div>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card space-y-2">
          <h2 className="font-bold">录入今天的热点</h2>
          <label className="block">
            <span className="label">一行一个考试，可以从表格里整列粘贴</span>
            <textarea className="input h-28" value={text} onChange={(e) => setText(e.target.value)} placeholder={"教育部直属事业单位\n某市教师招聘"} />
          </label>
          <div className="flex items-center gap-3">
            <button className="btn" disabled={busy || !text.trim()} onClick={() => add({ text })}>
              加入今天的热点
            </button>
            {msg && <span className="text-sm text-muted">{msg}</span>}
          </div>
        </section>
        <section className="card space-y-1">
          <h2 className="font-bold">考情节点提醒</h2>
          <p className="text-xs text-muted">从考情库自动算：正在进行或 7 天内有节点，还没人做的考试</p>
          <div className="max-h-48 overflow-y-auto">
            {d?.reminders.map((r) => (
              <div key={r.exam_id} className="flex items-center justify-between gap-3 border-b border-line py-2 text-sm last:border-0">
                <span>
                  <b className="font-medium">{r.name}</b>
                  <span className="text-muted">　{r.label}，适合发{r.scene}</span>
                </span>
                <button className="btn-ghost shrink-0" disabled={busy} onClick={() => add({ name: r.name, exam_id: r.exam_id })}>
                  加入热点
                </button>
              </div>
            ))}
            {d && !d.reminders.length && <div className="py-3 text-sm text-muted">暂时没有。考情录得越全，提醒越准。</div>}
          </div>
        </section>
      </div>

      {days.map((day) => (
        <section key={day} className="card overflow-x-auto">
          <h2 className="mb-2 font-bold">{day === d!.today ? "今天" : `${Number(day.slice(5, 7))}月${Number(day.slice(8))}日`}</h2>
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="w-[26%] py-1 font-normal">考试</th>
                <th className="w-[18%] font-normal">当前节点</th>
                <th className="w-[12%] font-normal">适合的选题</th>
                <th className="w-[16%] font-normal">销量雷达</th>
                <th className="font-normal">选题单</th>
                <th className="w-24" />
              </tr>
            </thead>
            <tbody>
              {d!.topics
                .filter((t) => t.day === day)
                .map((t) => (
                  <tr key={t.id} className="border-b border-line align-top last:border-0">
                    <td className="py-2 pr-3">
                      <div className="font-medium">{t.name}</div>
                      <select
                        aria-label={`${t.name} 对应的考情`}
                        className={`mt-0.5 max-w-full truncate rounded border-0 bg-transparent text-xs ${t.exam_id ? "text-muted" : "text-brand"}`}
                        value={t.exam_id ?? ""}
                        onChange={(e) => act(api(`/api/topics/${t.id}`, { method: "PATCH", json: { exam_id: e.target.value || null } }))}
                      >
                        <option value="">没对上考情，点这里选</option>
                        {d!.exams.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 pr-3">
                      {t.stage.linked ? (
                        t.stage.label
                      ) : (
                        <Link href="/exams" className="text-brand underline">
                          没有考情，去搜一次
                        </Link>
                      )}
                    </td>
                    <td className="py-2 pr-3">{t.stage.scene}</td>
                    <td className="py-2 pr-3 text-muted">{t.heat ?? "没有数据"}</td>
                    <td className="py-2 pr-3">
                      {t.tickets.map((x) => (
                        <Link key={x.id} href={`/tickets/${x.id}`} className="mr-2 inline-block text-ink underline decoration-line hover:text-brand">
                          {x.owner ?? "未分配"}：{STEP_LABELS[x.step]}
                        </Link>
                      ))}
                      {!t.tickets.length && <span className="text-muted">还没人做</span>}
                    </td>
                    <td className="whitespace-nowrap py-2 text-right">
                      <button className={t.tickets.length ? "btn-ghost" : "btn"} onClick={() => setFrom({ topic_id: t.id, name: t.name, scene: t.stage.scene, reason: t.stage.reason })}>
                        {t.tickets.length ? "再做一篇" : "建选题单"}
                      </button>
                      {!t.tickets.length && me && (me.user.role === "admin" || t.who === me.user.name) && (
                        <button className="ml-2 text-xs text-muted hover:text-brand" onClick={() => act(api(`/api/topics/${t.id}`, { method: "DELETE" }))}>
                          删除
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      ))}
      {d && !days.length && <div className="card text-sm text-muted">最近 7 天没有热点。把今天要做的考试粘贴到上面。</div>}
      {from && <NewTicket from={from} onClose={() => setFrom(null)} />}
    </div>
  );
}
