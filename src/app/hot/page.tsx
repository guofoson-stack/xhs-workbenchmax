"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AddExam } from "@/components/wb/AddExam";
import { Ask, Err, Tag, Wait, md, toast, useAct, useLoad } from "@/components/wb/ui";
import { api } from "@/lib/api";
import type { ExamRow } from "@/lib/factoryTypes";

/** 热点：最近要考的考试，按笔试日期排 */
export default function HotPage() {
  const { d, err, load } = useLoad<{ exams: ExamRow[]; today: string }>("/api/wb/exams");
  const [sel, setSel] = useState("");
  const [dlg, setDlg] = useState<{ t: "add" } | { t: "edit" } | { t: "del" } | null>(null);
  const [act, busy, bad] = useAct();
  const router = useRouter();
  const start = (exam_id: string) => act(async () => router.push(`/note/${(await api<{ id: string }>("/api/wb/notes", { json: { exam_id } })).id}?s=2`));
  const [past, setPast] = useState(false);
  if (!d) return err ? <Err text={err} retry={load} /> : <Wait />;
  const left = (e: ExamRow) => Math.round((Date.parse(e.date) - Date.parse(d.today)) / 86400000);
  const old = d.exams.filter((e) => e.date && e.date < d.today);
  const list = past ? d.exams : d.exams.filter((e) => !old.includes(e));
  const e = d.exams.find((x) => x.id === sel) ?? list[0];
  return (
    <>
      <div className="hd">
        <div>
          <h1>热点</h1>
          <p className="mut">最近要考的考试，按笔试日期排</p>
        </div>
        <button className="btn" onClick={() => setDlg({ t: "add" })}>
          录一个考试
        </button>
      </div>
      {!d.exams.length ? (
        <p className="card">还没有考试。点右上角“录一个考试”，写上考试名、城市和笔试日期。</p>
      ) : (
        <div className="work">
          <div className="scroll">
            <table className="stack">
              <thead>
                <tr>
                  <th>考试</th>
                  <th>笔试</th>
                  <th>还有几天</th>
                  <th>零件</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map((x) => (
                  <tr key={x.id}>
                    <td>
                      <button className="lk" aria-pressed={x.id === e?.id} onClick={() => setSel(x.id)}>
                        {x.name}
                      </button>
                    </td>
                    <td data-l="笔试">{x.date ? md(x.date) : "还没公布"}</td>
                    <td data-l="还有几天">{!x.date ? "" : left(x) < 0 ? "考完了" : left(x) ? `${left(x)} 天` : "今天"}</td>
                    <td data-l="零件">
                      <Tag t={x.photos ? "t4" : "t2"}>{x.photos ? "资料和照片都齐" : "缺地标照片"}</Tag>
                    </td>
                    <td className="r">
                      <button className="gh sm" disabled={busy} onClick={() => start(x.id)}>
                        新建笔记
                      </button>
                    </td>
                  </tr>
                ))}
                {!list.length && (
                  <tr>
                    <td colSpan={5} className="mut">
                      录过的考试都考完了，录一个新的。
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {!!old.length && (
              <p style={{ marginTop: 10 }}>
                <button className="lk" onClick={() => setPast(!past)}>
                  {past ? "收起考完的" : `看考完的 ${old.length} 个`}
                </button>
              </p>
            )}
          </div>
          {e && (
            <aside className="card st">
              <h2>{e.name} 考情</h2>
              <ul className="chk">
                <li className={e.date ? "" : "w"}>{e.date ? `笔试 ${md(e.date)}${left(e) > 0 ? `，还有 ${left(e)} 天` : left(e) ? "，已经考完" : "，就是今天"}` : "笔试日期还没填"}</li>
                {e.facts.map((f) => (
                  <li key={f}>{f}</li>
                ))}
                {!e.checked && <li className="w">科目和题型还没查过，发之前按官方公告核对</li>}
                <li className={e.photos || !e.city ? "" : "w"}>
                  {!e.city ? (
                    "全国性的考试，不用地标照片"
                  ) : e.photos ? (
                    `${e.city}的地标照片有 ${e.photos} 张`
                  ) : (
                    <>
                      {e.city}的地标照片还没有{" "}
                      <Link href={`/photos?city=${encodeURIComponent(e.city)}`} className="lk">
                        去传
                      </Link>
                    </>
                  )}
                </li>
              </ul>
              {bad && <p className="bad">{bad}</p>}
              <button className="btn" disabled={busy} onClick={() => start(e.id)}>
                用这个考试新建笔记
              </button>
              <div className="row">
                <button className="gh sm" onClick={() => setDlg({ t: "edit" })}>
                  改名字、城市和日期
                </button>
                <button
                  className="gh sm"
                  disabled={busy}
                  onClick={() =>
                    act(async () => {
                      await api(`/api/wb/exams/${e.id}`, { method: "POST" });
                      await load();
                      toast("查好了，发之前对一下官方公告");
                    })
                  }
                >
                  {busy ? "正在查，要一两分钟…" : "联网查考情"}
                </button>
                {e.can_delete && (
                  <button className="lk" onClick={() => setDlg({ t: "del" })}>
                    删掉
                  </button>
                )}
              </div>
            </aside>
          )}
        </div>
      )}
      {dlg?.t === "add" && (
        <AddExam
          onClose={() => setDlg(null)}
          onDone={(id) => {
            setSel(id);
            setDlg(null);
            load();
          }}
        />
      )}
      {dlg?.t === "edit" && e && <AddExam old={e} onClose={() => setDlg(null)} onDone={() => (setDlg(null), load())} />}
      {dlg?.t === "del" && e && (
        <Ask
          title={`删掉 ${e.name}？`}
          text="做过的笔记都还在，只是这个考试不再出现在列表里。"
          yes="删掉"
          onClose={() => setDlg(null)}
          onYes={async () => {
            await api(`/api/wb/exams/${e.id}`, { method: "DELETE" });
            setDlg(null);
            setSel("");
            await load();
          }}
        />
      )}
    </>
  );
}
