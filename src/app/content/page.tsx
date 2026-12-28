"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Upload from "@/components/content/Upload";
import { AddExam } from "@/components/wb/AddExam";
import { Del, PickBar, usePick } from "@/components/wb/del";
import { EditPaper, EditSource, ScopeDlg } from "@/components/wb/edit";
import { Ask, Dlg, Field, More, changed, toast, useAct, useChanged } from "@/components/wb/ui";
import { api } from "@/lib/api";
import type { Cat } from "@/lib/cats";
import type { Kit, PaperInfo } from "@/lib/factoryTypes";
import type { PaperKind } from "@/lib/reader/paper";
import type { Source } from "@/lib/sourceTypes";

type Exam = { id: string; name: string; cat: string; at: string };
type Data = { sources: Source[]; exams: Exam[]; cats: Cat[] };
/** 没归类的考试放在这个假类目下面 */
const NONE = "-";
/** 一个类目下面考试多了，只列最近用过的这么多个，其余展开或者搜 */
const SHOW = 6;
const day = (d: string) => (d ? `${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日` : "");

/** 素材库的内容：左边类目，右边是这个类目的通用资料和每个考试的专属资料 */
export default function ContentPage() {
  const router = useRouter();
  const [d, setD] = useState<Data | null>(null);
  const [kit, setKit] = useState<Kit | null>(null);
  const [err, setErr] = useState("");
  const [pick, setPick] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [up, setUp] = useState<{ exam: string } | null>(null);
  const load = useCallback(
    () =>
      Promise.all([api<Data>("/api/sources"), api<{ kit: Kit }>("/api/wb/kit")]).then(
        ([j, k]) => (setD(j), setKit(k.kit), setErr("")),
        (e) => setErr(e.message),
      ),
    [],
  );
  useEffect(() => {
    load();
    // 从别的标签页回来，看到的是最新的
    const back = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [load]);
  useChanged(load);

  type Pop =
    | { t: "del" | "ok" | "scope"; l: Source[] }
    | { t: "edit" | "paper"; s: Source }
    | { t: "delp"; l: PaperInfo[] }
    | { t: "editp"; p: PaperInfo }
    | { t: "cat"; c: Cat | null }
    | { t: "delcat"; c: Cat }
    | { t: "exam"; e: Exam }
    | { t: "newexam" };
  const [dlg, setDlg] = useState<Pop | null>(null);
  const list = d?.sources ?? [];
  const exams = d?.exams ?? [];
  const cats = d?.cats ?? [];
  const papers = kit?.papers ?? [];
  const inCat = (e: Exam) => (cats.some((c) => c.id === e.cat) ? e.cat : NONE);
  /** 类目通用的资料：一个类目都没勾的是全部类目通用 */
  const commonOf = (c: string) => list.filter((s) => !s.exam_id && (c === NONE ? !s.cats.length : !s.cats.length || s.cats.includes(c)));
  const examsOf = (c: string) => exams.filter((e) => inCat(e) === c).sort((a, b) => b.at.localeCompare(a.at) || a.name.localeCompare(b.name, "zh"));
  const ownOf = (e: Exam) => list.filter((s) => s.exam_id === e.id);
  const papersOf = (e: Exam) => papers.filter((p) => (p.exam_id ? p.exam_id === e.id : p.exam === e.name));
  /** 考试已经删掉、资料还在的 */
  const lost = list.filter((s) => s.exam_id && !exams.some((e) => e.id === s.exam_id));
  const lostP = papers.filter((p) => !exams.some((e) => (p.exam_id ? p.exam_id === e.id : p.exam === e.name)));
  const hasNone = exams.some((e) => inCat(e) === NONE) || !!lost.length || !!lostP.length;
  /** 没选过：停在第一个有东西的类目 */
  const cat = pick && (pick === NONE ? hasNone : cats.some((c) => c.id === pick)) ? pick : (cats.find((c) => examsOf(c.id).length)?.id ?? cats[0]?.id ?? NONE);
  const catNow = cats.find((c) => c.id === cat) ?? null;
  const find = q.trim();

  /** 以前读的，和像卷子的 */
  const old = list.filter((s) => s.stale || s.maybe);
  const maybe = old.filter((s) => s.maybe).length;
  const [doing, setDoing] = useState<{ id: string; say: string; n: number; all: number } | null>(null);
  /** 以前传的资料全部换成新读法，一份一份来，不用再传文件 */
  async function renewAll() {
    const bad: string[] = [];
    let ask: Source | null = null;
    let made = 0;
    for (const [i, s] of old.entries()) {
      const say = (t: string) => setDoing({ id: s.id, say: t, n: i + 1, all: old.length });
      say("正在读取");
      try {
        const r = await (await import("@/lib/reader/paper")).freshen(s.id, say, { exams });
        if (typeof r.paper === "object") made++;
        else if (r.paper === "exam") ask ??= { ...s, id: r.id };
      } catch (e) {
        bad.push(`${s.name}：${(e as Error).message}`);
      }
    }
    await load();
    setDoing(null);
    if (bad.length) setErr(`${bad.length} 份资料更新失败，旧版本仍可正常使用。${bad.join("；")}`);
    else if (made || !ask) toast(made ? `更新完成，其中 ${made} 份已转为试卷，归入所属考试的专属资料` : "更新完成");
    if (made) changed();
    // 看不出是哪个考试的卷子，问一下
    if (ask) setDlg({ t: "paper", s: ask });
  }
  useEffect(() => {
    if (!doing) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", ask);
    return () => removeEventListener("beforeunload", ask);
  }, [doing]);

  /** 现在页面上列出来的资料，用来多选 */
  const hitE = find ? exams.filter((e) => e.name.includes(find)) : [];
  const hitS = find ? list.filter((s) => s.name.includes(find) || s.label.includes(find)) : [];
  const hitP = find ? papers.filter((p) => p.title.includes(find)) : [];
  const exList = find ? hitE : examsOf(cat);
  const exShown = find || all ? exList : exList.slice(0, SHOW);
  const isOpen = (e: Exam) => open[e.id] ?? (!find && exList.length === 1);
  const shown = find ? hitS : [...commonOf(cat), ...exShown.filter(isOpen).flatMap(ownOf), ...(cat === NONE ? lost : [])];
  const p = usePick(shown.map((s) => s.id));
  const picked = shown.filter((s) => p.ids.includes(s.id));
  const gone = picked.filter((s) => s.can_delete);
  const wait = picked.filter((s) => s.status === "check");
  const [busy, setBusy] = useState(false);
  /** 一起改核对状态，改错了能撤销 */
  async function check(l: Source[], status: "ok" | "check") {
    setBusy(true);
    const r = await Promise.allSettled(l.map((s) => api(`/api/sources/${s.id}`, { method: "PATCH", json: { status } })));
    const done = l.filter((_, i) => r[i].status === "fulfilled");
    const bad = l.length - done.length;
    await load();
    setBusy(false);
    p.clear();
    toast(bad ? `${bad} 份未能更新，请重试` : status === "ok" ? `已将 ${done.length} 份标记为已核对` : "已恢复为未核对", status === "ok" && done.length ? () => void check(done, "check") : undefined);
  }
  const closeAnd = () => (setDlg(null), load());

  const srcRow = (s: Source, where: "common" | "own" | "find") => (
    <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line py-2 pl-3 pr-2 sm:pl-10">
      {p.box(s.id, s.name)}
      <span className="min-w-0 flex-1 basis-56">
        <Link href={`/content/${s.id}`} className="font-semibold text-ink hover:text-brand hover:underline">
          {s.name}
        </Link>
        <span className="tag ml-2">{s.label}</span>
        {where === "find" && <span className="tag ml-1.5">{s.exam_id ? s.exam : scopeText(s, cats)}</span>}
        {where === "common" && (!s.cats.length ? <span className="tag ml-1.5">全部类目通用</span> : s.cats.length > 1 && <span className="tag ml-1.5">{s.cats.length} 个类目共用</span>)}
        {doing?.id === s.id ? (
          <span className="tag t2 ml-1.5">{doing.say}</span>
        ) : s.maybe ? (
          <button className="lk ml-2" onClick={() => setDlg({ t: "paper", s })}>
            疑似试卷，转为试卷
          </button>
        ) : (
          s.stale && <span className="tag t2 ml-1.5">旧版识别，可更新</span>
        )}
      </span>
      <span className="w-14 text-[13px] text-muted max-sm:hidden">{s.pages} 页</span>
      <span className="w-36 text-[13px] text-muted max-sm:hidden">
        约 {s.cards} 张，已用 {s.used} 张
      </span>
      <span className="w-24 text-[13px]">
        {s.warns ? (
          <Link href={`/content/${s.id}`} className="text-[#8a5200] hover:underline">
            {s.warns} 处存疑
          </Link>
        ) : (
          <span className="text-muted">{s.status === "ok" ? "已核对" : ""}</span>
        )}
      </span>
      <More
        label={`${s.name}的更多操作`}
        items={[["查看与核对", () => router.push(`/content/${s.id}`)], ["编辑", () => setDlg({ t: "edit", s })], ["适用范围", () => setDlg({ t: "scope", l: [s] })], s.can_delete && ["删除", () => setDlg({ t: "del", l: [s] })]]}
      />
    </li>
  );
  const paperRow = (x: PaperInfo, where?: "find") => (
    <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line py-2 pl-3 pr-2 sm:pl-10">
      <span className="w-[18px] max-sm:hidden" />
      <span className="min-w-0 flex-1 basis-56">
        <span className="font-semibold">{x.title}</span>
        <span className="tag t4 ml-2">{x.kind === "zt" ? "历年真题" : "押题卷"}</span>
        {where && <span className="tag ml-1.5">{x.exam}</span>}
        {x.redo && (
          <button
            className="lk ml-2"
            title="带材料、带图的题目此前无法读取，重新读取后材料和图片会随题目一并排入"
            onClick={async () => {
              toast("正在重新读取");
              try {
                const n = await (await import("@/lib/reader/paper")).reread(x.redo!.from, x);
                await load();
                toast(n == null ? "未能读取，原试卷保持不变" : n > x.order.length ? `重新读取完成，可用题目增加 ${n - x.order.length} 道` : "重新读取完成，可用题目数量未变");
              } catch (e) {
                toast((e as Error).message);
              }
            }}
          >
            {x.redo.n} 道带材料或带图的题目可重新读取
          </button>
        )}
      </span>
      <span className="whitespace-nowrap text-[13px] text-muted max-sm:hidden">
        可用 {x.order.length} / {x.total} 题，已用 {x.order.filter((o) => o.who).length} 题
      </span>
      <span className="w-24 max-sm:hidden" />
      <More label={`${x.title}的更多操作`} items={[["编辑", () => setDlg({ t: "editp", p: x })], x.can_delete && ["删除", () => setDlg({ t: "delp", l: [x] })]]} />
    </li>
  );
  const none = <p className="border-t border-line py-3 pl-3 text-[13.5px] text-muted sm:pl-10">暂无资料</p>;
  const examRow = (e: Exam, where?: "find") => {
    const own = ownOf(e);
    const ps = papersOf(e);
    const on = isOpen(e);
    return (
      <div key={e.id} className="border-t border-line">
        <div className="flex flex-wrap items-center gap-x-3 pr-2">
          <button className="flex min-h-[46px] min-w-0 flex-1 items-center gap-2.5 py-1.5 pl-3 text-left hover:bg-[#f7f7f3]" aria-expanded={on} onClick={() => setOpen((o) => ({ ...o, [e.id]: !on }))}>
            <span aria-hidden className={`inline-block w-4 text-muted transition-transform ${on ? "rotate-90" : ""}`}>
              ›
            </span>
            <b className="min-w-0 break-all">{e.name}</b>
            {where && <span className="tag">{cats.find((c) => c.id === e.cat)?.name ?? "未归类"}</span>}
            <span className="text-[13px] text-muted">
              专属资料 {own.length + ps.length} 份{e.at && ` · 最近使用 ${day(e.at)}`}
            </span>
          </button>
          <More label={`${e.name}的更多操作`} items={[["上传专属资料", () => setUp({ exam: e.id })], ["调整类目", () => setDlg({ t: "exam", e })]]} />
        </div>
        {on && (own.length + ps.length ? <ul>{[...own.map((s) => srcRow(s, "own")), ...ps.map((x) => paperRow(x))]}</ul> : none)}
      </div>
    );
  };
  const block = (title: string, hint: string, body: React.ReactNode, side?: React.ReactNode) => (
    <section className="overflow-hidden rounded-xl border border-line bg-white">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-[#fafaf7] px-4 py-2.5">
        <h3 className="text-[15px] font-bold">{title}</h3>
        <span className="text-[13px] text-muted">{hint}</span>
        {side && <span className="ml-auto">{side}</span>}
      </div>
      {body}
    </section>
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索考试或资料名称" aria-label="搜索考试或资料名称" autoComplete="off" className="!min-h-[44px] !w-auto min-w-0 flex-1 basis-64 !rounded-full !px-5 sm:max-w-[440px]" />
        <button className="btn min-h-[44px]" onClick={() => setUp({ exam: "" })}>
          上传资料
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
              正在更新第 {doing.n} / {doing.all} 份，{doing.say}。完成前请勿关闭本页面
            </span>
          ) : (
            <>
              <span>
                {old.length > maybe && `${old.length - maybe} 份资料为旧版识别结果。更新后，图片中的文字可识别为文本，题目拆分更准确。`}
                {!!maybe && `${maybe} 份资料疑似真题或押题卷，题目与答案目前分开存放。更新后将自动配对并转为试卷。`}
                无需重新上传文件。
              </span>
              <button className="btn min-h-[38px]" onClick={() => void renewAll()}>
                全部更新
              </button>
            </>
          )}
        </div>
      )}
      {!d ? (
        !err && <div className="card text-sm text-muted">加载中…</div>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[232px_minmax(0,1fr)]">
          <div role="navigation" aria-label="类目" className="flex gap-0.5 overflow-x-auto rounded-xl border border-line bg-white p-1.5 lg:grid">
            {[...cats, ...(hasNone ? [{ id: NONE, name: "未归类" }] : [])].map((c) => {
              const n = commonOf(c.id).length;
              const m = examsOf(c.id).length;
              return (
                <button
                  key={c.id}
                  aria-pressed={!find && c.id === cat}
                  onClick={() => (setPick(c.id), setQ(""), setAll(false), p.clear())}
                  className="flex min-h-[44px] shrink-0 items-center justify-between gap-3 whitespace-nowrap rounded-lg px-3 text-left hover:bg-[#f4f4ef] aria-pressed:bg-ink aria-pressed:font-bold aria-pressed:text-white"
                >
                  <span>{c.name}</span>
                  <small className="text-[12px] font-normal opacity-70 max-lg:hidden">{m ? `${m} 个考试` : n ? `${n} 份资料` : ""}</small>
                </button>
              );
            })}
            <button className="flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-lg px-3 text-muted hover:bg-[#f4f4ef]" onClick={() => setDlg({ t: "cat", c: null })}>
              ＋ 新增类目
            </button>
          </div>
          <div className="grid min-w-0 gap-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-[22px] font-bold">{find ? "搜索结果" : (catNow?.name ?? "未归类")}</h2>
              {find ? (
                <span className="text-[13px] text-muted">
                  考试 {hitE.length} 个，资料 {hitS.length + hitP.length} 份
                </span>
              ) : (
                catNow && (
                  <span className="ml-auto">
                    <More label={`${catNow.name}的更多操作`} items={[["重命名类目", () => setDlg({ t: "cat", c: catNow })], kit?.me.admin && ["删除类目", () => setDlg({ t: "delcat", c: catNow })]]} />
                  </span>
                )
              )}
            </div>
            <PickBar p={p} n={shown.length} unit="份">
              {!!wait.length && (
                <button className="gh sm" disabled={busy} onClick={() => setDlg({ t: "ok", l: wait })}>
                  将选中的 {wait.length} 份标记为已核对
                </button>
              )}
              {!!picked.length && (
                <button className="gh sm" disabled={busy} onClick={() => setDlg({ t: "scope", l: picked })}>
                  设置适用范围
                </button>
              )}
              {!!picked.length && (
                <button className="gh sm" disabled={!gone.length} onClick={() => setDlg({ t: "del", l: gone })}>
                  {gone.length ? `删除 ${gone.length} 份` : "选中的资料由他人上传，无法删除"}
                </button>
              )}
            </PickBar>
            {find ? (
              <>
                {!!hitE.length && block("考试", `${hitE.length} 个`, hitE.map((e) => examRow(e, "find")))}
                {!!(hitS.length + hitP.length) && block("资料", `${hitS.length + hitP.length} 份`, <ul>{[...hitS.map((s) => srcRow(s, "find")), ...hitP.map((x) => paperRow(x, "find"))]}</ul>)}
                {!hitE.length && !hitS.length && !hitP.length && <p className="card text-sm text-muted">未找到匹配的考试或资料。</p>}
              </>
            ) : (
              <>
                {block(
                  cat === NONE ? "全部类目通用的资料" : "类目通用资料",
                  cat === NONE ? `${commonOf(cat).length} 份，所有考试自动载入` : `${commonOf(cat).length} 份，该类目下的考试自动载入`,
                  commonOf(cat).length ? <ul>{commonOf(cat).map((s) => srcRow(s, "common"))}</ul> : none,
                )}
                {block(
                  "考试专属资料",
                  `${exList.length} 个考试，按最近使用排序`,
                  <>
                    {exShown.length ? exShown.map((e) => examRow(e)) : <p className="border-t border-line py-3 pl-3 text-[13.5px] text-muted">该类目下暂无考试。</p>}
                    {exList.length > exShown.length && (
                      <div className="border-t border-line py-1 text-center">
                        <button className="lk min-h-[40px]" onClick={() => setAll(true)}>
                          显示其余 {exList.length - exShown.length} 个考试
                        </button>
                      </div>
                    )}
                  </>,
                  <button className="lk" onClick={() => setDlg({ t: "newexam" })}>
                    ＋ 新增考试
                  </button>,
                )}
                {cat === NONE && !!(lost.length + lostP.length) && block("所属考试已删除的资料", `${lost.length + lostP.length} 份`, <ul>{[...lost.map((s) => srcRow(s, "find")), ...lostP.map((x) => paperRow(x, "find"))]}</ul>)}
              </>
            )}
          </div>
        </div>
      )}
      {dlg?.t === "del" && <Del kind="src" items={dlg.l.map((s) => ({ id: s.id, name: s.name }))} onClose={() => setDlg(null)} onDone={p.clear} />}
      {dlg?.t === "delp" && <Del kind="paper" items={dlg.l.map((x) => ({ id: x.id, name: x.title }))} onClose={() => setDlg(null)} />}
      {dlg?.t === "ok" && <CheckAll l={dlg.l} onClose={() => setDlg(null)} onOk={(l) => (setDlg(null), void check(l, "ok"))} />}
      {dlg?.t === "paper" && <ToPaper s={dlg.s} exams={exams} onClose={() => setDlg(null)} onDone={() => (setDlg(null), changed())} />}
      {dlg?.t === "edit" && <EditSource id={dlg.s.id} s={dlg.s} cats={cats} exams={exams} onClose={() => setDlg(null)} onDone={closeAnd} />}
      {dlg?.t === "editp" && kit && <EditPaper p={dlg.p} exams={kit.exams} onClose={() => setDlg(null)} onDone={closeAnd} />}
      {dlg?.t === "scope" && <ScopeDlg items={dlg.l} cats={cats} exams={exams} onClose={() => setDlg(null)} onDone={() => (p.clear(), closeAnd())} />}
      {dlg?.t === "cat" && <CatDlg c={dlg.c} onClose={() => setDlg(null)} onDone={(id) => (setPick(id), closeAnd())} />}
      {dlg?.t === "exam" && <ExamCat e={dlg.e} cats={cats} onClose={() => setDlg(null)} onDone={closeAnd} />}
      {dlg?.t === "newexam" && <AddExam cats={cats} cat0={cat === NONE ? "" : cat} onClose={() => setDlg(null)} onDone={closeAnd} />}
      {dlg?.t === "delcat" && (
        <Ask
          title={`删除类目“${dlg.c.name}”？`}
          text="仅可删除没有考试、也没有专属通用资料的类目。删除后无法恢复，可重新新增同名类目。"
          yes="删除"
          onClose={() => setDlg(null)}
          onYes={async () => {
            await api(`/api/wb/cats/${dlg.c.id}`, { method: "DELETE" });
            toast("类目已删除");
            setPick(null);
            setDlg(null);
            await load();
          }}
        />
      )}
      {up && (
        <Upload
          exams={exams}
          labels={list.map((x) => x.label)}
          cat={catNow}
          exam={up.exam}
          onClose={() => setUp(null)}
          onDone={() => changed()}
        />
      )}
    </div>
  );
}

