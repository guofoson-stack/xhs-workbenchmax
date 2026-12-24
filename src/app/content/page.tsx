"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Upload from "@/components/content/Upload";
import { Del, PickBar, usePick } from "@/components/wb/del";
import { EditPaper, EditSource } from "@/components/wb/edit";
import { Dlg, Field, More, changed, toast, useAct, useChanged } from "@/components/wb/ui";
import { api } from "@/lib/api";
import type { Kit, PaperInfo } from "@/lib/factoryTypes";
import type { PaperKind } from "@/lib/reader/paper";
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
  const [dlg, setDlg] = useState<{ t: "del" | "ok"; l: Source[] } | { t: "edit" | "paper"; s: Source } | null>(null);
  /** 有自己资料的考试，用来筛 */
  const owners = [...new Map((list ?? []).filter((s) => s.exam_id).map((s) => [s.exam_id, s.exam || "已经删掉的考试"])).entries()].map(([id, name]) => ({ id, name, n: (list ?? []).filter((s) => s.exam_id === id).length }));
  const pickWho = who !== "all" && who !== "" && !owners.some((o) => o.id === who) ? "all" : who;
  const shown = (list ?? []).filter((s) => pickWho === "all" || s.exam_id === pickWho);
  /** 以前读的，和像卷子的 */
  const old = (list ?? []).filter((s) => s.stale || s.maybe);
  const papers = old.filter((s) => s.maybe).length;
  const [doing, setDoing] = useState<{ id: string; say: string; n: number; all: number } | null>(null);
  /** 以前传的资料全部换成新读法，一份一份来，不用再传文件 */
  async function renewAll() {
    const bad: string[] = [];
    let ask: Source | null = null;
    let made = 0;
    for (const [i, s] of old.entries()) {
      const say = (t: string) => setDoing({ id: s.id, say: t, n: i + 1, all: old.length });
      say("正在打开");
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
    if (bad.length) setErr(`有 ${bad.length} 份没更新成，旧的还在，能照常用。${bad.join("；")}`);
    else if (made || !ask) toast(made ? `都弄好了，有 ${made} 份收成了卷子，在下面“押题卷和历年真题”里` : "都弄好了");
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
  const p = usePick(shown.map((s) => s.id));
  const picked = shown.filter((s) => p.ids.includes(s.id));
  const gone = picked.filter((s) => s.can_delete);
  /** 要核对的：选了就只管选中的 */
  const wait = (picked.length ? picked : shown).filter((s) => s.status === "check");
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
    toast(bad ? `有 ${bad} 份没改成，再点一次` : status === "ok" ? `${done.length} 份都核对好了，做笔记能用了` : "改回要核对了", status === "ok" && done.length ? () => void check(done, "check") : undefined);
  }

  /** 选中的几份一起改叫什么、谁能用。改错了能撤销，撤销是各自改回原来的 */
  async function putAll(l: Source[], to: (s: Source) => { label?: string; exam_id?: string }, said: string) {
    setBusy(true);
    const r = await Promise.allSettled(l.map((s) => api(`/api/sources/${s.id}`, { method: "PATCH", json: to(s) })));
    const done = l.filter((_, i) => r[i].status === "fulfilled");
    const bad = l.length - done.length;
    await load();
    setBusy(false);
    if (said) p.clear();
    toast(bad ? `有 ${bad} 份没改成（别人传的改不了），其余 ${done.length} 份改好了` : said || "改回去了", said && done.length ? () => void putAll(done, (s) => ({ label: s.label, exam_id: s.exam_id }), "") : undefined);
  }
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
              正在更新第 {doing.n} / {doing.all} 份，{doing.say}。弄完之前别关这个页面
            </span>
          ) : (
            <>
              <span>
                {old.length > papers && `有 ${old.length - papers} 份资料是以前读的。更新以后，图片里的字会认成文字，题目也拆得更准。`}
                {!!papers && `有 ${papers} 份像是真题或押题卷，但题目和答案是分开收的。更新以后会配在一起，放到下面的卷子里。`}
                不用再传文件。
              </span>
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
        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="按谁能用来看">
          {[["all", `全部 ${list.length}`], ["", `通用 ${list.filter((s) => !s.exam_id).length}`], ...owners.map((o) => [o.id, `${o.name} ${o.n}`])].map(([k, t]) => (
            <button key={k} className="gh sm" aria-pressed={pickWho === k} onClick={() => setWho(k)}>
              {t}
            </button>
          ))}
        </div>
        <PickBar p={p} n={shown.length} unit="份">
          {!!wait.length && (
            <button className="gh sm" disabled={busy} onClick={() => setDlg({ t: "ok", l: wait })}>
              {p.ids.length ? `把选中的 ${wait.length} 份设成核对好了` : `一键核对 ${wait.length} 份`}
            </button>
          )}
          {!!picked.length && (
            <button className="gh sm" disabled={!gone.length} onClick={() => setDlg({ t: "del", l: gone })}>
              {gone.length ? `删除 ${gone.length} 份` : "选中的都是别人传的，删不了"}
            </button>
          )}
          {!!picked.length && (
            <select
              aria-label="选中的改成谁能用"
              className="!min-h-9 !w-auto !max-w-[190px] !py-1 !text-sm"
              value=""
              disabled={busy}
              onChange={(e) => {
                const v = e.target.value === "all" ? "" : e.target.value;
                const who = v ? `只给 ${exams.find((x) => x.id === v)?.name ?? "这个考试"}` : "所有考试通用";
                void putAll(picked, () => ({ exam_id: v }), `${picked.length} 份都改成了${who}`);
              }}
            >
              <option value="" disabled>
                选中的改成谁能用…
              </option>
              <option value="all">所有考试通用</option>
              {exams.map((x) => (
                <option key={x.id} value={x.id}>
                  只给 {x.name}
                </option>
              ))}
            </select>
          )}
          {!!picked.length && (
            <form
              className="flex items-center gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                const box = e.currentTarget.elements.namedItem("label") as HTMLInputElement;
                const v = box.value.replace(/[\s~:：]/g, "");
                if (!v) return;
                box.value = "";
                void putAll(picked, () => ({ label: v }), `${picked.length} 份都改叫“${v}”了，做笔记时排在同一行`);
              }}
            >
              <input name="label" aria-label="选中的都改叫什么" placeholder="选中的都改叫…" maxLength={12} disabled={busy} className="!min-h-9 !w-36 !py-1 !text-sm" />
              <button className="gh sm" disabled={busy}>
                改名
              </button>
            </form>
          )}
        </PickBar>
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
                <td className={CELL}>{p.box(s.id, s.name)}</td>
                <td className={CELL}>
                  <Link href={`/content/${s.id}`} className="text-[15px] font-semibold text-brand hover:underline">
                    {s.name}
                  </Link>
                  {doing?.id === s.id ? (
                    <span className="tag t2 ml-2">{doing.say}</span>
                  ) : s.maybe ? (
                    <button className="lk ml-2" onClick={() => setDlg({ t: "paper", s })}>
                      像一份卷子，收成卷子
                    </button>
                  ) : (
                    s.stale && <span className="tag t2 ml-2">以前读的，可以更新</span>
                  )}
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
                  {s.status === "check" && !!s.warns && <span className="ml-1.5 whitespace-nowrap text-[13px] text-muted">{s.warns} 处要留意</span>}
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
      {dlg?.t === "ok" && <CheckAll l={dlg.l} onClose={() => setDlg(null)} onOk={(l) => (setDlg(null), void check(l, "ok"))} />}
      {dlg?.t === "paper" && <ToPaper s={dlg.s} exams={exams} onClose={() => setDlg(null)} onDone={() => (setDlg(null), changed())} />}
      {dlg?.t === "edit" && <EditSource id={dlg.s.id} s={dlg.s} exams={exams} onClose={() => setDlg(null)} onDone={() => (setDlg(null), load())} />}
      {up && (
        <Upload
          exams={exams}
          labels={(list ?? []).map((x) => x.label)}
          onClose={() => setUp(false)}
          onDone={(ids, open) => {
            changed();
            if (open && ids[0]) router.push(`/content/${ids[0]}`);
          }}
        />
      )}
    </div>
  );
}

