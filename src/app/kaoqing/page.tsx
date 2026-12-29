"use client";
import Link from "next/link";
import Shell, { Box, None, useKq } from "@/components/kaoqing/Shell";
import { Icon, Leaf, Where, days, soft, stale } from "@/components/kaoqing/bits";
import { Err, Wait } from "@/components/wb/ui";

/** 考情雷达总览：几个数、近期笔试、最近录入、考后要补的、类型分布 */
export default function RadarHome() {
  const { d, err, load } = useKq();
  if (!d) return err ? <Err text={err} retry={load} /> : <Wait />;
  const { items, today } = d;
  const month = today.slice(0, 7);
  const soon = items.filter((x) => x.date && x.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const late = items.filter((x) => stale(x, today)).sort((a, b) => b.date.localeCompare(a.date));
  const fresh = [...items].sort((a, b) => b.added.localeCompare(a.added) || a.name.localeCompare(b.name, "zh"));
  const added = items.filter((x) => x.added === today).length;
  const updated = items.filter((x) => x.updated === today && x.added < today).length;
  const within = (n: number) => soon.filter((x) => days(x.date, today) <= n).length;
  const types = [...items.reduce((m, x) => m.set(x.type, (m.get(x.type) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  const cards = [
    ["add", "今日录入", added, `今日更新 ${updated} 项`, `/kaoqing/log?d=${today}`],
    ["month", "本月录入", items.filter((x) => x.added.startsWith(month)).length, `累计录入 ${items.length} 项`, `/kaoqing/log?m=${month}`],
    ["clock", "7 日内笔试", within(7), `30 日内 ${within(30)} 项`, "/kaoqing/list?when=7"],
    ["edit", "考后待更新", late.length, "笔试已结束，待补充考生回忆", "/kaoqing/list?tab=stale"],
  ] as const;
  return (
    <Shell d={d} load={load}>
      <div className="kqnum">
        {cards.map(([i, k, n, more, to]) => (
          <Link key={k} href={to} className={`c-${i}`}>
            <span>
              <i>
                <Icon n={i} />
              </i>
              {k}
            </span>
            <b>{n}</b>
            <small>{more}</small>
            <em>
              <Icon n="go" />
            </em>
          </Link>
        ))}
      </div>
      <div className="kqgrid">
        <Box title="近期笔试" more={`全部 ${soon.length} 项`} href="/kaoqing/list?tab=soon">
          {soon.length ? (
            <ul className="kqsoon">
              {soon.slice(0, 6).map((x) => {
                const n = days(x.date, today);
                return (
                  <li key={x.id}>
                    <Link href={`/kaoqing/${x.id}`}>
                      <Leaf date={x.date} />
                      <span className="nm">
                        <b>{x.name}</b>
                        <Where x={x} />
                      </span>
                      <span className="tx">{x.what}</span>
                      <span className={`kqcd ${n <= 14 ? "near" : ""}`}>
                        {n ? (
                          <>
                            <b>{n}</b> 天后
                          </>
                        ) : (
                          <b>今日</b>
                        )}
                        {soft(x.note) && <small>{soft(x.note)}</small>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <None title="暂无已确定日期的笔试" />
          )}
        </Box>
        <Box title="最近录入" more="录入记录" href="/kaoqing/log">
          <ul className="kqrow">
            {fresh.slice(0, 8).map((x) => (
              <li key={x.id}>
                <Link href={`/kaoqing/${x.id}`}>
                  <span>{x.name}</span>
                  <time>{x.added === today ? "今日" : x.added.slice(5)}</time>
                </Link>
              </li>
            ))}
          </ul>
        </Box>
        <Box title="考后待更新" more={`全部 ${late.length} 项`} href="/kaoqing/list?tab=stale">
          {late.length ? (
            <table className="kqlate">
              <thead>
                <tr>
                  <th>考试名称</th>
                  <th>笔试日期</th>
                  <th>最近更新</th>
                  <th>考后天数</th>
                </tr>
              </thead>
              <tbody>
                {late.slice(0, 6).map((x) => (
                  <tr key={x.id}>
                    <td>
                      <Link href={`/kaoqing/${x.id}`}>{x.name}</Link>
                    </td>
                    <td>{x.date}</td>
                    <td>{x.updated}</td>
                    <td>{-days(x.date, today)} 天</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <None title="暂无待更新的考试" />
          )}
        </Box>
        <Box title="考试类型" more="考试列表" href="/kaoqing/list">
          <ul className="kqbars">
            {types.map(([k, n]) => (
              <li key={k}>
                <Link href={`/kaoqing/list?type=${encodeURIComponent(k)}`} title={`${k}：${n} 项`}>
                  <span>{k}</span>
                  <i>
                    <u style={{ width: `${(n / types[0][1]) * 100}%` }} />
                  </i>
                  <b>{n}</b>
                </Link>
              </li>
            ))}
          </ul>
        </Box>
      </div>
    </Shell>
  );
}
