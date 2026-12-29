import type { KqDoc, KqItem } from "@/lib/kaoqingTypes";

const D = {
  sync: "M20 11a8 8 0 0 0-14.3-4M4 4v4h4M4 13a8 8 0 0 0 14.3 4M20 20v-4h-4",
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

/** 笔试日期和状态。日期是暂定、预计的要写出来，不能让人当成定了 */
export function ExamDay({ x, today }: { x: Pick<KqItem, "date" | "note" | "was" | "updated">; today: string }) {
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
  const n = Math.round((Date.parse(x.date) - Date.parse(today)) / 86400000);
  const soft = x.note.match(/^(暂定|预计|拟定|初定|考生帖推断)/)?.[0];
  return (
    <>
      <b>
        {x.date}
        {soft && <small>（{soft === "考生帖推断" ? "推断" : soft}）</small>}
      </b>
      <span className={`kqst ${n < 0 ? "" : n <= 14 ? "near" : "far"}`}>{n < 0 ? "已结束" : n ? `距笔试 ${n} 天` : "今日笔试"}</span>
      {stale(x, today) && <span className="kqmv">考后待更新</span>}
      {moved}
    </>
  );
}
