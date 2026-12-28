"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useBusy } from "./useBusy";

/** tag 是猜出来的叫什么、给谁用；ask 是没认准，要人看一眼 */
type Row = { name: string; state: "wait" | "run" | "ok" | "old" | "bad"; say: string; id?: string; tag?: { label: string; exam_id: string }; ask?: boolean };
/** 在哪个类目里传的：认成通用的资料就归到这个类目 */
type Into = { id: string; name: string } | null;
const CHIPS = ["公基", "行测", "时政", "企业文化", "本地时政", "特色知识", "省情", "市情"];
const TONE = { wait: "text-muted", run: "text-ink", ok: "text-[#1e6b45]", old: "text-[#8a5200]", bad: "text-brand" };

/** 传资料：可以一次选几份，一份一份读 */
export default function Upload({ exams, labels, cat = null, exam = "", onClose, onDone }: { exams: { id: string; name: string }[]; labels: string[]; cat?: Into; exam?: string; onClose: () => void; onDone: (ids: string[], open: boolean) => void }) {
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
    if (list.some((f) => /\.doc$/i.test(f.name))) return setErr("暂不支持旧版 .doc 格式，请在 Word 中另存为 .docx 后上传。");
    const files = list.filter((f) => f.type === "application/pdf" || /\.(pdf|docx)$/i.test(f.name));
    if (!files.length) return setErr("仅支持 PDF 和 Word 文件。");
    setErr("");
    stop.current = false;
    const now: Row[] = files.map((f) => ({ name: f.name.replace(/\.(pdf|docx)$/i, "").slice(0, 60), state: "wait", say: "等待中" }));
    const set = (i: number, r: Partial<Row>) => {
      now[i] = { ...now[i], ...r };
      setRows([...now]); // 切走了也记着，回来看到的不会一直是“正在存”
    };
    setRows([...now]);
    const { uploadPdf, pdfLines, Stopped } = await import("@/lib/reader/upload");
    const { guessSource } = await import("@/lib/reader/guess");
    for (const [i, f] of files.entries()) {
      if (stop.current) {
        set(i, { state: "bad", say: "未上传" });
        continue;
      }
      set(i, { state: "run", say: "正在读取" });
      try {
        const word = /\.docx$/i.test(f.name) ? await import("@/lib/reader/word") : null;
        const doc = word ? await word.readWord(f) : null;
        // 先读出字来，猜这份叫什么、给谁用；PDF 只读这一次，下面存的时候接着用
        const g = await guessSource(now[i].name, doc ? doc.lines : await pdfLines(f, (say) => set(i, { say })), exams, labels);
        // 在某个考试下面传的：认不出归属就算这个考试的专属资料。认成通用的，归到当前类目
        const exam_id = g.exam_id || (exam && !g.sure ? exam : "");
        const more = { label: g.label, exam_id, ...(!exam_id && cat && { cats: [cat.id] }) };
        const r = word ? await word.uploadWord(doc!, now[i].name, more) : await uploadPdf(f, now[i].name, (say) => set(i, { say }), () => stop.current, more);
        set(i, r.existed ? { state: "old", say: r.name === now[i].name ? "该文件已上传过，无需重复上传" : `该文件已上传过，名称为“${r.name}”`, id: r.id } : { state: "ok", say: "again" in r && r.again ? "已按新的识别方式重新读取，并替换旧版本" : "kept" in r && r.kept ? "已按新的识别方式重新读取。旧版本有人工修改，暂时保留，可手动删除" : "已读取，可直接使用", id: r.id });
        // 新传的：猜的名字和归属摆出来，不对当场改
        if (!r.existed && !("again" in r && r.again) && !("kept" in r && r.kept)) set(i, { tag: { label: more.label, exam_id }, ask: false });
        // 是真题或押题卷的，直接收成卷子，题目和答案配在一起
        const p = await (await import("@/lib/reader/paper")).toPaper(r.id, { exams });
        if (p !== "no") set(i, { tag: undefined, ask: false });
        if (typeof p === "object") set(i, { state: "ok", id: undefined, say: `识别为${p.kind === "zt" ? "历年真题" : "押题卷"}，已归入试卷。共识别 ${p.all} 道题，可用 ${p.good} 道` });
        else if (p === "exam") set(i, { state: "old", id: undefined, say: "识别为试卷，但未能确定所属考试。请关闭本窗口，在该资料名称旁点击“转为试卷”并选择考试" });
      } catch (e) {
        set(i, { state: "bad", say: e instanceof Stopped ? "已停止，未保存" : (e as Error).message });
      }
    }
    const ids = now.flatMap((r) => (r.id ? [r.id] : []));
    if (live.current) onDone(ids, now.length === 1 && now[0].state === "ok" && !now[0].ask);
  }

  /** 改叫什么、给谁用，当场存 */
  const put = (i: number, json: { label?: string; exam_id?: string; cats?: string[] }) => {
    const r = rows[i];
    if (!r?.id || !r.tag) return;
    setRows((l) => l.map((x, k) => (k === i ? { ...x, tag: { label: json.label ?? x.tag!.label, exam_id: json.exam_id ?? x.tag!.exam_id }, ask: false } : x)));
    api(`/api/sources/${r.id}`, { method: "PATCH", json }).then(() => onDone([], false), (e: Error) => setErr(`“${r.name}”修改失败：${e.message}`));
  };

  return (
    <dialog
      ref={box}
      aria-label="上传资料"
      className="m-auto w-[min(560px,94vw)] rounded-xl p-[22px] text-ink backdrop:bg-black/55"
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return; // 选文件时点了取消，也会冒到这里，不能把框关掉
        e.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">上传资料</h2>
        <button type="button" className="btn-ghost" onClick={() => (busy ? (stop.current = true) : onClose())}>
          {busy ? "停止" : "关闭"}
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
        拖拽文件到此处，或点击选择。支持 PDF、Word，可一次选择多份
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
                  自动归类结果，可修改：
                  <input
                    aria-label={`${r.name}的栏目名称`}
                    className="input !min-h-9 !w-28 !py-1 !text-sm"
                    list="up-labels"
                    maxLength={12}
                    placeholder="栏目，如 企业文化"
                    defaultValue={r.tag.label}
                    key={r.tag.label}
                    onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && e.currentTarget.blur()}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v && v !== r.tag!.label) put(i, { label: v });
                      else e.target.value = r.tag!.label;
                    }}
                  />
                  <select aria-label={`${r.name}的适用范围`} className="input !min-h-9 !w-auto !max-w-[220px] !py-1 !text-sm" value={r.tag.exam_id} onChange={(e) => put(i, e.target.value ? { exam_id: e.target.value } : { exam_id: "", ...(cat && { cats: [cat.id] }) })}>
                    <option value="">{cat ? `“${cat.name}”类目通用` : "类目通用"}</option>
                    {exams.map((x) => (
                      <option key={x.id} value={x.id}>
                        仅限 {x.name}
                      </option>
                    ))}
                  </select>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[13px] text-muted">文字读取、图片识别和分段均在本机完成，不联网。扫描件也可上传，每页约需几秒到十几秒。{busy ? "读取完成前请勿关闭本页面。" : "同一文件重复上传只保留一份。上传后即可使用，无需逐份核对。"}</p>
    </dialog>
  );
}
