import type { KqDoc, KqItem } from "@/lib/kaoqingTypes";

const D = {
  sync: "M20 11a8 8 0 0 0-14.3-4M4 4v4h4M4 13a8 8 0 0 0 14.3 4M20 20v-4h-4",
  add: "M12 5v14M5 12h14",
  month: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2",
  edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  go: "M5 12h14M13 6l6 6-6 6",
  left: "M15 6l-6 6 6 6",
  right: "M9 6l6 6-6 6",
  off: "M6 6l12 12M18 6L6 18",
  find: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4",
};
export const Icon = ({ n }: { n: keyof typeof D }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={D[n]} />
  </svg>
);

/** 题型、题量、分值。这一场没有题量或分值的，那一列就不显示 */
export function Paper({ x }: { x: KqDoc }) {
  return x.paper.map((t, i) => {
    const cols = [0, 1, 2].filter((c) => !c || t.rows.some((r) => r[c]));
    return (
      <div key={i} className="kqpp">
        {t.title && <p>{t.title}</p>}
        <table>
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c}>{["题型", "题量", "分值"][c]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.rows.map((r, j) => (
              <tr key={j}>
                {cols.map((c) => (
                  <td key={c}>{r[c] || "—"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  });
}

/** 考完了，档案还停在考试前，等着补这一场的考生回忆 */
export const stale = (x: Pick<KqItem, "date" | "updated">, today: string) => !!x.date && x.date < today && x.updated < x.date;

export const days = (date: string, today: string) => Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
/** 暂定、预计这类说明，写在日期旁边 */
export const soft = (note: string) => note.match(/^(暂定|预计|拟定|初定|考生帖推断)/)?.[0].replace("考生帖", "") ?? "";
/** 日历样子的小日期 */
export const Leaf = ({ date }: { date: string }) => (
  <span className="kqlf" aria-hidden>
    <i>{+date.slice(5, 7)}月</i>
    <b>{+date.slice(8)}</b>
  </span>
);
export const Where = ({ x }: { x: { region: string; type: string } }) => (
  <span className="kqwh">
    {x.region}
    <i />
    {x.type}
  </span>
);

/** 笔试日期和状态。日期是暂定、预计的要写出来，不能让人当成定了 */
export function ExamDay({ x, today, bare }: { x: Pick<KqItem, "date" | "note" | "was" | "updated">; today: string; bare?: boolean }) {
  // 改过日期的，两周内标出来
  const moved = x.was && Date.parse(today) - Date.parse(x.was.at) < 14 * 86400000 && (
    <span className="kqmv">{!x.was.date ? "时间新公布" : x.date ? `时间调整，原定 ${x.was.date}` : `原定 ${x.was.date}，现待定`}</span>
  );
  if (!x.date)
    return (
      <>
        <span className="kqnt">{x.note || "详见正文"}</span>
        {moved}
      </>
    );
  const n = days(x.date, today);
  const s = soft(x.note);
  return (
    <>
      <b>
        {x.date}
        {s && <small>（{s}）</small>}
      </b>
      {!bare && <span className={`kqst ${n < 0 ? "" : n <= 14 ? "near" : "far"}`}>{n < 0 ? "已结束" : n ? `距笔试 ${n} 天` : "今日笔试"}</span>}
      {stale(x, today) && <span className="kqmv">考后待更新</span>}
      {moved}
    </>
  );
}
