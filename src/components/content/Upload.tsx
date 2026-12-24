"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useBusy } from "./useBusy";

/** tag 是猜出来的叫什么、给谁用；ask 是没认准，要人看一眼 */
type Row = { name: string; state: "wait" | "run" | "ok" | "old" | "bad"; say: string; id?: string; tag?: { label: string; exam_id: string }; ask?: boolean };
const CHIPS = ["公基", "行测", "时政", "企业文化", "本地时政", "特色知识", "省情", "市情"];
const TONE = { wait: "text-muted", run: "text-ink", ok: "text-[#1e6b45]", old: "text-[#8a5200]", bad: "text-brand" };

/** 传资料：可以一次选几份，一份一份读 */
export default function Upload({ exams, labels, onClose, onDone }: { exams: { id: string; name: string }[]; labels: string[]; onClose: () => void; onDone: (ids: string[], open: boolean) => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const stop = useRef(false);
  const live = useRef(true);
  const [rows, setRows] = useState<Row[]>([]);
  const [err, setErr] = useState("");
  const [over, setOver] = useState(false);
  const busy = rows.some((r) => r.state === "wait" || r.state === "run");
  useBusy(busy);
  useEffect(() => {
    live.current = true;
    if (!box.current?.open) box.current?.showModal();
    return () => {
      live.current = false;
      stop.current = true; // 页面切走就停，没传完的会自己清掉
    };
  }, []);

  async function start(list: File[]) {
    if (busy || !list.length) return;
    if (list.some((f) => /\.doc$/i.test(f.name))) return setErr("老格式的 .doc 读不了，先在 Word 里另存为 .docx 再传。");
    const files = list.filter((f) => f.type === "application/pdf" || /\.(pdf|docx)$/i.test(f.name));
    if (!files.length) return setErr("这里只收 PDF 和 Word。");
    setErr("");
    stop.current = false;
    const now: Row[] = files.map((f) => ({ name: f.name.replace(/\.(pdf|docx)$/i, "").slice(0, 60), state: "wait", say: "排队" }));
    const set = (i: number, r: Partial<Row>) => {
      now[i] = { ...now[i], ...r };
      setRows([...now]); // 切走了也记着，回来看到的不会一直是“正在存”
    };
    setRows([...now]);
    const { uploadPdf, pdfLines, Stopped } = await import("@/lib/reader/upload");
    const { guessSource } = await import("@/lib/reader/guess");
    for (const [i, f] of files.entries()) {
      if (stop.current) {
        set(i, { state: "bad", say: "没传" });
        continue;
      }
      set(i, { state: "run", say: "正在打开" });
      try {
        const word = /\.docx$/i.test(f.name) ? await import("@/lib/reader/word") : null;
        const doc = word ? await word.readWord(f) : null;
        // 先读出字来，猜这份叫什么、给谁用；PDF 只读这一次，下面存的时候接着用
        const g = await guessSource(now[i].name, doc ? doc.lines : await pdfLines(f, (say) => set(i, { say })), exams, labels);
        const more = { label: g.label, exam_id: g.exam_id };
        const r = word ? await word.uploadWord(doc!, now[i].name, more) : await uploadPdf(f, now[i].name, (say) => set(i, { say }), () => stop.current, more);
        set(i, r.existed ? { state: "old", say: r.name === now[i].name ? "已经传过，不用再传" : `已经传过，叫“${r.name}”`, id: r.id } : { state: "ok", say: "again" in r && r.again ? "用新的读法重新读了，旧的已经换掉，去核对" : "kept" in r && r.kept ? "用新的读法重新读了。旧的那份改过字，先留着，不要了就删掉" : "读好了，去核对", id: r.id });
        // 新传的：猜的名字和归属摆出来，不对当场改
        if (!r.existed && !("again" in r && r.again) && !("kept" in r && r.kept)) set(i, { tag: more, ask: !g.sure });
        // 是真题或押题卷的，直接收成卷子，题目和答案配在一起
        const p = await (await import("@/lib/reader/paper")).toPaper(r.id, { exams });
        if (p !== "no") set(i, { tag: undefined, ask: false });
        if (typeof p === "object") set(i, { state: "ok", id: undefined, say: `是一份${p.kind === "zt" ? "历年真题" : "押题卷"}，已经收成卷子。认出 ${p.all} 道题，能用 ${p.good} 道` });
        else if (p === "exam") set(i, { state: "old", id: undefined, say: "是一份卷子。关掉这个框，在它名字旁边点“收成卷子”，选好给哪个考试用" });
      } catch (e) {
        set(i, { state: "bad", say: e instanceof Stopped ? "停下了，没有保存" : (e as Error).message });
      }
    }
    const ids = now.flatMap((r) => (r.id ? [r.id] : []));
    if (live.current) onDone(ids, now.length === 1 && now[0].state === "ok" && !now[0].ask);
  }

  /** 改叫什么、给谁用，当场存 */
  const put = (i: number, json: { label?: string; exam_id?: string }) => {
    const r = rows[i];
    if (!r?.id || !r.tag) return;
    setRows((l) => l.map((x, k) => (k === i ? { ...x, tag: { ...x.tag!, ...json }, ask: false } : x)));
    api(`/api/sources/${r.id}`, { method: "PATCH", json }).then(() => onDone([], false), (e: Error) => setErr(`“${r.name}”没改成：${e.message}`));
  };

  return (
    <dialog
      ref={box}
      aria-label="传一份资料"
      className="m-auto w-[min(560px,94vw)] rounded-xl p-[22px] text-ink backdrop:bg-black/55"
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return; // 选文件时点了取消，也会冒到这里，不能把框关掉
        e.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">传一份资料</h2>
        <button type="button" className="btn-ghost" onClick={() => (busy ? (stop.current = true) : onClose())}>
          {busy ? "停下" : "关闭"}
        </button>
      </div>
      <label
        className={`mt-3.5 grid min-h-24 cursor-pointer place-content-center rounded-lg border-2 border-dashed p-4 text-center text-sm text-muted focus-within:outline-2 focus-within:outline-brand hover:border-ink ${over ? "border-brand bg-brand-soft" : "border-[#c3c3bc]"} ${busy ? "pointer-events-none opacity-50" : ""}`}
        onDragOver={(e) => (e.preventDefault(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void start([...e.dataTransfer.files]);
        }}
      >
        点这里选 PDF 或 Word，或者把文件拖进来。可以一次选几份
        <input
          type="file"
          accept=".pdf,.docx"
          multiple
          disabled={busy}
          className="sr-only"
          onChange={(e) => {
            const l = [...(e.target.files ?? [])];
            e.target.value = ""; // 同一份再选一次也要有反应
            void start(l);
          }}
        />
      </label>
      {err && (
        <p role="alert" className="mt-3 text-sm text-brand">
          {err}
        </p>
      )}
      <datalist id="up-labels">
        {[...new Set([...labels.filter((l) => l && l !== "其他"), ...CHIPS])].map((l) => (
          <option key={l} value={l} />
        ))}
      </datalist>
      {!!rows.length && (
        <ul className="mt-3.5 divide-y divide-line rounded-lg border border-line" aria-live="polite">
          {rows.map((r, i) => (
            <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 px-3.5 py-2.5 text-sm">
              <b className="min-w-0 break-all">{r.name}</b>
              <span className={TONE[r.state]}>{r.say}</span>
              {r.tag && r.id && (
                <span className={`flex w-full flex-wrap items-center gap-2 pt-1.5 text-[13.5px] ${r.ask ? "text-[#8a5200]" : "text-muted"}`}>
                  {r.ask ? (r.tag.label ? "没认出给哪个考试用，选一下：" : "没认出是哪一类，起个名字：") : "猜的，不对就改："}
                  <input
                    aria-label={`${r.name}叫什么`}
                    className="input !min-h-9 !w-28 !py-1 !text-sm"
                    list="up-labels"
                    maxLength={12}
                    placeholder="比如 企业文化"
                    defaultValue={r.tag.label}
                    key={r.tag.label}
                    onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && e.currentTarget.blur()}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v && v !== r.tag!.label) put(i, { label: v });
                      else e.target.value = r.tag!.label;
                    }}
                  />
                  <select aria-label={`${r.name}谁能用`} className="input !min-h-9 !w-auto !max-w-[220px] !py-1 !text-sm" value={r.tag.exam_id} onChange={(e) => put(i, { exam_id: e.target.value })}>
                    <option value="">所有考试通用</option>
                    {exams.map((x) => (
                      <option key={x.id} value={x.id}>
                        只给 {x.name}
                      </option>
                    ))}
                  </select>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[13px] text-muted">读文字、看图认字、分段都在你这台电脑上完成，不联网。扫描件也能传，一页要几秒到十几秒。{busy ? "读完之前别关这个页面。" : "同一份传两次只留一份，以前读得不好的会换成新读的。真题和押题卷会自动认出来，收到下面的卷子里。"}</p>
    </dialog>
  );
}
