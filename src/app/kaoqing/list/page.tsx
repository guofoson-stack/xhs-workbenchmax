"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import Shell, { None, useKq } from "@/components/kaoqing/Shell";
import { ExamDay, Icon, Where, days, stale } from "@/components/kaoqing/bits";
import { Err, Wait } from "@/components/wb/ui";
import type { KqItem } from "@/lib/kaoqingTypes";

const TABS = [
  ["all", "全部"],
  ["soon", "即将笔试"],
  ["open", "日期未确定"],
  ["done", "笔试已结束"],
  ["stale", "考后待更新"],
] as const;
/** 笔试时间：7、30 是从今天起几天内，其他是某个月 */
const inTime = (x: KqItem, when: string, today: string) => {
  if (!when) return true;
  if (!x.date) return false;
  if (when.includes("-")) return x.date.startsWith(when);
  const n = days(x.date, today);
  return n >= 0 && n <= +when;
};
const monthName = (m: string) => `${m.slice(0, 4)}年${+m.slice(5)}月`;
const whenName = (w: string) => (w.includes("-") ? `${monthName(w)}笔试` : `${w} 日内笔试`);

/** 考试列表。筛选都写在网址里：别的页面能直接点进来，返回时还在 */
function List() {
  const url = useSearchParams();
  const go = useRouter();
  const get = (k: string) => url.get(k) ?? "";
  const [region, type, when, ask] = [get("region"), get("type"), get("when"), get("q")];
  const tab = get("tab") || "all";
  const set = (p: Record<string, string>) => {
    const n = new URLSearchParams(url);
    for (const [k, v] of Object.entries(p)) if (v) n.set(k, v); else n.delete(k);
    go.replace(`/kaoqing/list${n.size ? `?${n}` : ""}`, { scroll: false });
  };
  const [q, setQ] = useState(ask);
  useEffect(() => {
    if (q.trim() === ask) return;
    const t = setTimeout(() => set({ q: q.trim() }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  // 单份考情页的“考试列表”要能回到这次的筛选
  useEffect(() => {
    try {
      sessionStorage.setItem("kq-list", url.size ? `?${url}` : "");
    } catch {}
  }, [url]);
  const { d, err, load } = useKq(ask);
  const by = useMemo(() => {
    const today = d?.today ?? "";
    const all = (d?.items ?? []).filter((x) => (!region || x.region === region) && (!type || x.type === type) && inTime(x, when, today));
    all.sort((a, b) => b.updated.localeCompare(a.updated) || a.name.localeCompare(b.name, "zh"));
    const soon = all.filter((x) => x.date && x.date >= today).sort((a, b) => a.date.localeCompare(b.date));
    const open = all.filter((x) => !x.date);
    const done = all.filter((x) => x.date && x.date < today).sort((a, b) => b.date.localeCompare(a.date));
    // 快要笔试的在最前，没定日期的在中间，考完的在最后
    return { all: [...soon, ...open, ...done], soon, open, done, stale: done.filter((x) => stale(x, today)) };
  }, [d, region, type, when]);
  if (!d) return err ? <Err text={err} retry={load} /> : <Wait />;
  const list = by[tab as keyof typeof by] ?? by.all;
  const count = (k: "region" | "type") => {
    const m = new Map<string, number>();
    for (const x of d.items) m.set(x[k], (m.get(x[k]) ?? 0) + 1);
    const now = get(k);
    if (now && !m.has(now)) m.set(now, 0);
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  const months = [...new Set([...d.items.map((x) => x.date.slice(0, 7)), when.includes("-") ? when : ""].filter(Boolean))].sort().reverse();
  const on = ([["q", ask && `搜索“${ask}”`], ["region", region], ["type", type], ["when", when && whenName(when)]] as const).filter(([, v]) => v);
  const drop = (k: string) => {
    if (k === "q") setQ("");
    set({ [k]: "" });
  };
  const reset = () => {
    setQ("");
    set({ q: "", region: "", type: "", when: "" });
  };
  return (
    <Shell d={d} load={load}>
      <section className="kqbox">
        <div className="kqtabs" role="group" aria-label="笔试状态">
          {TABS.map(([k, n]) => (
            <button key={k} aria-pressed={tab === k} onClick={() => set({ tab: k === "all" ? "" : k })}>
              {n}
              <span>{by[k].length}</span>
            </button>
          ))}
        </div>
        <div className="kqbar">
          <label className="kqq">
            <Icon n="find" />
            <input id="kq-q" type="search" value={q} placeholder="搜索考试名称、科目、题型或正文" aria-label="搜索考情" onChange={(e) => setQ(e.target.value)} />
          </label>
          <select id="kq-region" aria-label="地区" value={region} onChange={(e) => set({ region: e.target.value })}>
            <option value="">全部地区</option>
            {count("region").map(([k, n]) => (
              <option key={k} value={k}>
                {k}（{n}）
              </option>
            ))}
          </select>
          <select id="kq-type" aria-label="考试类型" value={type} onChange={(e) => set({ type: e.target.value })}>
            <option value="">全部类型</option>
            {count("type").map(([k, n]) => (
              <option key={k} value={k}>
                {k}（{n}）
              </option>
            ))}
          </select>
          <select id="kq-when" aria-label="笔试时间" value={when} onChange={(e) => set({ when: e.target.value })}>
            <option value="">全部笔试时间</option>
            <option value="7">7 日内</option>
            <option value="30">30 日内</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {monthName(m)}
              </option>
            ))}
          </select>
        </div>
        {!!on.length && (
          <div className="kqon">
            当前筛选
            {on.map(([k, v]) => (
              <button key={k} aria-label={`取消筛选：${v}`} onClick={() => drop(k)}>
                {v}
                <Icon n="off" />
              </button>
            ))}
            <button className="lk" onClick={reset}>
              清除全部
            </button>
          </div>
        )}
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
                    <Where x={x} />
                  </td>
                  <td className="tm">
                    <ExamDay x={x} today={d.today} />
                  </td>
                  {x.hit ? (
                    <td className="tx" colSpan={2} data-k="正文匹配">
                      <span>…{x.hit}…</span>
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
          <None title="暂无符合条件的考试">
            {!!on.length && (
              <button className="gh sm" onClick={reset}>
                清除筛选条件
              </button>
            )}
          </None>
        )}
        {!!list.length && <p className="kqft">共 {list.length} 项考试</p>}
      </section>
    </Shell>
  );
}
export default function ListPage() {
  return (
    <Suspense fallback={<Wait />}>
      <List />
    </Suspense>
  );
}
