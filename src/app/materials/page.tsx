"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Import from "@/components/materials/Import";
import PageCard from "@/components/materials/PageCard";
import { api } from "@/lib/api";
import { SHARED, fileUrl, type MaterialPage, type Pack, type Shared } from "@/lib/ticketTypes";

interface Data {
  shared: MaterialPage[];
  packs: Pack[];
  notes: { id: string; title: string; scene: string | null; account_type: string | null; likes: number | null; collects: number | null; cover_path: string | null }[];
}

export default function MaterialsPage() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<Shared | null>(null);
  const [into, setInto] = useState<"pack" | Shared | null>(null);

  const load = useCallback(() => api<Data>("/api/materials").then((j) => (setD(j), setErr("")), (e) => setErr(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);
  const act = (url: string, opts: { method: string; json?: unknown }) => api(url, opts).then(load, (e) => setErr(e.message));

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">旧资料页</h2>
        <button className="btn" onClick={() => setInto("pack")}>
          导入资料包
        </button>
      </header>
      {err && <div className="card text-sm text-brand">{err}</div>}

      <section className="space-y-3">
        <div className="head">
          <h2>共性内容</h2>
          <span>做一次，多个考试反复用。点开看全部页</span>
        </div>
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          {(Object.keys(SHARED) as Shared[]).map((s) => {
            const pages = d?.shared.filter((p) => p.shared === s) ?? [];
            const stale = pages.filter((p) => p.stale).length;
            return (
              <button key={s} aria-expanded={open === s} onClick={() => setOpen(open === s ? null : s)} className={`card space-y-3 text-left hover:border-muted ${open === s ? "border-brand hover:border-brand" : ""}`}>
                <div className="grid grid-cols-3 gap-2">
                  {[0, 1, 2].map((i) =>
                    pages[i] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={i} src={fileUrl(pages[i].path)} alt={pages[i].label ?? s} className="aspect-[3/4] w-full rounded-md border border-line object-cover object-top" />
                    ) : (
                      <div key={i} className="aspect-[3/4] rounded-md border border-dashed border-line bg-paper" />
                    )
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <b className="text-[15px]">{s}</b>
                  <span className={`tag ${stale ? "tag-warn" : "tag-mute"}`}>{stale ? `${stale} 页要更新` : `${pages.length} 页`}</span>
                </div>
                <div className="text-[13px] text-muted">{SHARED[s]}</div>
              </button>
            );
          })}
        </div>
        {open && (
          <div className="card space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-bold">{open}</h3>
              <button className="btn-ghost" onClick={() => setInto(open)}>
                加页
              </button>
            </div>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-6 2xl:grid-cols-8">
              {d?.shared.filter((p) => p.shared === open).map((p) => <PageCard key={p.id} p={p} act={act} />)}
            </ul>
            {d && !d.shared.some((p) => p.shared === open) && <p className="text-sm text-muted">还没有。点「加页」传 PDF 或图片，或者在资料包里把某一页放进来。</p>}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="head">
          <h2>资料包</h2>
          <span>导入后拆成一页一页，做次图时直接挑</span>
        </div>
        <div className="overflow-x-auto">
          <table className="table min-w-[640px]">
            <thead>
              <tr>
                <th className="w-[36%]">资料包</th>
                <th>页数</th>
                <th>可用在</th>
                <th>导入的人</th>
                <th>状态</th>
              </tr>
            </thead>
            <tbody>
              {d?.packs.map((p) => (
                <tr key={p.id}>
                  <th scope="row">
                    <Link href={`/materials/${p.id}`} className="hover:text-brand">
                      {p.name}
                    </Link>
                  </th>
                  <td>{p.pages} 页</td>
                  <td>{p.fits ?? "没填"}</td>
                  <td>{p.who ?? "已删除的成员"}</td>
                  <td>
                    <span className={`tag ${p.stale ? "tag-warn" : p.pages ? "tag-ok" : "tag-mute"}`}>{p.stale ? `有 ${p.stale} 页要更新` : p.pages ? "可以用" : "还没有页"}</span>
                  </td>
                </tr>
              ))}
              {d && !d.packs.length && (
                <tr>
                  <td colSpan={5} className="text-muted">
                    还没有资料包。点右上角「导入资料包」，选一份 PDF 就会自动拆页。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <div className="head">
            <h2>爆款库</h2>
            <span>1.x 采的都在，找对标时从这里推荐</span>
          </div>
          <Link href="/library" className="shrink-0 text-sm text-brand">
            看全部
          </Link>
        </div>
        {d?.notes.map((n) => (
          <div key={n.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-line py-2.5 text-sm">
            <span className="min-w-0">{n.title}</span>
            <span className="flex items-center gap-1.5">
              <span className="text-xs text-muted">
                赞 {n.likes ?? 0}　藏 {n.collects ?? 0}
              </span>
              {n.scene && <span className="tag tag-mute">{n.scene}</span>}
            </span>
          </div>
        ))}
        {d && !d.notes.length && <p className="border-t border-line py-2.5 text-sm text-muted">还没有，去「入库拆解」采几篇。</p>}
      </section>

      <p className="text-xs text-muted">
        1.x 的
        <Link href="/generate" className="underline">
          一键生成
        </Link>
        和
        <Link href="/history" className="underline">
          生成记录
        </Link>
        还能用。
      </p>
      {into && <Import to={into} onClose={() => setInto(null)} onDone={load} />}
    </div>
  );
}
