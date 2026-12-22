"use client";
import { useRef, useState } from "react";
import { api } from "@/lib/api";
import { SHARED, type Shared } from "@/lib/ticketTypes";

const MAX_PAGES = 200;

/** 导入资料包（PDF 自动拆页），或者往共性内容里加页 */
export default function Import({ to, onClose, onDone }: { to: "pack" | Shared; onClose: () => void; onDone: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [target, setTarget] = useState<"pack" | Shared>(to);
  const [name, setName] = useState("");
  const [fits, setFits] = useState("");
  const [range, setRange] = useState("");
  const [state, setState] = useState("");
  const [err, setErr] = useState("");
  const stop = useRef(false);
  const busy = !!state;

  function choose(list: FileList | null) {
    const ok = [...(list ?? [])].filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name) || f.type.startsWith("image/"));
    if (!ok.length) return setErr("选 PDF 或者图片。Word 先另存为 PDF");
    setErr("");
    setFiles(ok);
    if (!name) setName(ok[0].name.replace(/\.\w+$/, "").slice(0, 60));
  }

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setState("正在打开…");
    stop.current = false;
    let packId = "";
    let done = 0;
    const send = async (file: File, label: string, text: string) => {
      const form = new FormData();
      form.append("file", file);
      form.append("label", label);
      form.append("text", text);
      if (target === "pack") {
        packId ||= (await api<{ id: string }>("/api/materials", { json: { name, fits } })).id;
        form.append("pack_id", packId);
      } else form.append("shared", target);
      await api("/api/materials/pages", { form });
      done++;
    };
    try {
      for (const f of files) {
        if (f.type.startsWith("image/")) {
          setState(`正在存第 ${done + 1} 张…`);
          await send(f, f.name.replace(/\.\w+$/, ""), "");
          continue;
        }
        const { openPdf } = await import("@/lib/pdf");
        const pdf = await openPdf(f);
        try {
          const [from, until] = pick(range, pdf.count);
          if (until - from + 1 > MAX_PAGES) throw new Error(`这份有 ${pdf.count} 页，一次最多拆 ${MAX_PAGES} 页，填一下只要哪几页`);
          for (let n = from; n <= until && !stop.current; n++) {
            setState(`正在拆第 ${n - from + 1} / ${until - from + 1} 页…`);
            const p = await pdf.page(n);
            await send(p.file, p.label, p.text);
          }
        } finally {
          pdf.close();
        }
        if (stop.current) break;
      }
      onDone();
      onClose();
    } catch (e) {
      setErr((e as Error).message + (done ? `。前面 ${done} 页已经存好了` : ""));
      setState("");
      if (done) onDone();
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4" onClick={() => !busy && onClose()}>
      <form role="dialog" aria-label="导入素材" className="card w-full max-w-md space-y-3" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === "Escape" && !busy && onClose()} onSubmit={start}>
        <h2 className="text-lg font-bold">{to === "pack" ? "导入资料包" : `往「${to}」里加页`}</h2>
        <label
          className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-line bg-paper p-4 text-center text-sm focus-within:border-brand"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (!busy) choose(e.dataTransfer.files);
          }}
        >
          <input type="file" multiple accept="application/pdf,.pdf,image/png,image/jpeg,image/webp" className="sr-only" disabled={busy} onChange={(e) => choose(e.target.files)} />
          <b>{files.length ? files.map((f) => f.name).join("、") : "把 PDF 拖进来，或点这里选"}</b>
          <span className="text-xs text-muted">PDF 会拆成一页一张 3:4 的图，也可以直接选多张图片</span>
        </label>
        <fieldset disabled={busy} className="space-y-3">
          <label className="block">
            <span className="label">放到哪里</span>
            <select className="input" value={target} onChange={(e) => setTarget(e.target.value as "pack" | Shared)}>
              <option value="pack">资料包（某个考试用的）</option>
              {Object.keys(SHARED).map((s) => (
                <option key={s} value={s}>
                  共性内容：{s}
                </option>
              ))}
            </select>
          </label>
          {target === "pack" && (
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="label">资料包名称</span>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="四川省事业单位 综合知识" />
              </label>
              <label className="block">
                <span className="label">可用在哪些考试</span>
                <input className="input" value={fits} onChange={(e) => setFits(e.target.value)} placeholder="四川各市州" />
              </label>
            </div>
          )}
          <label className="block">
            <span className="label">只要哪几页（不填就是全部）</span>
            <input className="input" value={range} onChange={(e) => setRange(e.target.value)} placeholder="例如 3-20" pattern="\s*\d+\s*([\-~～至到]\s*\d+\s*)?" title="写成 3-20 这样" />
          </label>
        </fieldset>
        {err && (
          <p role="alert" className="text-sm text-brand">
            {err}
          </p>
        )}
        <div className="flex items-center justify-end gap-2">
          {busy && (
            <span role="status" className="mr-auto text-sm text-muted">
              {state}
            </span>
          )}
          <button type="button" className="btn-ghost" onClick={() => (busy ? (stop.current = true) : onClose())}>
            {busy ? "停下" : "取消"}
          </button>
          <button className="btn" disabled={busy || !files.length || (target === "pack" && !name.trim())}>
            开始导入
          </button>
        </div>
      </form>
    </div>
  );
}

function pick(range: string, count: number): [number, number] {
  const m = range.match(/\d+/g)?.map(Number);
  if (!m) return [1, count];
  const from = Math.max(1, m[0]);
  const until = Math.min(count, m[1] ?? m[0]);
  if (from > until) throw new Error(`这份 PDF 只有 ${count} 页，页码填错了`);
  return [from, until];
}
