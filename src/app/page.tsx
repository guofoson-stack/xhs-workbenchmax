"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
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
/** 热点后面的状态色，和看板的六列对应 */
const TONE: Partial<Record<Step, string>> = { review: "tag-info", publish: "tag-ok", done: "tag-mute" };
const GO: Partial<Record<Step, string>> = { benchmark: "去找对标", cover: "去做封面", inner: "去做次图", copy: "去写文案", publish: "去发布" };

const Due = ({ t }: { t: TicketRow }) => <span className={isLate(t.due_at) ? "font-medium text-brand" : "text-muted"}>{isLate(t.due_at) ? "超时 " : ""}{fmtDue(t.due_at)}</span>;

export default function TodayPage() {
  const me = useMe();
  const [d, setD] = useState<Today | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(false);

  const load = useCallback(() => api<Today>("/api/today").then((j) => (setD(j), setErr("")), (e) => setErr(e.message)), []);
  useEffect(() => {
    load();
    const t = setInterval(load, 60_000); // 看板常开着，每分钟刷新一次
    return () => clearInterval(t);
  }, [load]);

  const isAdmin = me?.user.role === "admin";
  const mine = d?.tickets.filter((t) => t.owner_id === me?.user.id && t.step !== "review") ?? [];
  const review = isAdmin ? (d?.tickets.filter((t) => t.step === "review") ?? []) : [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="h1">今日</h1>
        <button className="btn" onClick={() => setOpen(true)}>
          新建选题单
        </button>
      </div>
      {err && <div className="card text-sm text-brand">{err}</div>}
      {me && <Notices me={me} />}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(320px,26%)]">
        <section className="card">
          <div className="head pb-3">
            <h2>轮到我做的</h2>
            <span>按截止时间排</span>
          </div>
          {review.map((t, i) => (
            <Todo key={t.id} t={t} first={i === 0} title={`${t.exam_name}：等你审核`} note={`${t.owner ?? "没有负责人"}做的，《${t.title}》`} button="去审核" />
          ))}
          {mine.map((t, i) => (
            <Todo
              key={t.id}
              t={t}
              first={i === 0 && !review.length}
              title={`${t.exam_name}：${STEP_LABELS[t.step]}`}
              note={t.back_step ? `被退回：${t.review_note ?? ""}` : (t.title ?? t.scene ?? "")}
              warn={!!t.back_step}
              button={GO[t.step] ?? "打开"}
            />
          ))}
          {d?.recap.map((r) => (
            <Link key={r.id} href="/recap" className="flex items-center justify-between gap-3 border-t border-line py-3 hover:text-brand">
              <div className="min-w-0">
                <div className="text-[15px] font-bold">{r.exam_name}：回填数据</div>
                <div className="truncate text-[13px] text-muted">《{r.title}》{r.published_at.slice(5, 10)} 发布，看看赞藏多少</div>
              </div>
              <span className="btn-ghost shrink-0">去回填</span>
            </Link>
          ))}
          {d && !mine.length && !review.length && !d.recap.length && <Start hasTopics={d.topics.length > 0} />}
          {!d && !err && <div className="border-t border-line pt-3 text-sm text-muted">加载中…</div>}
        </section>

        <section className="card">
          <div className="head pb-3">
            <h2>今天的热点</h2>
            {!!d?.topics.length && <span>{d.topics.length} 个</span>}
          </div>
          {d?.topics.map((t) => (
            <Link key={t.id} href={t.tickets.length ? `/tickets/${t.tickets[0].id}` : "/topics"} className="flex items-center justify-between gap-2 border-t border-line py-2.5 text-sm hover:text-brand">
              <span className="min-w-0 truncate">{t.name}</span>
              <span className={`tag ${t.tickets.length ? (TONE[t.tickets[0].step] ?? "tag-warn") : "tag-hot"}`}>
                {t.tickets.length ? STEP_LABELS[t.tickets[0].step] : "还没人做"}
                {t.tickets.length > 1 ? ` 等 ${t.tickets.length} 篇` : ""}
              </span>
            </Link>
          ))}
          {d && !d.topics.length ? (
            <AddTopics onAdded={load} />
          ) : (
            <Link href="/topics" className="btn-ghost mt-1 w-full">
              查看全部热点
            </Link>
          )}
        </section>
      </div>

      <section className="space-y-3">
        <div className="head">
          <h2>全部选题单</h2>
          <span>每张单子走到哪一步，一眼看清{d ? `。${d.tickets.length} 张进行中` : ""}</span>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          {LANES.map((s) => {
            const list = d?.tickets.filter((t) => t.step === s) ?? [];
            return (
              <div key={s} className="min-h-40 min-w-0 rounded-[10px] bg-lane p-3">
                <div className="mb-2.5 flex justify-between text-sm">
                  <span className="font-bold">{STEP_LABELS[s]}</span>
                  <span className="text-muted">{list.length}</span>
                </div>
                <div className="space-y-2">
                  {list.map((t) => (
                    <Link key={t.id} href={`/tickets/${t.id}`} className="block space-y-1.5 rounded-lg border border-line bg-white p-3 text-xs hover:border-brand">
                      <div className="text-sm font-bold">{t.exam_name}</div>
                      <div className="text-[13px] text-muted">{t.scene}</div>
                      {t.back_step && <div className="text-[13px] text-brand">退回修改{t.review_note ? `：${t.review_note}` : ""}</div>}
                      <div className="flex text-muted flex-wrap justify-between gap-x-2">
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

function Todo({ t, title, note, button, warn, first }: { t: TicketRow; title: string; note: string; button: string; warn?: boolean; first?: boolean }) {
  return (
    <Link href={`/tickets/${t.id}`} className="flex items-center justify-between gap-3 border-t border-line py-3 hover:text-brand">
      <div className="min-w-0">
        <div className="text-[15px] font-bold">{title}</div>
        <div className="truncate text-[13px]">
          <Due t={t} />
          <span className={warn ? "text-brand" : "text-muted"}>　{note}</span>
        </div>
      </div>
      <span className={`${first ? "btn" : "btn-ghost"} shrink-0`}>{button}</span>
    </Link>
  );
}

const FLOW = [
  ["录热点", "把今天的考试贴进来"],
  ["找对标", "从爆款库挑一篇，或去小红书采"],
  ["做封面", "写好 3 组文案，拿去稿定做图"],
  ["做次图", "从资料包和共性内容里挑页"],
  ["写标题正文", "按封面、次图和考情写初稿"],
  ["审核发布", "管理员看整篇，通过后手动发"],
];

/** 手上没单子时，告诉人整条流程怎么走 */
function Start({ hasTopics }: { hasTopics: boolean }) {
  return (
    <div className="space-y-4 border-t border-line pt-4">
      <p className="text-sm">{hasTopics ? "手上没有要做的。从今天的热点里挑一个「还没人做」的，建一张选题单。" : "手上没有要做的。先在右边贴上今天的考试，再给它建选题单。"}</p>
      <ol className="grid gap-x-3 gap-y-4 sm:grid-cols-3 xl:grid-cols-6">
        {FLOW.map(([name, note], i) => (
          <li key={name} className="border-t-[3px] border-line pt-2">
            <div className="text-sm font-bold">
              {i + 1} {name}
            </div>
            <div className="text-[13px] text-muted">{note}</div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** 今天还没录热点时，直接在首页贴 */
function AddTopics({ onAdded }: { onAdded: () => void }) {
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function add() {
    setBusy(true);
    try {
      await api("/api/topics", { json: { text } });
      onAdded();
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }
  return (
    <div className="space-y-2">
      <label className="block">
        <span className="label">一行一个考试，可以从表格里整列粘贴</span>
        <textarea className="input h-28" value={text} onChange={(e) => setText(e.target.value)} placeholder={"四川省事业单位\n国企通用"} />
      </label>
      {err && <p className="text-sm text-brand">{err}</p>}
      <button className="btn w-full" disabled={busy || !text.trim()} onClick={add}>
        加入今天的热点
      </button>
    </div>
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
    <div className="divide-y divide-line rounded-[10px] border border-line bg-white">
      {rows.map((r) => (
        <Link key={r.key} href={r.href} className="flex items-center justify-between gap-3 px-4 py-2 text-sm hover:bg-paper">
          <span className={r.hot ? "text-brand" : ""}>{r.text}</span>
          <span className="shrink-0 text-xs text-brand">{r.action}</span>
        </Link>
      ))}
    </div>
  );
}
