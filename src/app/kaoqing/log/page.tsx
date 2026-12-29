"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import Shell, { None, useKq } from "@/components/kaoqing/Shell";
import { ExamDay, Icon, Where } from "@/components/kaoqing/bits";
import { Err, Wait } from "@/components/wb/ui";
import type { KqItem } from "@/lib/kaoqingTypes";

const week = (d: string) => "周" + "日一二三四五六"[new Date(d).getUTCDay()];
const cn = (d: string) => `${+d.slice(5, 7)}月${+d.slice(8)}日`;
const back = (d: string, n: number) => new Date(Date.parse(d) - n * 86400000).toISOString().slice(0, 10);

/** 录入记录：每天录入和更新了哪些考试 */
function Log() {
  const url = useSearchParams();
  const go = useRouter();
  const { d, err, load } = useKq();
  if (!d) return err ? <Err text={err} retry={load} /> : <Wait />;
  const { items, today } = d;
  const [on, m] = [url.get("d") ?? "", url.get("m") ?? ""];
  const at = new Map<string, { add: KqItem[]; up: KqItem[] }>();
  const put = (day: string, k: "add" | "up", x: KqItem) => {
    if (!day) return;
    if (!at.has(day)) at.set(day, { add: [], up: [] });
    at.get(day)![k].push(x);
  };
  for (const x of items) {
    put(x.added, "add", x);
    if (x.updated > x.added) put(x.updated, "up", x);
  }
  const all = [...at].sort((a, b) => b[0].localeCompare(a[0]));
  const show = all.filter(([day]) => (on ? day === on : !m || day.startsWith(m)));
  const months = [...new Set(items.map((x) => x.added.slice(0, 7)).filter(Boolean))].sort().reverse();
  const bars = Array.from({ length: 30 }, (_, i) => back(today, 29 - i)).map((day) => [day, at.get(day)?.add.length ?? 0] as const);
  const top = Math.max(1, ...bars.map(([, n]) => n));
  const best = bars.findLast(([, n]) => n === top)?.[0];
  const to = (q: string) => go.replace(`/kaoqing/log${q}`, { scroll: false });
  const nums = [
    ["今日录入", at.get(today)?.add.length ?? 0],
    ["今日更新", at.get(today)?.up.length ?? 0],
    ["本月录入", items.filter((x) => x.added.startsWith(today.slice(0, 7))).length],
    ["累计录入", items.length],
  ] as const;
  return (
    <Shell d={d} load={load}>
      <section className="kqbox kqst30">
        <dl>
          {nums.map(([k, n]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{n}</dd>
            </div>
          ))}
        </dl>
        <figure>
          <figcaption>近 30 日录入数量</figcaption>
          <div className="kqch">
            {bars.map(([day, n]) => (
              <button key={day} disabled={!n} aria-pressed={on === day} aria-label={`${cn(day)}，录入 ${n} 项`} onClick={() => to(on === day ? "" : `?d=${day}`)}>
                <span className="tip" style={{ bottom: (n / top) * 72 + 6 }}>
                  {cn(day)}　{n} 项
                </span>
                {day === best && !!n && <b>{n}</b>}
                <i style={{ height: `${(n / top) * 72}px` }} />
              </button>
            ))}
          </div>
          <p>
            {[29, 20, 10, 0].map((n) => (
              <span key={n}>{n ? cn(back(today, n)) : "今日"}</span>
            ))}
          </p>
        </figure>
      </section>
      <section className="kqbox">
        <div className="kqtabs" role="group" aria-label="月份">
          <button aria-pressed={!on && !m} onClick={() => to("")}>
            全部<span>{items.length}</span>
          </button>
          {months.map((k) => (
            <button key={k} aria-pressed={!on && m === k} onClick={() => to(`?m=${k}`)}>
              {k.slice(0, 4)}年{+k.slice(5)}月<span>{items.filter((x) => x.added.startsWith(k)).length}</span>
            </button>
          ))}
        </div>
        {on && (
          <div className="kqon first">
            当前日期
            <button aria-label="取消日期筛选" onClick={() => to("")}>
              {on === today ? `今日（${cn(on)}）` : cn(on)}
              <Icon n="off" />
            </button>
          </div>
        )}
        {show.map(([day, { add, up }]) => (
          <div key={day} className="kqday">
            <h2>
              {cn(day)}
              <small>
                {day === today ? "今日" : week(day)}
                <br />
                录入 {add.length} 项{!!up.length && `，更新 ${up.length} 项`}
              </small>
            </h2>
            <ul>
              {[...add.map((x) => ["录入", x] as const), ...up.map((x) => ["更新", x] as const)].map(([k, x]) => (
                <li key={k + x.id}>
                  <Link href={`/kaoqing/${x.id}`}>
                    <i className={k === "更新" ? "up" : ""}>{k}</i>
                    <span className="nm">
                      <b>{x.name}</b>
                      <Where x={x} />
                    </span>
                    <span className="tx">{x.what}</span>
                    <span className="tm">
                      <ExamDay x={x} today={today} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {!show.length && (
          <None title={on === today ? "今日暂无录入" : "暂无录入记录"}>
            {all[0] && (
              <button className="gh sm" onClick={() => to(`?d=${all[0][0]}`)}>
                查看最近一次（{cn(all[0][0])}）
              </button>
            )}
          </None>
        )}
      </section>
    </Shell>
  );
}
export default function LogPage() {
  return (
    <Suspense fallback={<Wait />}>
      <Log />
    </Suspense>
  );
}
