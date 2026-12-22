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

/** 收藏到这个数算好套路（和自动加分一致），赞藏加起来低于 LOW 算不行 */
const GOOD = 100;
const LOW = 50;

function verdict(x: Item): [string, string] {
  if (!x.recap_at) return x.due ? ["该回填了", "tag-hot"] : ["刚发布", "tag-mute"];
  if ((x.collects ?? 0) >= GOOD) return ["套路加分", "tag-ok"];
  return (x.likes ?? 0) + (x.collects ?? 0) < LOW ? ["少用", "tag-warn"] : ["正常", "tag-mute"];
}

interface Group {
  name: string;
  n: number;
  likes: number;
  collects: number;
}

/** 按「套路 + 场景」合起来算平均赞藏 */
function groups(items: Item[]): Group[] {
  const m = new Map<string, Item[]>();
  for (const x of items) {
    if (!x.recap_at) continue;
    const k = [x.pattern, x.scene].filter(Boolean).join(" + ");
    if (k) m.set(k, [...(m.get(k) ?? []), x]);
  }
  const avg = (l: Item[], k: "likes" | "collects") => Math.round(l.reduce((s, x) => s + (x[k] ?? 0), 0) / l.length);
  return [...m].map(([name, l]) => ({ name, n: l.length, likes: avg(l, "likes"), collects: avg(l, "collects") })).sort((a, b) => b.collects - a.collects);
}

export default function RecapPage() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => api<Data>("/api/recap").then(setD, (e) => setErr(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  // 该回填的排最前
  const items = [...(d?.items ?? [])].sort((a, b) => Number(b.due) - Number(a.due));
  const due = items.filter((x) => x.due).length;
  const all = groups(items);
  const more = all.filter((g) => g.collects >= GOOD).slice(0, 3);
  const less = all.filter((g) => g.likes + g.collects < LOW).slice(-3);

  return (
    <div className="space-y-4">
      <div className="head">
        <h1 className="h1">复盘</h1>
        <span>
          {due ? `${due} 篇该回填了。` : ""}发布满 {d?.days ?? 3} 天回填，收藏过 {GOOD}，对标的套路自动加 1 分
        </span>
      </div>
      {err && <div className="card text-sm text-brand">{err}</div>}
      <div className="overflow-x-auto">
        <table className="table min-w-[860px]">
          <thead>
            <tr>
              <th className="w-[30%]">笔记</th>
              <th>发布账号</th>
              <th>对标套路</th>
              <th>赞</th>
              <th>藏</th>
              <th>评</th>
              <th>结论</th>
              <th className="w-24">操作</th>
            </tr>
          </thead>
          <tbody>
            {items.map((x) => (
              <Row key={x.id} x={x} onSaved={load} />
            ))}
            {d && !items.length && (
              <tr>
                <td colSpan={8} className="text-muted">
                  最近 90 天还没有发布的。选题单标记「已经发布了」以后会出现在这里。
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Advice title="可以多做" list={more} empty={`还没有平均收藏过 ${GOOD} 的套路。`} />
        <Advice title="少做" list={less} empty="还没有明显不行的套路。" />
        <section className="card">
          <div className="head pb-2">
            <h2>每人完成</h2>
            <span>本月</span>
          </div>
          {d?.people.map((p) => (
            <div key={p.id} className="flex justify-between border-t border-line py-2.5 text-sm">
              <span>{p.name}</span>
              <span>
                发布 {p.finished} 篇，采集 {p.collected} 篇
              </span>
            </div>
          ))}
        </section>
      </div>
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

function Advice({ title, list, empty }: { title: string; list: Group[]; empty: string }) {
  return (
    <section className="card">
      <div className="head pb-2">
        <h2>{title}</h2>
        <span>按最近 90 天回填的数据算</span>
      </div>
      {list.map((g) => (
        <p key={g.name} className="border-t border-line py-2.5 text-sm">
          <b>{g.name}</b>：平均赞 {g.likes}、藏 {g.collects}
          <span className="text-muted">（{g.n} 篇{g.n < 3 ? "，篇数少，先当参考" : ""}）</span>
        </p>
      ))}
      {!list.length && <p className="border-t border-line py-2.5 text-sm text-muted">{empty}</p>}
    </section>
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

  const [text, tone] = verdict(x);
  return (
    <>
      <tr>
        <th scope="row">
          <Link href={`/tickets/${x.id}`} className="hover:text-brand">
            {x.title}
          </Link>
          <div className="text-xs font-normal text-muted">
            {x.published_at.slice(5, 10)}　{x.owner}
            {x.post_url && (
              <a href={x.post_url} target="_blank" rel="noreferrer" className="ml-2 underline">
                打开笔记
              </a>
            )}
          </div>
        </th>
        <td>{x.account}</td>
        <td>{[x.pattern, x.scene].filter(Boolean).join(" + ") || "没有"}</td>
        <td>{x.likes ?? ""}</td>
        <td>{x.collects ?? ""}</td>
        <td>{x.comments ?? ""}</td>
        <td>
          <span className={`tag ${tone}`}>{text}</span>
        </td>
        <td>
          {x.can_edit && !edit && (
            <button className="btn-ghost py-1.5" onClick={() => setEdit(true)}>
              {x.recap_at ? "更新" : "回填"}
            </button>
          )}
        </td>
      </tr>
      {edit && (
        <tr>
          <td colSpan={8} className="bg-paper">
            <form className="flex flex-wrap items-center gap-2" onSubmit={save}>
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
          </td>
        </tr>
      )}
    </>
  );
}
