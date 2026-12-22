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
    <div className="space-y-4">
      <h1 className="h1">考试热点</h1>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(340px,32%)]">
        <section className="card space-y-2">
          <div className="head">
            <h2>录入今天的热点</h2>
            <span>一行一个考试，可以从表格里整列粘贴</span>
          </div>
          <label className="block">
            <span className="label">考试名称</span>
            <textarea className="input h-28" value={text} onChange={(e) => setText(e.target.value)} placeholder={"教育部直属事业单位\n某市教师招聘"} />
          </label>
          <div className="flex items-center gap-3">
            <button className="btn" disabled={busy || !text.trim()} onClick={() => add({ text })}>
              加入今天的热点
            </button>
            <span className="text-[13px] text-muted">{msg || "录入后自动去考情库匹配，没有考情的可以顺手搜一次。"}</span>
          </div>
        </section>
        <section className="card space-y-1">
          <div className="head pb-2">
            <h2>考情节点提醒</h2>
            <span>7 天内有节点，还没人做的</span>
          </div>
          <div className="max-h-56 overflow-y-auto">
            {d?.reminders.map((r) => (
              <div key={r.exam_id} className="flex items-center justify-between gap-3 border-t border-line py-2 text-sm">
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
        <section key={day} className="space-y-3 overflow-x-auto">
          <h2 className="text-base font-bold">{day === d!.today ? "今天" : `${Number(day.slice(5, 7))}月${Number(day.slice(8))}日`}</h2>
          <table className="table min-w-[860px]">
            <thead>
              <tr>
                <th className="w-[24%]">考试</th>
                <th className="w-[18%]">当前节点</th>
                <th className="w-[12%]">适合的选题</th>
                <th className="w-[16%]">热度参考</th>
                <th>负责人和进度</th>
                <th className="w-52">操作</th>
              </tr>
            </thead>
            <tbody>
              {d!.topics
                .filter((t) => t.day === day)
                .map((t) => (
                  <tr key={t.id}>
                    <td>
                      <div className="font-semibold">{t.name}</div>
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
                    <td>
                      {t.stage.linked ? (
                        t.stage.label
                      ) : (
                        <Link href="/exams" className="text-brand underline">
                          没有考情，去搜一次
                        </Link>
                      )}
                    </td>
                    <td>{t.stage.scene}</td>
                    <td className="text-muted">{t.heat ?? "没有数据"}</td>
                    <td>
                      {t.tickets.map((x) => (
                        <Link key={x.id} href={`/tickets/${x.id}`} className="mr-2 inline-block text-ink underline decoration-line hover:text-brand">
                          {x.owner ?? "未分配"}：{STEP_LABELS[x.step]}
                        </Link>
                      ))}
                      {!t.tickets.length && <span className="tag tag-hot">还没人做</span>}
                    </td>
                    <td className="whitespace-nowrap">
                      {t.tickets.length > 0 && (
                        <Link href={`/tickets/${t.tickets[0].id}`} className="btn-ghost mr-2">
                          打开选题单
                        </Link>
                      )}
                      <button className={t.tickets.length ? "text-xs text-muted hover:text-brand" : "btn"} onClick={() => setFrom({ topic_id: t.id, name: t.name, scene: t.stage.scene, reason: t.stage.reason })}>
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
