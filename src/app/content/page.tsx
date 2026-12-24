"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Upload from "@/components/content/Upload";
import { Del, usePick } from "@/components/wb/del";
import { EditPaper, EditSource } from "@/components/wb/edit";
import { More, toast, useChanged } from "@/components/wb/ui";
import { api } from "@/lib/api";
import { SUBJECTS, type Kit, type PaperInfo } from "@/lib/factoryTypes";
import { STATUS, type Source } from "@/lib/sourceTypes";

/** 素材库的内容：全部资料 */
export default function ContentPage() {
  const router = useRouter();
  const [list, setList] = useState<Source[] | null>(null);
  const [err, setErr] = useState("");
  const [up, setUp] = useState(false);
  const load = useCallback(() => api<{ sources: Source[] }>("/api/sources").then((j) => (setList(j.sources), setErr("")), (e) => setErr(e.message)), []);
  useEffect(() => {
    load();
    // 从别的标签页回来，看到的是最新的
    const back = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [load]);

  useChanged(load);
  const [dlg, setDlg] = useState<{ t: "del"; l: Source[] } | { t: "edit"; s: Source } | null>(null);
  const p = usePick((list ?? []).filter((s) => s.can_delete).map((s) => s.id));

  /** 改是哪一类、哪里的 */
  const put = (s: Source, json: { subject?: string; area?: string }) => {
    setList((l) => l && l.map((x) => (x.id === s.id ? ({ ...x, ...json } as Source) : x)));
    api(`/api/sources/${s.id}`, { method: "PATCH", json }).catch((e: Error) => (toast(e.message), load()));
  };

  return (
    <div>
      <div className="mb-[18px] flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <p className="text-[13.5px] text-muted">一份资料只拆一次，核对过全组都能用。原文不改，发现不对的地方会提醒，改不改由你定。</p>
        <button className="btn min-h-[42px]" onClick={() => setUp(true)}>
          传一份资料
        </button>
      </div>
      {err && (
        <div role="alert" className="card mb-4 text-sm text-brand">
          {err}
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
        <table className="table max-sm:block">
          <thead className="max-sm:hidden">
            <tr>
              <th className="w-10">{p.allBox}</th>
              <th>资料</th>
              <th>哪一类</th>
              <th>格式</th>
              <th>页数</th>
              <th>状态</th>
              <th className="!text-right">大约能出</th>
              <th className="!text-right">已经用了</th>
              <th />
            </tr>
          </thead>
          <tbody className="max-sm:block">
            {list.map((s) => (
              <tr key={s.id} className="max-sm:block max-sm:border-b max-sm:border-line max-sm:py-2">
                <td className={CELL}>{s.can_delete && p.box(s.id, s.name)}</td>
                <td className={CELL}>
                  <Link href={`/content/${s.id}`} className="text-[15px] font-semibold text-brand hover:underline">
                    {s.name}
                  </Link>
                </td>
                <td className={CELL} data-l="哪一类">
                  <span className="flex flex-wrap items-center gap-2">
                    <select aria-label={`${s.name}是哪一类`} className="!min-h-9 !w-auto !py-1 !text-sm" value={s.subject} onChange={(e) => put(s, { subject: e.target.value })}>
                      {SUBJECTS.map((x) => (
                        <option key={x} value={x}>
                          {x === "行测" ? "职测" : x}
                        </option>
                      ))}
                    </select>
                    {(s.subject === "省情" || s.subject === "市情") && (
                      <input
                        key={s.area}
                        aria-label={`${s.name}是哪里的`}
                        className="!min-h-9 !w-24 !py-1 !text-sm"
                        defaultValue={s.area}
                        maxLength={12}
                        placeholder={s.subject === "省情" ? "哪个省" : "哪个市"}
                        onBlur={(e) => e.target.value.trim() !== s.area && put(s, { area: e.target.value.trim() })}
                      />
                    )}
                  </span>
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
                    <More label={`${s.name}的更多操作`} items={[["改名字", () => setDlg({ t: "edit", s })], s.can_delete && ["删除", () => setDlg({ t: "del", l: [s] })]]} />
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
      {dlg?.t === "edit" && <EditSource id={dlg.s.id} s={{ name: dlg.s.name, subject: dlg.s.subject, area: dlg.s.area }} onClose={() => setDlg(null)} onDone={() => (setDlg(null), load())} />}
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
