"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Del } from "@/components/wb/del";
import { api } from "@/lib/api";
import { KIND_LABEL, STATUS, TEXT_KINDS, type Kind, type PieceBody, type PieceRow, type SourceDetail } from "@/lib/sourceTypes";
import { fileUrl } from "@/lib/ticketTypes";
import Rich from "./Rich";

/** 核对一份资料：左边原文件，右边拆出来的内容，一页对一页 */
export default function SourceClient({ id }: { id: string }) {
  const router = useRouter();
  const url = `/api/sources/${id}`;
  const [d, setD] = useState<SourceDetail | null>(null);
  const [err, setErr] = useState("");
  const [gone, setGone] = useState("");
  const [page, setPage] = useState(1);
  const [at, setAt] = useState<number | null>(null);
  const [only, setOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  const [redo, setRedo] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const waiting = useRef(new Map<number, { left: number; saved: PieceRow }>());
  const load = useCallback(() => api<SourceDetail>(url).then((j) => (setD(j), setGone("")), (e) => setGone(e.message)), [url]);
  useEffect(() => {
    load();
    // 页码记在网址里，刷新、返回都停在原来那一页
    const read = () => setPage(Math.max(1, Number(new URLSearchParams(location.search).get("p")) || 1));
    read();
    addEventListener("popstate", read);
    return () => removeEventListener("popstate", read);
  }, [load]);
  useEffect(() => {
    // 正改着就刷新或者关网页：先存，没存完就问一声
    const ask = (e: BeforeUnloadEvent) => {
      (document.activeElement as HTMLElement | null)?.blur?.();
      if (waiting.current.size) e.preventDefault();
    };
    addEventListener("beforeunload", ask);
    return () => removeEventListener("beforeunload", ask);
  }, []);

  const go = useCallback((n: number, focus: number | null = null) => {
    setPage(n);
    setAt(focus);
    window.history.replaceState(null, "", `${location.pathname}?p=${n}`);
    box.current?.scrollTo({ top: 0 });
  }, []);

  const warns = useMemo(() => d?.pieces.filter((p) => p.warn && !p.off) ?? [], [d]);
  if (!d) return <div className="card text-sm text-muted">{gone ? `${gone}。` : "加载中…"}{gone && <Link href="/content" className="text-brand">返回内容</Link>}</div>;
  const { source: s, pages, pieces } = d;
  const now = Math.min(page, s.pages);
  const view = pages.find((p) => p.page === now);
  const shown = only ? warns : pieces.filter((p) => p.page === now);
  const spot = at === null ? null : pieces.find((p) => p.n === at);

  /** 先把画面改好，再排队一个一个存，连着改几处也不会互相盖掉 */
  function save(p: PieceRow, json: Record<string, unknown>) {
    setErr("");
    const put = (row: PieceRow) => setD((o) => o && { ...o, pieces: o.pieces.map((x) => (x.n === p.n ? row : x)) });
    const w = waiting.current.get(p.n) ?? { left: 0, saved: p };
    w.left++;
    waiting.current.set(p.n, w);
    if (!json.undo) put({ ...p, body: (json.body as PieceBody) ?? p.body, t: (json.t as Kind) ?? p.t, off: (json.off as boolean) ?? p.off });
    queue.current = queue.current.then(async () => {
      try {
        w.saved = (await api<{ piece: PieceRow }>(`${url}/pieces/${p.n}`, { method: "PATCH", json })).piece;
      } catch (e) {
        setErr(`第 ${p.page} 页有一处没存上：${(e as Error).message}`);
      }
      if (--w.left) return;
      waiting.current.delete(p.n);
      put(w.saved); // 没存上的，换回存着的样子
    });
  }
  async function patch(json: Record<string, unknown>) {
    setErr("");
    setBusy(true);
    await api(url, { method: "PATCH", json }).then(load, (e) => setErr(e.message));
    setBusy(false);
  }

  /** 用新的读法重新读一遍。原文件留着的直接读，没留的让人再选一次 */
  async function again(file?: File) {
    setErr("");
    setRedo("正在打开");
    try {
      const f = file ?? new File([await (await fetch(fileUrl(s.file))).blob()], `${s.name}.pdf`, { type: "application/pdf" });
      const { uploadPdf } = await import("@/lib/reader/upload");
      const r = await uploadPdf(f, s.name, setRedo, () => false);
      if (r.id === id) await load();
      else router.push(`/content/${r.id}`);
      if (r.kept) setErr("旧的那份改过字，先留着，不要了就到素材库里删掉");
      else if (file && !r.again && !r.existed && r.id !== id) setErr("这不是同一个文件，按新资料存了");
    } catch (e) {
      setErr((e as Error).message);
    }
    setRedo("");
  }

  return (
    <div>
      {s.stale && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#fbf0dc] px-4 py-3 text-sm text-[#8a5200]">
          <span>{redo || "这份是用旧的读法读的。新读法会把图片里的字认成文字，题目也读得更全。"}</span>
          {!redo &&
            (s.file ? (
              <button className="btn-ghost" onClick={() => void again()}>
                重新读一遍
              </button>
            ) : (
              <label className="btn-ghost cursor-pointer">
                选原来的 PDF，重新读
                <input
                  type="file"
                  accept=".pdf"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) void again(f);
                  }}
                />
              </label>
            ))}
        </div>
      )}
      <div className="mb-[18px] flex flex-wrap items-start justify-between gap-x-4 gap-y-2.5">
        <div className="min-w-0">
          <Link href="/content" className="inline-flex min-h-8 items-center text-[15px] font-semibold text-brand hover:underline">
            返回内容
          </Link>
          <h2 className="text-xl font-bold leading-snug">
            <input
              aria-label="资料名字"
              className="-ml-1.5 w-[min(560px,80vw)] rounded-md border border-transparent bg-transparent px-1.5 outline-none hover:border-line focus:border-brand focus:bg-white"
              defaultValue={s.name}
              key={s.name}
              maxLength={60}
              onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && e.currentTarget.blur()}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (!v) e.target.value = s.name;
                else if (v !== s.name) void patch({ name: v });
              }}
            />
          </h2>
          <p className="text-[13.5px] text-muted">
            共 {s.pages} 页，{s.missing ? <b className="text-brand">有 {[...s.missing].length} 个字没放进来：{s.missing.slice(0, 30)}</b> : `原文 ${s.total.toLocaleString("zh-CN")} 个字都读到了，一个没漏`}
            {!!s.blank.length && <b className="text-brand">。第 {s.blank.join("、")} 页是图，没有文字</b>}
            {!!s.ocr.length && <b className="text-brand">。{s.ocr.length === s.pages ? "整份" : `第 ${s.ocr.slice(0, 20).join("、")}${s.ocr.length > 20 ? " 等" : ""} 页`}是看图认出来的字，可能有错字，对着原页看一遍</b>}
            {s.checked_at && `。${s.checker ?? "已删除的成员"} ${s.checked_at.slice(0, 10)} 核对过`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`tag ${STATUS[s.status].tone}`}>{STATUS[s.status].text}</span>
          {s.status === "ok" ? (
            <button className="btn-ghost min-h-[42px]" disabled={busy} onClick={() => patch({ status: "check" })}>
              要重新核对
            </button>
          ) : (
            <button className="btn min-h-[42px]" disabled={busy} onClick={() => patch({ status: "ok" })}>
              核对完了，可以用
            </button>
          )}
          {s.can_delete && (
            <button
              className="min-h-[42px] px-2 text-sm text-muted hover:text-brand"
              onClick={() => setDel(true)}
            >
              删除
            </button>
          )}
        </div>
      </div>
      {del && <Del kind="src" items={[{ id, name: s.name }]} onClose={() => setDel(false)} onDone={() => router.replace("/content")} />}
      {err && (
        <div role="alert" className="fixed bottom-5 left-1/2 z-30 w-max max-w-[92vw] -translate-x-1/2 rounded-lg border border-brand bg-white px-4 py-3 text-sm text-brand shadow-lg">
          {err}
        </div>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className="lg:sticky lg:top-4">
          <div className="mb-2 flex min-h-9 flex-wrap items-center justify-between gap-2">
            <h3 className="text-[15px] font-bold">原文件第 {now} 页</h3>
            <div className="flex items-center gap-1.5">
              <button className="btn-ghost !py-1.5" disabled={now <= 1} onClick={() => (setOnly(false), go(now - 1))}>
                上一页
              </button>
              <label className="flex items-center gap-1 text-sm text-muted">
                <input
                  aria-label="去第几页"
                  className="input !w-14 !px-1 !py-1.5 text-center"
                  inputMode="numeric"
                  key={now}
                  defaultValue={now}
                  onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                  onBlur={(e) => {
                    const n = Math.min(s.pages, Math.max(1, Math.trunc(Number(e.target.value)) || now));
                    e.target.value = String(n);
                    if (n === now) return;
                    setOnly(false);
                    go(n);
                  }}
                />
                / {s.pages}
              </label>
              <button className="btn-ghost !py-1.5" disabled={now >= s.pages} onClick={() => (setOnly(false), go(now + 1))}>
                下一页
              </button>
            </div>
          </div>
          {view ? (
            <div className="relative overflow-hidden rounded-md border border-line bg-white" style={{ aspectRatio: `${view.w}/${view.h}` }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img key={view.path} src={fileUrl(view.path)} alt={`原文件第 ${now} 页`} className="block w-full" />
              {spot && spot.page === now && (
                <i
                  aria-hidden
                  className="pointer-events-none absolute rounded border-2 border-[#1f5fa8] bg-[#1f5fa8]/8"
                  style={{ left: `${((spot.body.box.x0 - 4) / view.w) * 100}%`, top: `${((spot.body.box.y0 - 3) / view.h) * 100}%`, width: `${((spot.body.box.x1 - spot.body.box.x0 + 8) / view.w) * 100}%`, height: `${((spot.body.box.y1 - spot.body.box.y0 + 6) / view.h) * 100}%` }}
                />
              )}
            </div>
          ) : (
            <div className="card text-sm text-muted">这一页没有原图。Word 资料都这样，核对时打开原来的 Word 对着看，里面的图片和公式没有收进来</div>
          )}
        </section>
        <section>
          <div className="mb-2 flex min-h-9 flex-wrap items-center justify-between gap-2">
            <h3 className="text-[15px] font-bold">拆出来的内容，点一句可以改</h3>
            {(!!warns.length || only) && (
              <button className="btn-ghost !py-1.5" aria-pressed={only} onClick={() => (setOnly(!only), setAt(null))}>
                {only ? "看这一页" : `要留意的 ${warns.length} 处`}
              </button>
            )}
          </div>
          <div ref={box} className="overflow-auto rounded-lg border border-line bg-white lg:max-h-[calc(100vh-7rem)]">
            {shown.map((p) => (
              <Row
                key={p.n}
                p={p}
                on={at === p.n}
                where={only}
                pick={() => {
                  setAt(p.n);
                  if (p.page !== now) {
                    setPage(p.page);
                    window.history.replaceState(null, "", `${location.pathname}?p=${p.page}`);
                  }
                }}
                save={(j) => save(p, j)}
              />
            ))}
            {!shown.length && <p className="p-4 text-sm text-muted">{only ? "没有要留意的了。" : "这一页没有单独的内容，可能接在上一页最后一段里。"}</p>}
          </div>
        </section>
      </div>
    </div>
  );
}

const LOOK: Partial<Record<Kind, string>> = { h0: "text-lg font-bold", h1: "text-[17px] font-bold", h2: "text-base font-bold", h3: "font-bold", ex: "font-bold" };

function Row({ p, on, where, pick, save }: { p: PieceRow; on: boolean; where: boolean; pick: () => void; save: (json: Record<string, unknown>) => void }) {
  const { body, t } = p;
  const name = `第 ${p.page} 页的${KIND_LABEL[t]}`;
  const set = (b: Partial<PieceBody>) => save({ body: { ...body, ...b } });
  const text = (s: string, label: string, put: (s: string) => void, cls = "", multi = false) => <Rich s={s} im={body.im} label={label} onSave={put} onFocus={pick} className={cls} multi={multi} />;
  const small = "min-h-8 shrink-0 whitespace-nowrap px-1.5 text-[13px] text-muted hover:text-brand";
  return (
    <div className={`group border-b border-line px-3.5 py-2 text-[15px] leading-relaxed last:border-b-0 ${on ? "bg-[#f6f9fd]" : ""}`} data-n={p.n} onClick={pick}>
      <div className="mb-0.5 flex flex-wrap items-center gap-x-1 text-[13px] text-muted">
        {where && <span className="mr-1">第 {p.page} 页</span>}
        {t in TEXT_KINDS ? (
          <select aria-label="这一段是什么" className="-ml-1 min-h-8 rounded border-0 bg-transparent px-0.5 text-[13px] text-muted hover:text-ink" value={t} onFocus={pick} onChange={(e) => save({ t: e.target.value })}>
            {Object.entries(TEXT_KINDS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        ) : (
          <span>{KIND_LABEL[t]}</span>
        )}
        {p.edited && <span className="tag t3 ml-1 !py-0">改过</span>}
        {p.off && <span className="tag ml-1 !py-0">不用</span>}
        {p.warn && <span className="tag t2 ml-1 !whitespace-normal !py-0">{p.warn}</span>}
        <span className="ml-auto flex">
          {p.warn && (
            <button className={small} onClick={() => save({ seen: true })}>
              看过了
            </button>
          )}
          {p.edited && (
            <button className={small} onClick={() => save({ undo: true })}>
              还原
            </button>
          )}
          <button className={small} onClick={() => save({ off: !p.off })}>
            {p.off ? "要用" : "不用"}
          </button>
        </span>
      </div>
      <div className={p.off ? "opacity-45" : ""}>
        {body.g ? (
          <div className="overflow-x-auto pb-1">
            <table className="w-full border-collapse text-sm">
              <tbody>
                {body.g.map((r, i) => (
                  <tr key={i} className={i ? "" : "bg-[#eef3f9] font-bold"}>
                    {r.map((c, k) => {
                      if (c === null) return null;
                      let span = 1;
                      while (r[k + span] === null) span++;
                      return (
                        <td key={k} colSpan={span} style={{ width: `${body.w?.slice(k, k + span).reduce((a, b) => a + b, 0) ?? 0}%` }} className="border border-line p-0 align-top">
                          {text(c, `${name}第 ${i + 1} 行第 ${k + 1} 格`, (v) => set({ g: body.g!.map((x, a) => x.map((y, b) => (a === i && b === k ? v : y))) }), "min-h-9 px-2 py-1.5", true)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : body.q ? (
          <div className="space-y-1">
            <div className="flex gap-1">
              <b className="shrink-0">{body.q.n}.</b>
              {text(body.q.s, `第 ${body.q.n} 题题干`, (v) => set({ q: { ...body.q!, s: v } }), "flex-1")}
            </div>
            {body.q.o.map((o, i) => (
              <div key={i} className={`flex gap-1 ${body.q!.a.includes("ABCDE"[i]) ? "font-bold text-brand" : ""}`}>
                <span className="shrink-0">{"ABCDE"[i]}.</span>
                {text(o, `第 ${body.q!.n} 题选项 ${"ABCDE"[i]}`, (v) => set({ q: { ...body.q!, o: body.q!.o.map((x, k) => (k === i ? v : x)) } }), "flex-1")}
              </div>
            ))}
            {(["a", "e", "x"] as const).map(
              (k) =>
                (k === "a" || body.q![k]) && (
                  <div key={k} className="flex gap-1">
                    <span className="shrink-0 text-muted">{{ a: "答案", e: "解析", x: "拓展" }[k]}</span>
                    {text(body.q![k], `第 ${body.q!.n} 题${{ a: "答案", e: "解析", x: "拓展" }[k]}`, (v) => set({ q: { ...body.q!, [k]: k === "a" ? v.replace(/\[.*?\]|\s/g, "").toUpperCase() : v } }), "flex-1")}
                  </div>
                ),
            )}
          </div>
        ) : t === "img" ? (
          body.im?.[0]?.path ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={fileUrl(body.im[0].path)} alt="照原文截的图" className="max-h-72 max-w-full" style={{ width: (body.im[0].x1 - body.im[0].x0) * 1.35 }} />
          ) : (
            <span className="text-sm text-muted">这张图没存下来</span>
          )
        ) : (
          <div className="flex gap-2">
            {body.lab && <span className="tag mt-0.5 h-fit shrink-0 bg-[#8a7ba8] text-white">{body.lab}</span>}
            {text(body.s, name, (v) => set({ s: v }), `flex-1 ${LOOK[t] ?? ""}`)}
          </div>
        )}
      </div>
    </div>
  );
}