const scopeText = (s: Source, cats: Cat[]) => (!s.cats.length ? "全部类目通用" : s.cats.map((c) => cats.find((x) => x.id === c)?.name).filter(Boolean).join("、") + " 通用");

/** 新增或重命名类目 */
function CatDlg({ c, onDone, onClose }: { c: Cat | null; onDone: (id: string) => void; onClose: () => void }) {
  const [name, setName] = useState(c?.name ?? "");
  const [act, busy, err] = useAct();
  return (
    <Dlg title={c ? "重命名类目" : "新增类目"} onClose={onClose}>
      <form
        className="st"
        onSubmit={(e) => {
          e.preventDefault();
          act(async () => {
            const j = await api<{ id?: string }>(c ? `/api/wb/cats/${c.id}` : "/api/wb/cats", { method: c ? "PATCH" : "POST", json: { name } });
            toast(c ? "类目已重命名" : "类目已新增");
            onDone(c?.id ?? j.id!);
          });
        }}
      >
        <Field label="类目名称">
          <input value={name} maxLength={12} autoFocus placeholder="例如 军队文职" onChange={(e) => setName(e.target.value)} />
        </Field>
        {err && <p className="bad">{err}</p>}
        <button className="btn" disabled={busy || !name.trim() || name.trim() === c?.name}>
          保存
        </button>
      </form>
    </Dlg>
  );
}

