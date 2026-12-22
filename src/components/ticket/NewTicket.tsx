"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMe } from "@/components/useMe";
import { api } from "@/lib/api";
import { SCENES } from "@/lib/types";

export interface NewTicketFrom {
  topic_id?: string;
  name?: string;
  scene?: string;
  reason?: string;
}

/** 建选题单的弹窗。从热点进来时考试名固定，场景按考情节点预选 */
export default function NewTicket({ from, onClose }: { from: NewTicketFrom; onClose: () => void }) {
  const me = useMe();
  const router = useRouter();
  const [opts, setOpts] = useState<{ people: { id: string; name: string }[]; accounts: string[] }>({ people: [], accounts: [] });
  const [f, setF] = useState({
    exam_name: from.name ?? "",
    scene: from.scene ?? "",
    owner_id: "",
    account: "",
    due_at: new Date().toLocaleDateString("sv-SE") + "T18:00",
  });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<typeof opts>("/api/tickets").then(setOpts, (e) => setErr(e.message));
  }, []);

  async function create() {
    setBusy(true);
    setErr("");
    try {
      const { id } = await api<{ id: string }>("/api/tickets", { json: { ...f, topic_id: from.topic_id, owner_id: f.owner_id || undefined } });
      onClose();
      router.push(`/tickets/${id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <form
        role="dialog"
        aria-label="新建选题单"
        className="card w-full max-w-md space-y-3"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        onSubmit={(e) => {
          e.preventDefault();
          create();
        }}
      >
        <div className="h1">新建选题单</div>
        <label className="block">
          <span className="label">考试</span>
          <input className="input" value={f.exam_name} onChange={(e) => setF({ ...f, exam_name: e.target.value })} disabled={!!from.topic_id} autoFocus={!from.topic_id} placeholder="例如 四川省事业单位" />
        </label>
        <label className="block">
          <span className="label">选题场景{from.reason ? `（${from.reason}）` : ""}</span>
          <select className="input" value={f.scene} onChange={(e) => setF({ ...f, scene: e.target.value })}>
            <option value="">按考情自动选</option>
            {SCENES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {me?.user.role === "admin" && (
          <label className="block">
            <span className="label">负责人（从头做到发布）</span>
            <select className="input" value={f.owner_id} onChange={(e) => setF({ ...f, owner_id: e.target.value })}>
              <option value="">我自己</option>
              {opts.people
                .filter((p) => p.id !== me.user.id)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
        )}
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="label">发布账号</span>
            <input className="input" list="wb-accounts" value={f.account} onChange={(e) => setF({ ...f, account: e.target.value })} placeholder="可以后面再填" />
            <datalist id="wb-accounts">
              {opts.accounts.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </label>
          <label className="block">
            <span className="label">计划发布</span>
            <input className="input" type="datetime-local" value={f.due_at} onChange={(e) => setF({ ...f, due_at: e.target.value })} />
          </label>
        </div>
        {err && <div className="text-sm text-brand">{err}</div>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>
            取消
          </button>
          <button className="btn" disabled={busy || !f.exam_name.trim()}>
            {busy ? "建单中…" : "建好，去找对标"}
          </button>
        </div>
      </form>
    </div>
  );
}
