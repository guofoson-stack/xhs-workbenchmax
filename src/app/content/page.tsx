"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Upload from "@/components/content/Upload";
import { Del, usePick } from "@/components/wb/del";
import { EditPaper, EditSource } from "@/components/wb/edit";
import { More, toast, useChanged } from "@/components/wb/ui";
import { api } from "@/lib/api";
import type { Kit, PaperInfo } from "@/lib/factoryTypes";
import { STATUS, type Source } from "@/lib/sourceTypes";

/** 素材库的内容：全部资料 */
export default function ContentPage() {
  const router = useRouter();
  const [list, setList] = useState<Source[] | null>(null);
  const [exams, setExams] = useState<{ id: string; name: string }[]>([]);
  const [err, setErr] = useState("");
  const [who, setWho] = useState("all");
  const [up, setUp] = useState(false);
  const load = useCallback(() => api<{ sources: Source[]; exams: { id: string; name: string }[] }>("/api/sources").then((j) => (setList(j.sources), setExams(j.exams), setErr("")), (e) => setErr(e.message)), []);
  useEffect(() => {
    load();
    // 从别的标签页回来，看到的是最新的
    const back = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [load]);

  useChanged(load);
  const [dlg, setDlg] = useState<{ t: "del"; l: Source[] } | { t: "edit"; s: Source } | null>(null);
  /** 有自己资料的考试，用来筛 */
  const owners = [...new Map((list ?? []).filter((s) => s.exam_id).map((s) => [s.exam_id, s.exam || "已经删掉的考试"])).entries()].map(([id, name]) => ({ id, name, n: (list ?? []).filter((s) => s.exam_id === id).length }));
  const pickWho = who !== "all" && who !== "" && !owners.some((o) => o.id === who) ? "all" : who;
  const shown = (list ?? []).filter((s) => pickWho === "all" || s.exam_id === pickWho);
  const old = (list ?? []).filter((s) => s.stale);
  const [doing, setDoing] = useState<{ id: string; say: string; n: number; all: number } | null>(null);
  /** 以前传的资料全部换成新读法，一份一份来，不用再传文件 */
  async function renewAll() {
    const bad: string[] = [];
    for (const [i, s] of old.entries()) {
      const say = (t: string) => setDoing({ id: s.id, say: t, n: i + 1, all: old.length });
      say("正在打开");
      try {
        await (await import("@/lib/reader/renew")).renew(s.id, say);
      } catch (e) {
        bad.push(`${s.name}：${(e as Error).message}`);
      }
    }
    await load();
    setDoing(null);
    if (bad.length) setErr(`有 ${bad.length} 份没更新成，旧的还在，能照常用。${bad.join("；")}`);
    else toast("都更新好了");
  }
  useEffect(() => {
    if (!doing) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", ask);
    return () => removeEventListener("beforeunload", ask);
  }, [doing]);
  const p = usePick((list ?? []).filter((s) => s.can_delete).map((s) => s.id));

  /** 改叫什么、谁能用 */
  const put = (s: Source, json: { label?: string; exam_id?: string }) => {
    setList((l) => l && l.map((x) => (x.id === s.id ? ({ ...x, ...json } as Source) : x)));
    api(`/api/sources/${s.id}`, { method: "PATCH", json }).then(() => toast("改好了"), (e: Error) => (toast(e.message), load()));
  };

  return (
    <div>
      <div className="mb-[18px] flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <p className="text-[13.5px] text-muted">资料只分两种：所有考试通用的，和只给一个考试的。叫什么直接改字，同名的在做笔记时排在同一行。</p>
        <button className="btn min-h-[42px]" onClick={() => setUp(true)}>
          传一份资料
        </button>
      </div>
      {err && (
        <div role="alert" className="card mb-4 text-sm text-brand">
          {err}
        </div>
      )}
      {(!!old.length || doing) && (
        <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#fbf0dc] px-4 py-3 text-sm text-[#8a5200]">
          {doing ? (
            <span>
              正在更新第 {doing.n} / {doing.all} 份，{doing.say}。更新完之前别关这个页面
            </span>
          ) : (
            <>
              <span>有 {old.length} 份资料是以前读的。更新以后，图片里的字会认成文字，题目也拆得更准。不用再传文件，改过的字也会留着。</span>
              <button className="btn min-h-[38px]" onClick={() => void renewAll()}>
                全部更新
              </button>
            </>
          )}
        </div>
      )}
      {!list ? (
        !err && <div className="card text-sm text-muted">加载中…</div>
      ) : !list.length ? (
        <div className="card py-10 text-center text-sm text-muted">还没有资料。点右上角“传一份资料”，把 PDF 或 Word 放进来。</div>
      ) : (
        <>
        {!!p.ids.length && (
          <div className="bulk">
            选了 {p.ids.length} 份
            <button className="gh sm" onClick={() => setDlg({ t: "del", l: list.filter((s) => p.ids.includes(s.id)) })}>
              删除
            </button>
            <button className="lk" style={{ color: "#fff" }} onClick={p.clear}>
              不选了
            </button>
          </div>
        )}
        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="按谁能用来看">
          {[["all", `全部 ${list.length}`], ["", `通用 ${list.filter((s) => !s.exam_id).length}`], ...owners.map((o) => [o.id, `${o.name} ${o.n}`])].map(([k, t]) => (
            <button key={k} className="gh sm" aria-pressed={pickWho === k} onClick={() => setWho(k)}>
              {t}
            </button>
          ))}
        </div>
        <table className="table max-sm:block">
          <thead className="max-sm:hidden">
            <tr>
              <th className="w-10">{p.allBox}</th>
              <th>资料</th>
              <th>叫什么</th>
              <th>谁能用</th>
              <th>格式</th>
              <th>页数</th>
              <th>状态</th>
              <th className="!text-right">大约能出</th>
              <th className="!text-right">已经用了</th>
              <th />
            </tr>
          </thead>
          <tbody className="max-sm:block">
            {shown.map((s) => (
              <tr key={s.id} className="max-sm:block max-sm:border-b max-sm:border-line max-sm:py-2">
                <td className={CELL}>{s.can_delete && p.box(s.id, s.name)}</td>
                <td className={CELL}>
                  <Link href={`/content/${s.id}`} className="text-[15px] font-semibold text-brand hover:underline">
                    {s.name}
                  </Link>
                  {s.stale && <span className="tag t2 ml-2">{doing?.id === s.id ? doing.say : "以前读的，可以更新"}</span>}
                </td>
                <td className={CELL} data-l="叫什么">
                  <input
                    key={s.label}
                    aria-label={`${s.name}叫什么`}
                    className="!min-h-9 !w-28 !py-1 !text-sm"
                    defaultValue={s.label}
                    maxLength={12}
                    onBlur={(e) => {
                      const v = e.target.value.replace(/[\s~:：]/g, "");
                      if (v && v !== s.label) put(s, { label: v });
                      else e.target.value = s.label;
                    }}
                    onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                  />
                </td>
                <td className={CELL} data-l="谁能用">
                  <select aria-label={`${s.name}谁能用`} className="!min-h-9 !w-auto !max-w-[220px] !py-1 !text-sm" value={s.exam_id} onChange={(e) => put(s, { exam_id: e.target.value })}>
                    <option value="">所有考试通用</option>
                    {s.exam_id && !exams.some((x) => x.id === s.exam_id) && <option value={s.exam_id}>只给 {s.exam || "已经删掉的考试"}</option>}
                    {exams.map((x) => (
                      <option key={x.id} value={x.id}>
                        只给 {x.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td className={CELL} data-l="格式">
                  {s.format}
                </td>
                <td className={CELL} data-l="页数">
                  {s.pages}
                </td>
                <td className={CELL} data-l="状态">
                  <span className={`tag ${STATUS[s.status].tone}`}>{STATUS[s.status].text}</span>
                </td>
                <td className={`${CELL} sm:!text-right`} data-l="大约能出">
                  {s.cards} 张
                </td>
                <td className={`${CELL} sm:!text-right`} data-l="已经用了">
                  {s.used} 张
                </td>
                <td className={`${CELL} sm:!text-right`}>
                  <span className="inline-flex items-center gap-2">
                    <Link href={`/content/${s.id}`} className="btn-ghost">
                      打开
                    </Link>
                    <More label={`${s.name}的更多操作`} items={[["修改", () => setDlg({ t: "edit", s })], s.can_delete && ["删除", () => setDlg({ t: "del", l: [s] })]]} />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </>
      )}
      <Papers />
      {dlg?.t === "del" && <Del kind="src" items={dlg.l.map((s) => ({ id: s.id, name: s.name }))} onClose={() => setDlg(null)} onDone={p.clear} />}
      {dlg?.t === "edit" && <EditSource id={dlg.s.id} s={dlg.s} exams={exams} onClose={() => setDlg(null)} onDone={() => (setDlg(null), load())} />}
      {up && (
        <Upload
          onClose={() => setUp(false)}
          onDone={(ids, open) => {
            load();
            if (open) router.push(`/content/${ids[0]}`);
          }}
        />
      )}
    </div>
  );
}

const CELL = "max-sm:flex max-sm:justify-between max-sm:gap-3 max-sm:!border-0 max-sm:!py-1 max-sm:before:text-[13px] max-sm:before:text-muted max-sm:before:content-[attr(data-l)]";

/** 押题卷和历年真题：做笔记时传进来的，只给那个考试用 */
function Papers() {
  const [kit, setKit] = useState<Kit | null>(null);
  const [dlg, setDlg] = useState<{ t: "del" | "edit"; p: PaperInfo } | null>(null);
  const load = useCallback(() => api<{ kit: Kit }>("/api/wb/kit").then((j) => setKit(j.kit), () => {}), []);
  useEffect(() => {
    load();
  }, [load]);
  useChanged(load);
  if (!kit) return null;
  return (
    <section className="mt-7">
      <h2 className="mb-1">押题卷和历年真题</h2>
      <p className="mb-3 text-[13.5px] text-muted">在做笔记的“选内容”里传，自动认出来，只给那个考试用。</p>
      {!kit.papers.length ? (
        <div className="card text-sm text-muted">还没有卷子。</div>
      ) : (
        <table className="table max-sm:block">
          <thead className="max-sm:hidden">
            <tr>
              <th>卷子</th>
              <th>哪一类</th>
              <th>考试</th>
              <th className="!text-right">能用的题</th>
              <th className="!text-right">已经用了</th>
              <th />
            </tr>
          </thead>
          <tbody className="max-sm:block">
            {kit.papers.map((p) => (
              <tr key={p.id} className="max-sm:block max-sm:border-b max-sm:border-line max-sm:py-2">
                <td className={`${CELL} font-semibold`}>{p.title}</td>
                <td className={CELL} data-l="哪一类">
                  {p.kind === "zt" ? "历年真题" : "押题卷"}
                </td>
                <td className={CELL} data-l="考试">
                  {p.exam}
                </td>
                <td className={`${CELL} sm:!text-right`} data-l="能用的题">
                  {p.order.length} / {p.total} 道
                </td>
                <td className={`${CELL} sm:!text-right`} data-l="已经用了">
                  {p.order.filter((q) => q.who).length} 道
                </td>
                <td className={`${CELL} sm:!text-right`}>
                  <button className="lk" onClick={() => setDlg({ t: "edit", p })}>
                    修改
                  </button>
                  {p.can_delete && (
                    <button className="lk ml-3" onClick={() => setDlg({ t: "del", p })}>
                      删除
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {dlg?.t === "del" && <Del kind="paper" items={[{ id: dlg.p.id, name: dlg.p.title }]} onClose={() => setDlg(null)} />}
      {dlg?.t === "edit" && <EditPaper p={dlg.p} exams={kit.exams} onClose={() => setDlg(null)} onDone={() => (setDlg(null), load())} />}
    </section>
  );
}
