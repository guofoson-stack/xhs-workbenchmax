"use client";
import { SHARED, fileUrl, type MaterialPage } from "@/lib/ticketTypes";

/** 素材库里的一页：看大图、改名、放进共性内容、标成要更新、删除 */
export default function PageCard({ p, act }: { p: MaterialPage; act: (url: string, opts: { method: string; json?: unknown }) => void }) {
  const url = `/api/materials/pages/${p.id}`;
  const patch = (json: unknown) => act(url, { method: "PATCH", json });
  return (
    <li className="space-y-2 rounded-[10px] border border-line bg-white p-2.5 text-sm">
      <a href={fileUrl(p.path)} target="_blank" rel="noreferrer" className="block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={fileUrl(p.path)} alt={p.label ?? "没起名的页"} loading="lazy" className="aspect-[3/4] w-full rounded-md border border-line bg-paper object-contain" />
      </a>
      <input
        key={p.label ?? ""}
        className="input px-2 py-1"
        defaultValue={p.label ?? ""}
        disabled={!p.can_edit}
        placeholder="这页是什么"
        aria-label="这页是什么"
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        onBlur={(e) => e.target.value.trim() !== (p.label ?? "") && patch({ label: e.target.value })}
      />
      {p.stale && <span className="tag tag-warn">要更新了</span>}
      {p.can_edit && (
        <>
          <select className="input px-2 py-1" aria-label="放进共性内容" value={p.shared ?? ""} onChange={(e) => patch({ shared: e.target.value })}>
            {p.pack_id && <option value="">只在这份资料包里</option>}
            {Object.keys(SHARED).map((s) => (
              <option key={s} value={s}>
                共性内容：{s}
              </option>
            ))}
          </select>
          <div className="flex justify-between text-xs text-muted">
            <button className="hover:text-brand" onClick={() => patch({ stale: !p.stale })}>
              {p.stale ? "还能用" : "标成要更新"}
            </button>
            <button className="hover:text-brand" onClick={() => confirm("删掉这一页？已经用到选题单里的图不受影响。") && act(url, { method: "DELETE" })}>
              删除
            </button>
          </div>
        </>
      )}
    </li>
  );
}