/** 把一个考试调到别的类目 */
function ExamCat({ e, cats, onDone, onClose }: { e: Exam; cats: Cat[]; onDone: () => void; onClose: () => void }) {
  const [cat, setCat] = useState(cats.some((c) => c.id === e.cat) ? e.cat : "");
  const [act, busy, err] = useAct();
  return (
    <Dlg title={`调整类目：${e.name}`} onClose={onClose}>
      <form
        className="st"
        onSubmit={(ev) => {
          ev.preventDefault();
          act(async () => {
            await api(`/api/wb/exams/${e.id}`, { method: "PATCH", json: { cat_id: cat } });
            toast("类目已调整");
            onDone();
          });
        }}
      >
        <Field label="所属类目">
          <select value={cat} onChange={(ev) => setCat(ev.target.value)}>
            <option value="">未归类</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <p className="mut">调整后，该考试将自动载入新类目的通用资料。考试专属资料不受影响。</p>
        {err && <p className="bad">{err}</p>}
        <button className="btn" disabled={busy || cat === (cats.some((c) => c.id === e.cat) ? e.cat : "")}>
          保存
        </button>
      </form>
    </Dlg>
  );
}

const CELL = "max-sm:flex max-sm:justify-between max-sm:gap-3 max-sm:!border-0 max-sm:!py-1 max-sm:before:text-[13px] max-sm:before:text-muted max-sm:before:content-[attr(data-l)]";

