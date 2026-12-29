"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useMe } from "@/components/useMe";
import { ExamDay, Icon, stale } from "@/components/kaoqing/bits";
import { Err, Wait, toast, useAct, useLoad } from "@/components/wb/ui";
import { api } from "@/lib/api";
import type { KqItem, KqStat, KqState } from "@/lib/kaoqingTypes";

const KEEP = "wb_radar3";
const NONE = { region: "", type: "", when: "", log: "", tab: "all" };
const TABS = [
  ["all", "全部"],
  ["soon", "即将笔试"],
  ["open", "日期未确定"],
  ["done", "笔试已结束"],
  ["stale", "考后待更新"],
] as const;
/** 录入情况，点顶上的数字就按它筛 */
const LOG: Record<string, [string, (x: KqItem, today: string) => boolean]> = {
  today: ["今日录入", (x, t) => x.added === t],
  update: ["今日更新", (x, t) => x.updated === t && x.added < t],
  month: ["本月录入", (x, t) => x.added.slice(0, 7) === t.slice(0, 7)],
};
/** 笔试时间：7、30 是从今天起几天内，其他是某个月 */
const inTime = (x: KqItem, when: string, today: string) => {
  if (!when) return true;
  if (!x.date) return false;
  if (when.includes("-")) return x.date.startsWith(when);
  const n = (Date.parse(x.date) - Date.parse(today)) / 86400000;
  return n >= 0 && n <= +when;
};

