"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import Shell, { Box, None, useKq } from "@/components/kaoqing/Shell";
import { Icon, soft, stale } from "@/components/kaoqing/bits";
import { Err, Wait } from "@/components/wb/ui";

const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

/** 笔试日历：一个月一张，点考试进单份考情 */
function Calendar() {
  const url = useSearchParams();
  const go = useRouter();
  const { d, err, load } = useKq();
  if (!d) return err ? <Err text={err} retry={load} /> : <Wait />;
  const { items, today } = d;
  // 没指定月份时，打开最近一场笔试所在的月份
  const next = items.filter((x) => x.date >= today && x.date).sort((a, b) => a.date.localeCompare(b.date))[0];
  const ask = url.get("m") ?? "";
  const m = /^\d{4}-(0[1-9]|1[0-2])$/.test(ask) ? ask : (next?.date ?? today).slice(0, 7);
  const [y, mo] = [+m.slice(0, 4), +m.slice(5) - 1];
  const lead = (new Date(Date.UTC(y, mo, 1)).getUTCDay() + 6) % 7;
  const total = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((lead + total) / 7) * 7 }, (_, i) => day(y, mo, i - lead + 1));
  const at = (n: number) => go.replace(`/kaoqing/calendar?m=${day(y, mo + n, 1).slice(0, 7)}`, { scroll: false });
  const here = items.filter((x) => x.date.startsWith(m));
  const open = items.filter((x) => !x.date).sort((a, b) => b.updated.localeCompare(a.updated));
  return (
    <Shell d={d} load={load}>
      <div className="kqcal">
        <section className="kqbox">
          <header>
            <h2>
              {y}年{mo + 1}月
            </h2>
            <span className="mut">共 {here.length} 场笔试</span>
            <div className="row">
              <button className="gh sm" aria-label="上个月" onClick={() => at(-1)}>
                <Icon n="left" />
              </button>
              <button className="gh sm" onClick={() => go.replace(`/kaoqing/calendar?m=${today.slice(0, 7)}`, { scroll: false })}>
                本月
              </button>
              <button className="gh sm" aria-label="下个月" onClick={() => at(1)}>
                <Icon n="right" />
              </button>
            </div>
          </header>
          <div className="kqcg">
            {["周一", "周二", "周三", "周四", "周五", "周六", "周日"].map((w) => (
              <b key={w}>{w}</b>
            ))}
            {cells.map((c) => (
              <div key={c} className={`${c.startsWith(m) ? "" : "side"} ${c === today ? "now" : ""}`}>
                <time dateTime={c}>{+c.slice(8)}</time>
                {items
                  .filter((x) => x.date === c)
                  .map((x) => (
                    <Link key={x.id} href={`/kaoqing/${x.id}`} className={c >= today ? "soon" : stale(x, today) ? "late" : ""} title={`${x.name}，${x.region}，${x.type}${soft(x.note) ? `，${soft(x.note)}` : ""}`}>
                      {x.name}
                      {soft(x.note) && <small>{soft(x.note)}</small>}
                    </Link>
                  ))}
              </div>
            ))}
          </div>
          <p className="kqkey">
            <span className="soon">即将笔试</span>
            <span className="late">考后待更新</span>
            <span>已结束</span>
          </p>
        </section>
        <Box title="日期未确定" more={`全部 ${open.length} 项`} href="/kaoqing/list?tab=open">
          {open.length ? (
            <ul className="kqopen">
              {open.map((x) => (
                <li key={x.id}>
                  <Link href={`/kaoqing/${x.id}`}>
                    <b>{x.name}</b>
                    <span>{x.note || "详见正文"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <None title="暂无" />
          )}
        </Box>
      </div>
    </Shell>
  );
}
export default function CalendarPage() {
  return (
    <Suspense fallback={<Wait />}>
      <Calendar />
    </Suspense>
  );
}
