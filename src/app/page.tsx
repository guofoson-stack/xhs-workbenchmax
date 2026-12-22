"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import NewTicket from "@/components/ticket/NewTicket";
import { useMe, type Me } from "@/components/useMe";
import { api } from "@/lib/api";
import { STEP_LABELS, fmtDue, isLate, type Step, type TicketRow } from "@/lib/ticketTypes";

interface Today {
  tickets: TicketRow[];
  topics: { id: string; name: string; tickets: { id: string; step: Step }[] }[];
  recap: { id: string; title: string | null; exam_name: string; published_at: string }[];
}

const LANES: Step[] = ["benchmark", "cover", "inner", "copy", "review", "publish"];
const GO: Partial<Record<Step, string>> = { benchmark: "去找对标", cover: "去做封面", inner: "去做次图", copy: "去写文案", publish: "去发布" };

const Due = ({ t }: { t: TicketRow }) => <span className={isLate(t.due_at) ? "font-medium text-brand" : "text-muted"}>{isLate(t.due_at) ? "超时 " : ""}{fmtDue(t.due_at)}</span>;

export default function TodayPage() {
  const me = useMe();
  const [d, setD] = useState<Today | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const load = () => api<Today>("/api/today").then((j) => (setD(j), setErr("")), (e) => setErr(e.message));
    load();
    const t = setInterval(load, 60_000); // 看板常开着，每分钟刷新一次
    return () => clearInterval(t);
  }, []);

  const isAdmin = me?.user.role === "admin";
  const mine = d?.tickets.filter((t) => t.owner_id === me?.user.id && t.step !== "review") ?? [];
  const review = isAdmin ? (d?.tickets.filter((t) => t.step === "review") ?? []) : [];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="h1">今日</div>
        <button className="btn" onClick={() => setOpen(true)}>
          新建选题单
        </button>
      </div>
      {err && <div className="card text-sm text-brand">{err}</div>}
      {me && <Notices me={me} />}

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <section className="card space-y-2">
          <div className="flex items-baseline justify-between">
            <h2 className="font-bold">轮到我做的</h2>
            <span className="text-xs text-muted">按截止时间排</span>
          </div>
          {review.map((t) => (
            <Todo key={t.id} t={t} title={`${t.exam_name}：等你审核`} note={`${t.owner ?? "没有负责人"}做的，《${t.title}》`} button="去审核" />
          ))}
          {mine.map((t) => (
            <Todo
              key={t.id}
              t={t}
              title={`${t.exam_name}：${STEP_LABELS[t.step]}`}
              note={t.back_step ? `被退回：${t.review_note ?? ""}` : (t.title ?? t.scene ?? "")}
              warn={!!t.back_step}
              button={GO[t.step] ?? "打开"}
            />
          ))}
          {d?.recap.map((r) => (
            <Link key={r.id} href="/recap" className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2.5 hover:border-brand">
              <div className="min-w-0">
                <div className="font-medium">{r.exam_name}：回填数据</div>
                <div className="truncate text-sm text-muted">《{r.title}》{r.published_at.slice(5, 10)} 发布，看看赞藏多少</div>
              </div>
              <span className="btn-ghost shrink-0">去回填</span>
            </Link>
          ))}
          {d && !mine.length && !review.length && !d.recap.length && <div className="py-4 text-sm text-muted">手上没有要做的。从今天的热点里挑一个建选题单。</div>}
          {!d && !err && <div className="py-4 text-sm text-muted">加载中…</div>}
        </section>

        <section className="card space-y-2">
          <div className="flex items-baseline justify-between">
            <h2 className="font-bold">今天的热点</h2>
            <Link href="/topics" className="text-xs text-brand">
              录入和查看
            </Link>
          </div>
          {d?.topics.map((t) => (
            <Link key={t.id} href={t.tickets.length ? `/tickets/${t.tickets[0].id}` : "/topics"} className="flex items-center justify-between gap-2 border-b border-line py-1.5 text-sm last:border-0 hover:text-brand">
              <span className="min-w-0 truncate">{t.name}</span>
              <span className={`badge ${t.tickets.length ? "bg-paper text-muted" : "bg-brand-soft text-brand"}`}>
                {t.tickets.length ? STEP_LABELS[t.tickets[0].step] : "还没人做"}
                {t.tickets.length > 1 ? ` 等 ${t.tickets.length} 篇` : ""}
              </span>
            </Link>
          ))}
          {d && !d.topics.length && <div className="py-4 text-sm text-muted">今天还没录热点。到「热点」页粘贴今天的考试，一行一个。</div>}
        </section>
      </div>

      <section className="card">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="font-bold">全部选题单</h2>
          <span className="text-xs text-muted">{d ? `${d.tickets.length} 张进行中` : ""}</span>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          {LANES.map((s) => {
            const list = d?.tickets.filter((t) => t.step === s) ?? [];
            return (
              <div key={s} className="min-w-0 rounded-lg bg-paper p-2">
                <div className="mb-2 flex justify-between px-1 text-sm">
                  <span className="font-medium">{STEP_LABELS[s]}</span>
                  <span className="text-muted">{list.length}</span>
                </div>
                <div className="space-y-2">
                  {list.map((t) => (
                    <Link key={t.id} href={`/tickets/${t.id}`} className="block rounded-lg border border-line bg-white p-2 text-xs hover:border-brand">
                      <div className="text-sm font-medium">{t.exam_name}</div>
                      <div className="text-muted">{t.scene}</div>
                      {t.back_step && <div className="text-brand">退回修改</div>}
                      <div className="mt-1 flex flex-wrap justify-between gap-x-2">
                        <span>{t.owner}</span>
                        <Due t={t} />
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
      {open && <NewTicket from={{}} onClose={() => setOpen(false)} />}
    </div>
  );
}

function Todo({ t, title, note, button, warn }: { t: TicketRow; title: string; note: string; button: string; warn?: boolean }) {
  return (
    <Link href={`/tickets/${t.id}`} className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 hover:border-brand ${warn ? "border-brand bg-brand-soft" : "border-line"}`}>
      <div className="min-w-0">
        <div className="font-medium">{title}</div>
        <div className="truncate text-sm">
          <Due t={t} />
          <span className={warn ? "text-brand" : "text-muted"}>　{note}</span>
        </div>
      </div>
      <span className="btn shrink-0">{button}</span>
    </Link>
  );
}

/** 采集指标、退回、待审核、第一次使用等提醒（1.x 首页的内容，压成一行一条） */
function Notices({ me }: { me: Me }) {
  const [keyReady, setKeyReady] = useState(true);
  useEffect(() => {
    api<{ keyReady?: boolean }>("/api/stats").then((s) => setKeyReady(s.keyReady !== false), () => {});
  }, []);
  const isAdmin = me.user.role === "admin";
  const { task } = me;
  const rows: { key: string; href: string; text: string; action: string; hot?: boolean }[] = [];
  if (isAdmin && !keyReady) rows.push({ key: "key", href: "/settings", text: "第一次使用：先填大模型的 API Key", action: "去设置", hot: true });
  if (task.counted && task.workday && task.target > 0 && task.done < task.target) rows.push({ key: "task", href: "/ingest", text: `今日采集 ${task.done}/${task.target}，给选题单找的对标也算`, action: "去采集" });
  for (const r of me.rejected) rows.push({ key: r.id, href: "/ingest", text: `采集的《${r.title}》被退回${r.review_note ? "：" + r.review_note : ""}，不算指标`, action: "重新找一篇", hot: true });
  if (isAdmin && me.pending > 0) rows.push({ key: "pending", href: "/review", text: `${me.pending} 篇采集的爆款等你审核`, action: "去审核" });
  if (isAdmin && me.team && me.team.size > 0 && task.workday && task.target > 0) rows.push({ key: "team", href: "/team", text: `今天团队采集 ${me.team.done}/${me.team.size} 人完成`, action: "团队看板" });
  if (isAdmin && me.team && me.team.members <= 1) rows.push({ key: "members", href: "/team", text: "还没给员工开账号", action: "去添加" });
  if (!rows.length) return null;
  return (
    <div className="divide-y divide-line rounded-xl border border-line bg-white">
      {rows.map((r) => (
        <Link key={r.key} href={r.href} className="flex items-center justify-between gap-3 px-4 py-2 text-sm hover:bg-paper">
          <span className={r.hot ? "text-brand" : ""}>{r.text}</span>
          <span className="shrink-0 text-xs text-brand">{r.action}</span>
        </Link>
      ))}
    </div>
  );
}