/** 一键核对：有提醒的先说清楚是哪几份，可以只核对没有提醒的 */
function CheckAll({ l, onOk, onClose }: { l: Source[]; onOk: (l: Source[]) => void; onClose: () => void }) {
  const warn = l.filter((s) => s.warns);
  const clean = l.filter((s) => !s.warns);
  return (
    <Dlg title={`将这 ${l.length} 份标记为已核对？`} onClose={onClose}>
      <div className="st">
        {warn.length ? (
          <>
            <p>其中 {warn.length} 份有存疑内容，点击名称可查看：</p>
            <ul className="max-h-[38vh] overflow-auto">
              {warn.map((s) => (
                <li key={s.id} className="flex justify-between gap-3 py-1">
                  <Link className="lk" href={`/content/${s.id}`} target="_blank">
                    {s.name}
                  </Link>
                  <span className="shrink-0 text-muted">{s.warns} 处</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>这几份资料没有存疑内容。</p>
        )}
        <div className="row">
          <button className="btn" onClick={() => onOk(l)}>
            全部标记为已核对
          </button>
          {!!warn.length && !!clean.length && (
            <button className="gh" onClick={() => onOk(clean)}>
              仅标记无存疑的 {clean.length} 份
            </button>
          )}
          <button className="gh" onClick={onClose}>
            取消
          </button>
        </div>
      </div>
    </Dlg>
  );
}

/** 按普通资料收的真题、押题卷，收成卷子 */
function ToPaper({ s, exams, onDone, onClose }: { s: Source; exams: { id: string; name: string }[]; onDone: () => void; onClose: () => void }) {
  const [exam, setExam] = useState(s.exam_id);
  const [kind, setKind] = useState<PaperKind>(/押题|模拟/.test(s.name) ? "yt" : "zt");
  const [say, setSay] = useState("");
  const [act, busy, err] = useAct();
  return (
    <Dlg title="转为试卷" onClose={() => !busy && onClose()}>
      <form
        className="st"
        onSubmit={(e) => {
          e.preventDefault();
          act(async () => {
            const { paper: r } = await (await import("@/lib/reader/paper")).freshen(s.id, setSay, { exam, kind });
            toast(typeof r === "object" ? `已转为试卷，共识别 ${r.all} 道题，可用 ${r.good} 道` : "经逐题核对，该文件不是带答案的试卷，仍按普通资料使用");
            onDone();
          });
        }}
      >
        <p>“{s.name}”中的题目与答案将自动配对，出图时使用试卷版式。原资料不再单独使用。</p>
        <Field label="所属考试">
          <select value={exam} onChange={(e) => setExam(e.target.value)}>
            <option value="">请选择考试</option>
            {exams.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="试卷类型">
          <select value={kind} onChange={(e) => setKind(e.target.value as PaperKind)}>
            <option value="zt">历年真题</option>
            <option value="yt">押题卷</option>
          </select>
        </Field>
        {err && <p className="bad">{err}</p>}
        <div className="row">
          <button className="btn" disabled={busy || !exams.some((x) => x.id === exam)}>
            {busy ? say || "正在处理" : "转为试卷"}
          </button>
          <button
            type="button"
            className="gh"
            disabled={busy}
            onClick={() =>
              act(async () => {
                await api(`/api/sources/${s.id}`, { method: "PATCH", json: { paper: false } });
                onDone();
              })
            }
          >
            不是试卷，保持不变
          </button>
        </div>
      </form>
    </Dlg>
  );
}
