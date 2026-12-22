"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

interface Item {
  id: string;
  exam_name: string;
  scene: string | null;
  title: string | null;
  account: string | null;
  owner: string | null;
  post_url: string | null;
  published_at: string;
  likes: number | null;
  collects: number | null;
  comments: number | null;
  recap_at: string | null;
  bench_title: string | null;
  pattern: string | null;
  due: boolean;
  can_edit: boolean;
}
interface Data {
  items: Item[];
  people: { id: string; name: string; finished: number; collected: number }[];
  days: number;
}

export default function RecapPage() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => api<Data>("/api/recap").then(setD, (e) => setErr(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  const due = d?.items.filter((x) => x.due) ?? [];
  const rest = d?.items.filter((x) => !x.due) ?? [];

  return (
    <div className="space-y-5">
      <div className="h1">复盘</div>
      {err && <div className="card text-sm text-brand">{err}</div>}
      <section className="card space-y-1">
        <h2 className="font-bold">该回填了{due.length ? `（${due.length}）` : ""}</h2>
        <p className="text-xs text-muted">发布满 {d?.days ?? 3} 天的笔记。收藏过 100，对标的套路自动加 1 分，以后优先推荐。</p>
        {due.map((x) => (
          <Row key={x.id} x={x} onSaved={load} />
        ))}
        {d && !due.length && <p className="py-2 text-sm text-muted">没有要回填的。</p>}
      </section>
      <section className="card space-y-1">
        <h2 className="font-bold">最近 90 天发布的</h2>
        {rest.map((x) => (
          <Row key={x.id} x={x} onSaved={load} />
        ))}
        {d && !rest.length && <p className="py-2 text-sm text-muted">还没有。选题单标记「已经发布了」以后会出现在这里。</p>}
      </section>
      <section className="card">
        <h2 className="mb-2 font-bold">本月每人完成</h2>
        <table className="w-full max-w-md text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="py-1 font-normal">成员</th>
              <th className="text-right font-normal">发布篇数</th>
              <th className="text-right font-normal">采集篇数</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {d?.people.map((p) => (
              <tr key={p.id} className="border-b border-line last:border-0">
                <td className="py-1.5">{p.name}</td>
                <td className="text-right">{p.finished}</td>
                <td className="text-right">{p.collected}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="text-xs text-muted">
        1.x 用「一键生成」做的笔记还在
        <Link href="/history" className="underline">
          生成记录
        </Link>
        里回填。
      </p>
    </div>
  );
}

const FIELDS = { likes: "赞", collects: "藏", comments: "评" } as const;

function Row({ x, onSaved }: { x: Item; onSaved: () => void }) {
  const [edit, setEdit] = useState(x.due && x.can_edit);
  const [f, setF] = useState({ likes: x.likes?.toString() ?? "", collects: x.collects?.toString() ?? "", comments: x.comments?.toString() ?? "", post_url: x.post_url ?? "" });
  const [err, setErr] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api(`/api/tickets/${x.id}/flow`, { json: { action: "recap", ...f } });
      setEdit(false);
      setErr("");
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <div className="border-b border-line py-2.5 text-sm last:border-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="min-w-0">
          <Link href={`/tickets/${x.id}`} className="font-medium hover:text-brand">
            {x.title}
          </Link>
          <div className="text-xs text-muted">
            {x.published_at.slice(5, 10)}　{x.account}　{x.owner}　{x.scene}
            {x.pattern ? `　套路：${x.pattern}` : ""}
            {x.post_url && (
              <a href={x.post_url} target="_blank" rel="noreferrer" className="ml-2 underline">
                打开笔记
              </a>
            )}
          </div>
        </div>
        {!edit && (
          <div className="flex items-center gap-3 tabular-nums">
            {x.recap_at ? (
              <span>
                赞 {x.likes}　藏 {x.collects}　评 {x.comments ?? "没填"}
              </span>
            ) : (
              <span className="text-muted">还没回填</span>
            )}
            {x.can_edit && (
              <button className="text-xs text-brand underline" onClick={() => setEdit(true)}>
                {x.recap_at ? "更新" : "回填"}
              </button>
            )}
          </div>
        )}
      </div>
      {edit && (
        <form className="mt-2 flex flex-wrap items-center gap-2" onSubmit={save}>
          {(Object.keys(FIELDS) as (keyof typeof FIELDS)[]).map((k) => (
            <label key={k} className="flex items-center gap-1">
              <span className="text-xs text-muted">{FIELDS[k]}</span>
              <input className="input w-20 py-1" type="number" min={0} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
            </label>
          ))}
          {!x.post_url && <input className="input w-56 py-1" aria-label="笔记链接" placeholder="补上笔记链接（可不填）" value={f.post_url} onChange={(e) => setF({ ...f, post_url: e.target.value })} />}
          <button className="btn py-1.5" disabled={!f.likes || !f.collects}>
            保存
          </button>
          {err && <span className="text-xs text-brand">{err}</span>}
        </form>
      )}
    </div>
  );
}
