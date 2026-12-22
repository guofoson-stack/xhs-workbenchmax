"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import PageCard from "@/components/materials/PageCard";
import { api } from "@/lib/api";
import type { MaterialPage, Pack } from "@/lib/ticketTypes";

/** 一份资料包拆出来的全部页 */
export default function PackClient({ id }: { id: string }) {
  const router = useRouter();
  const [d, setD] = useState<{ pack: Pack; pages: MaterialPage[] } | null>(null);
  const [err, setErr] = useState("");
  const url = `/api/materials/packs/${id}`;
  const load = useCallback(() => api<NonNullable<typeof d>>(url).then((j) => (setD(j), setErr("")), (e) => setErr(e.message)), [url]);
  useEffect(() => {
    load();
  }, [load]);
  const act = (u: string, opts: { method: string; json?: unknown }) => api(u, opts).then(load, (e) => setErr(e.message));

  if (!d) return <div className="card text-sm text-muted">{err || "加载中…"}</div>;
  const { pack, pages } = d;
  const field = (k: "name" | "fits", label: string, placeholder: string) => (
    <label className="block w-72 max-w-full">
      <span className="label">{label}</span>
      <input className="input" defaultValue={pack[k] ?? ""} disabled={!pack.can_edit} placeholder={placeholder} onBlur={(e) => e.target.value.trim() !== (pack[k] ?? "") && act(url, { method: "PATCH", json: { [k]: e.target.value } })} />
    </label>
  );
  return (
    <div className="space-y-4">
      <Link href="/materials" className="text-sm text-muted hover:text-brand">
        ← 素材库
      </Link>
      <h1 className="h1">{pack.name}</h1>
      {err && <div className="card text-sm text-brand">{err}</div>}
      <div className="card flex flex-wrap items-end gap-3">
        {field("name", "资料包名称", "")}
        {field("fits", "可用在哪些考试", "四川各市州")}
        <span className="py-2 text-sm text-muted">
          {pack.pages} 页，{pack.who ?? "已删除的成员"} {pack.created_at.slice(0, 10)} 导入
        </span>
        {pack.can_edit && (
          <button
            className="ml-auto py-2 text-sm text-muted hover:text-brand"
            onClick={() => confirm(`删掉「${pack.name}」和里面的 ${pack.pages} 页？已经用到选题单里的图不受影响。`) && api(url, { method: "DELETE" }).then(() => router.push("/materials"), (e) => setErr(e.message))}
          >
            删除资料包
          </button>
        )}
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-6 2xl:grid-cols-8">
        {pages.map((p) => (
          <PageCard key={p.id} p={p} act={act} />
        ))}
      </ul>
    </div>
  );
}