/** 考情雷达：每天研究的考试，研究完自动到这里 */
export default function RadarPage() {
  const [q, setQ] = useState("");
  const [ask, setAsk] = useState("");
  const [f, setF] = useState(NONE);
  const [more, setMore] = useState(false);
  const [sift, setSift] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setAsk(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  // 看完一份回来，筛选还在
  useEffect(() => {
    try {
      const o = JSON.parse(sessionStorage.getItem(KEEP) ?? "null");
      if (o) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setQ(o.q);
        setAsk(o.q);
        setF(o.f);
      }
    } catch {}
  }, []);
  const pick = (p: Partial<typeof f>) => setF({ ...f, ...p });
  useEffect(() => {
    try {
      sessionStorage.setItem(KEEP, JSON.stringify({ q, f }));
    } catch {}
  }, [q, f]);
  const { d, err, load } = useLoad<{ items: KqItem[]; stat: KqStat; state: KqState; today: string }>(`/api/kaoqing?q=${encodeURIComponent(ask)}`);
  const [act, busy] = useAct();
  const admin = useMe()?.user.role === "admin";
  const count = (k: "region" | "type") => {
    const m = new Map<string, number>();
    for (const x of d?.items ?? []) m.set(x[k], (m.get(x[k]) ?? 0) + 1);
    if (f[k] && !m.has(f[k])) m.set(f[k], 0);
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  const by = useMemo(() => {
    const today = d?.today ?? "";
    const all = (d?.items ?? []).filter((x) => (!f.region || x.region === f.region) && (!f.type || x.type === f.type) && inTime(x, f.when, today) && (!f.log || LOG[f.log][1](x, today)));
    all.sort((a, b) => b.updated.localeCompare(a.updated) || a.name.localeCompare(b.name, "zh"));
    const soon = all.filter((x) => x.date && x.date >= today).sort((a, b) => a.date.localeCompare(b.date));
    const open = all.filter((x) => !x.date);
    const done = all.filter((x) => x.date && x.date < today).sort((a, b) => b.date.localeCompare(a.date));
    return {
      // 快要笔试的在最前，没定日期的在中间，考完的在最后
      all: [...soon, ...open, ...done],
      soon,
      open,
      stale: all.filter((x) => stale(x, today)).sort((a, b) => b.date.localeCompare(a.date)),
      done,
    };
  }, [d, f.region, f.type, f.when, f.log]);
  if (!d) return err ? <Err text={err} retry={load} /> : <Wait />;
  const list = by[f.tab as keyof typeof by] ?? by.all;
  const sifted = !!(ask || f.region || f.type || f.when || f.log);
  const months = [...new Set(d.items.map((x) => x.date.slice(0, 7)).filter(Boolean))].sort().reverse();
  const s = d.stat;
  const cards = [
    ["今日录入", s.added.length, s.added.length || !s.last ? `累计 ${s.total} 项` : `最近录入 ${s.last}`, { log: "today" }],
    ["今日更新", s.updated.length, "已录入考试的内容更新", { log: "update" }],
    ["本月录入", s.month, `${+d.today.slice(5, 7)} 月累计`, { log: "month" }],
    ["7 日内笔试", s.week, `30 日内 ${s.next30} 项`, { when: "7" }],
  ] as const;
  // 今天还没有录入和更新，就列最近一次录入的
  const calm = !s.added.length && !s.updated.length;
  const news = calm ? s.recent.map((x) => ["录入", x] as const) : [...s.added.map((x) => ["录入", x] as const), ...s.updated.map((x) => ["更新", x] as const)];
  const reset = () => (setQ(""), setAsk(""), setF({ ...NONE, tab: f.tab }));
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
      <div className="hd kqhd">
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
      {(d.state.err || !d.state.ready) && <p className="warn">{d.state.err || (admin ? "尚未配置数据源，请在“设置”中填写访问令牌。" : "尚未配置数据源，请联系管理员。")}</p>}
      <div className="kqnum">
        {cards.map(([k, n, more, to]) => {
          const on = "log" in to ? f.log === to.log : f.when === to.when;
          return (
            <button key={k} aria-pressed={on} onClick={() => setF({ ...NONE, ...(on ? {} : to) })}>
              <span>{k}</span>
              <b>{n}</b>
              <small>{more}</small>
            </button>
          );
        })}
      </div>
      {!!news.length && (
        <div className="kqnews">
          <b>{calm ? `最近录入 ${s.last.slice(5)}` : "今日动态"}</b>
          <p>
            {news.slice(0, more ? 99 : 3).map(([k, x]) => (
              <Link key={x.id} href={`/kaoqing/${x.id}`}>
                {!calm && <i>{k}</i>}
                {x.name}
              </Link>
            ))}
            {news.length > 3 && (
              <button className="lk" aria-expanded={more} onClick={() => setMore(!more)}>
                {more ? "收起" : `查看全部 ${news.length} 项`}
              </button>
            )}
          </p>
        </div>
      )}
      <section className="kqbox">
        <div className="kqtabs" role="group" aria-label="笔试状态">
          {TABS.map(([k, n]) => (
            <button key={k} aria-pressed={f.tab === k} onClick={() => pick({ tab: k })}>
              {n}
              <span>{by[k].length}</span>
            </button>
          ))}
        </div>
        <div className={`kqbar ${sift ? "open" : ""}`}>
          <label className="kqq">
            <Icon n="find" />
            <input id="kq-q" type="search" value={q} placeholder="搜索考试名称、科目、题型或正文" aria-label="搜索考情" onChange={(e) => setQ(e.target.value)} />
          </label>
          <button className="gh kqsf" aria-expanded={sift} onClick={() => setSift(!sift)}>
            筛选{[f.region, f.type, f.when, f.log].filter(Boolean).length ? `（${[f.region, f.type, f.when, f.log].filter(Boolean).length}）` : ""}
          </button>
          <select id="kq-region" aria-label="地区" value={f.region} onChange={(e) => pick({ region: e.target.value })}>
            <option value="">全部地区</option>
            {count("region").map(([k, n]) => (
              <option key={k} value={k}>
                {k}（{n}）
              </option>
            ))}
          </select>
          <select id="kq-type" aria-label="考试类型" value={f.type} onChange={(e) => pick({ type: e.target.value })}>
            <option value="">全部类型</option>
            {count("type").map(([k, n]) => (
              <option key={k} value={k}>
                {k}（{n}）
              </option>
            ))}
          </select>
          <select id="kq-when" aria-label="笔试时间" value={f.when} onChange={(e) => pick({ when: e.target.value })}>
            <option value="">笔试时间</option>
            <option value="7">7 日内</option>
            <option value="30">30 日内</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {m.slice(0, 4)}年{+m.slice(5)}月
              </option>
            ))}
          </select>
          <select id="kq-log" aria-label="录入时间" value={f.log} onChange={(e) => pick({ log: e.target.value })}>
            <option value="">录入时间</option>
            {Object.entries(LOG).map(([k, [n]]) => (
              <option key={k} value={k}>
                {n}
              </option>
            ))}
          </select>
          {sifted && (
            <button className="lk" onClick={reset}>
              重置
            </button>
          )}
        </div>
        {list.length ? (
          <table className="kqs">
            <thead>
              <tr>
                <th>考试名称</th>
                <th>笔试时间</th>
                <th>考试内容</th>
                <th>题型题量</th>
                <th>录入日期</th>
              </tr>
            </thead>
            <tbody>
              {list.map((x) => (
                <tr key={x.id}>
                  <td className="nm">
                    <Link href={`/kaoqing/${x.id}`}>{x.name}</Link>
                    <span>
                      {x.region}
                      <i />
                      {x.type}
                    </span>
                  </td>
                  <td className="tm">
                    <ExamDay x={x} today={d.today} />
                  </td>
                  {x.hit ? (
                    <td className="tx" colSpan={2} data-k="正文匹配">
                      …{x.hit}…
                    </td>
                  ) : (
                    <>
                      <td className="tx" data-k="考试内容">
                        <span title={x.what}>{x.what}</span>
                      </td>
                      <td className="tx" data-k="题型题量">
                        <span title={x.form}>{x.form}</span>
                      </td>
                    </>
                  )}
                  <td className="up">
                    {x.added}
                    {x.updated > x.added && <span>更新 {x.updated}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="kqno">
            <b>暂无数据</b>
            <p className="mut">{sifted ? "没有符合当前条件的考试，请调整筛选条件。" : "当前分类下没有考试。"}</p>
            {sifted && (
              <button className="gh sm" onClick={reset}>
                重置筛选条件
              </button>
            )}
          </div>
        )}
        {!!list.length && <p className="kqft">共 {list.length} 项考试</p>}
      </section>
    </>
  );
}