const CELL = "max-sm:flex max-sm:justify-between max-sm:gap-3 max-sm:!border-0 max-sm:!py-1 max-sm:before:text-[13px] max-sm:before:text-muted max-sm:before:content-[attr(data-l)]";

/** 一键核对：有提醒的先说清楚是哪几份，可以只核对没有提醒的 */
function CheckAll({ l, onOk, onClose }: { l: Source[]; onOk: (l: Source[]) => void; onClose: () => void }) {
  const warn = l.filter((s) => s.warns);
  const clean = l.filter((s) => !s.warns);
  return (
    <Dlg title={`这 ${l.length} 份都算核对好了？`} onClose={onClose}>
      <div className="st">
        {warn.length ? (
          <>
            <p>其中 {warn.length} 份有要留意的地方，点名字能打开看：</p>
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
          <p>这几份都没有要留意的地方。核对好以后，做笔记就能用了。</p>
        )}
        <div className="row">
          <button className="btn" onClick={() => onOk(l)}>
            {l.length} 份都核对好了
          </button>
          {!!warn.length && !!clean.length && (
            <button className="gh" onClick={() => onOk(clean)}>
              只核对没有提醒的 {clean.length} 份
            </button>
          )}
          <button className="gh" onClick={onClose}>
            先不核对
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
    <Dlg title="收成一份卷子" onClose={() => !busy && onClose()}>
      <form
        className="st"
        onSubmit={(e) => {
          e.preventDefault();
          act(async () => {
            const { paper: r } = await (await import("@/lib/reader/paper")).freshen(s.id, setSay, { exam, kind });
            toast(typeof r === "object" ? `收好了，认出 ${r.all} 道题，能用 ${r.good} 道` : "细看不是一份带答案的卷子，照旧按资料用");
            onDone();
          });
        }}
      >
        <p>“{s.name}”里的题目和答案会配在一起，出图时用卷子的版式。原来那份就不再单独抽了。</p>
        <Field label="给哪个考试用">
          <select value={exam} onChange={(e) => setExam(e.target.value)}>
            <option value="">选一个考试</option>
            {exams.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="哪一类">
          <select value={kind} onChange={(e) => setKind(e.target.value as PaperKind)}>
            <option value="zt">历年真题</option>
            <option value="yt">押题卷</option>
          </select>
        </Field>
        {err && <p className="bad">{err}</p>}
        <div className="row">
          <button className="btn" disabled={busy || !exams.some((x) => x.id === exam)}>
            {busy ? say || "正在收" : "收成卷子"}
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
            不是卷子，照旧
          </button>
        </div>
      </form>
    </Dlg>
  );
}

/** 押题卷和历年真题：只给那个考试用 */
function Papers() {
  const [kit, setKit] = useState<Kit | null>(null);
  const [dlg, setDlg] = useState<{ t: "del"; l: PaperInfo[] } | { t: "edit"; p: PaperInfo } | null>(null);
  const load = useCallback(() => api<{ kit: Kit }>("/api/wb/kit").then((j) => setKit(j.kit), () => {}), []);
  useEffect(() => {
    load();
  }, [load]);
  useChanged(load);
  const p = usePick((kit?.papers ?? []).map((x) => x.id));
  const gone = (kit?.papers ?? []).filter((x) => p.ids.includes(x.id) && x.can_delete);
  if (!kit) return null;
  return (
    <section className="mt-7">
      <h2 className="mb-1">押题卷和历年真题</h2>
      <p className="mb-3 text-[13.5px] text-muted">在这里传，或者做笔记时在“选内容”里传，都会自动认出来。只给那个考试用。</p>
      {!kit.papers.length ? (
        <div className="card text-sm text-muted">还没有卷子。</div>
      ) : (
        <>
        <PickBar p={p} n={kit.papers.length} unit="份">
          {!!p.ids.length && (
            <button className="gh sm" disabled={!gone.length} onClick={() => setDlg({ t: "del", l: gone })}>
              {gone.length ? `删除 ${gone.length} 份` : "选中的都是别人传的，删不了"}
            </button>
          )}
        </PickBar>
        <table className="table max-sm:block">
          <thead className="max-sm:hidden">
            <tr>
              <th className="w-10">{p.allBox}</th>
              <th>卷子</th>
              <th>哪一类</th>
              <th>考试</th>
              <th className="!text-right">能用的题</th>
              <th className="!text-right">已经用了</th>
              <th />
            </tr>
          </thead>
          <tbody className="max-sm:block">
            {kit.papers.map((x) => (
              <tr key={x.id} className="max-sm:block max-sm:border-b max-sm:border-line max-sm:py-2">
                <td className={CELL}>{p.box(x.id, x.title)}</td>
                <td className={`${CELL} font-semibold`}>{x.title}</td>
                <td className={CELL} data-l="哪一类">
                  {x.kind === "zt" ? "历年真题" : "押题卷"}
                </td>
                <td className={CELL} data-l="考试">
                  {x.exam}
                </td>
                <td className={`${CELL} sm:!text-right`} data-l="能用的题">
                  {x.order.length} / {x.total} 道
                  {x.redo && (
                    <button
                      className="lk ml-2"
                      title="带材料、带图的题以前读不了，现在材料和图会跟着题一起印"
                      onClick={async () => {
                        toast("正在重新读");
                        try {
                          const n = await (await import("@/lib/reader/paper")).reread(x.redo!.from, x);
                          await load();
                          toast(n == null ? "这份没读出来，原来的没动" : n > x.order.length ? `重新读好了，多了 ${n - x.order.length} 道能用的题` : "重新读好了，能用的题没变多（材料太长的、图夹在一行字中间的还用不了）");
                        } catch (e) {
                          toast((e as Error).message);
                        }
                      }}
                    >
                      有 {x.redo.n} 道带材料或带图的，重新读
                    </button>
                  )}
                </td>
                <td className={`${CELL} sm:!text-right`} data-l="已经用了">
                  {x.order.filter((q) => q.who).length} 道
                </td>
                <td className={`${CELL} sm:!text-right`}>
                  <button className="lk" onClick={() => setDlg({ t: "edit", p: x })}>
                    修改
                  </button>
                  {x.can_delete && (
                    <button className="lk ml-3" onClick={() => setDlg({ t: "del", l: [x] })}>
                      删除
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </>
      )}
      {dlg?.t === "del" && <Del kind="paper" items={dlg.l.map((x) => ({ id: x.id, name: x.title }))} onClose={() => setDlg(null)} onDone={p.clear} />}
      {dlg?.t === "edit" && <EditPaper p={dlg.p} exams={kit.exams} onClose={() => setDlg(null)} onDone={() => (setDlg(null), load())} />}
    </section>
  );
}
