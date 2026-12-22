"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { ELEMENT_LABELS, type ElementType } from "@/lib/types";
import { fileUrl, type BenchNote } from "@/lib/ticketTypes";
import type { StepProps } from "./shared";

const PARTS: ElementType[] = ["title", "cover", "structure", "hook", "cta"];

export default function BenchmarkStep({ t, locked, busy, act, go }: StepProps) {
  const [data, setData] = useState<{ items: BenchNote[]; rule: { days: number; heat: number } } | null>(null);
  const [err, setErr] = useState("");
  const [pick, setPick] = useState<string | null>(t.note_id);
  const [all, setAll] = useState(false);
  const [sent, setSent] = useState(false);

  // 换了场景、采到新的对标都要重新推荐
  useEffect(() => {
    api<NonNullable<typeof data>>(`/api/tickets/${t.id}/benchmarks`).then(setData, (e) => setErr(e.message));
  }, [t]);

  const items = data?.items ?? [];
  const shown = items.filter((n) => all || n.fit || n.attached || n.id === t.note_id).slice(0, 12);
  const cur = items.find((n) => n.id === pick) ?? items.find((n) => n.id === t.note_id) ?? shown[0];

  function collect() {
    window.open("https://www.xiaohongshu.com/explore", "_blank", "noopener"); // 先开窗口再请求，免得被浏览器拦
    api("/api/collect", { json: { ticket_id: t.id } }).then(() => setSent(true), (e) => setErr(e.message));
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.7fr_1fr]">
      <section className="card space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-bold">爆款库推荐</h2>
          {data && (
            <label className="flex items-center gap-1.5 text-xs text-muted">
              <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
              也显示不够门槛的（{data.rule.days} 天内、赞藏过 {data.rule.heat} 才算合格）
            </label>
          )}
        </div>
        {err && <div className="text-sm text-brand">{err}</div>}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {shown.map((n) => (
            <button key={n.id} onClick={() => setPick(n.id)} className={`overflow-hidden rounded-xl border bg-white text-left ${cur?.id === n.id ? "border-brand ring-2 ring-brand/20" : "border-line hover:border-muted"}`}>
              <Thumb n={n} />
              <div className="space-y-1 p-2.5">
                <div className="line-clamp-2 text-sm font-medium">{n.title}</div>
                <div className="text-xs text-muted">
                  赞 {n.likes}　藏 {n.collects}　评 {n.comments}
                </div>
                <div className="flex flex-wrap gap-1">
                  {n.id === t.note_id && <span className="badge bg-brand text-white">主对标</span>}
                  {n.attached && n.id !== t.note_id && <span className="badge bg-brand-soft text-brand">为这单采的</span>}
                  {n.scene && <span className="badge bg-paper text-muted">{n.scene}</span>}
                  {!n.fit && <span className="badge bg-amber-50 text-amber-800">不够门槛</span>}
                  {n.used_by.length > 0 && <span className="badge bg-amber-50 text-amber-800">{n.used_by[0]}用过</span>}
                </div>
              </div>
            </button>
          ))}
        </div>
        {!data && !err && <div className="text-sm text-muted">加载中…</div>}
        {data && !shown.length && <div className="text-sm text-muted">爆款库里没有合格的对标{items.length ? "，可以勾上面的选项看看不够门槛的，或者" : "，"}去小红书采一篇。</div>}

        <div className="rounded-xl bg-paper p-4 text-sm">
          <div className="font-medium">库里没有合适的？</div>
          <p className="mt-1 text-muted">点下面的按钮打开小红书，看到合适的笔记点书签「存到爆款工作台」，入库后会自动挂到这张单子。</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <button className="btn-ghost" disabled={locked} onClick={collect}>
              去小红书采集
            </button>
            <Link href="/ingest" className="text-xs text-muted underline" onClick={() => !locked && api("/api/collect", { json: { ticket_id: t.id } }).catch(() => {})}>
              没装书签，或者想贴链接
            </Link>
            {sent && <span className="text-xs text-green-700">接下来 12 小时采到的笔记会挂到这里</span>}
          </div>
        </div>
      </section>

      {cur && (
        <aside className="card space-y-3 lg:sticky lg:top-4">
          <h2 className="font-bold">这篇为什么能爆</h2>
          <p className="text-sm">{cur.summary || "入库时没写原因"}</p>
          <dl className="space-y-2 text-sm">
            {PARTS.filter((p) => cur.elements[p]).map((p) => (
              <div key={p}>
                <dt className="text-xs text-muted">
                  {ELEMENT_LABELS[p]}套路{cur.elements[p]!.pattern ? `　${cur.elements[p]!.pattern}` : ""}
                </dt>
                <dd>{cur.elements[p]!.template}</dd>
              </div>
            ))}
            {!!cur.image_count && (
              <div>
                <dt className="text-xs text-muted">图片</dt>
                <dd>一共 {cur.image_count} 张</dd>
              </div>
            )}
          </dl>
          {cur.used_by.length > 0 && <p className="text-xs text-amber-800">最近 30 天 {cur.used_by.join("、")} 用过这篇。同一篇对标反复用，容易被判同质化。</p>}
          {cur.url && (
            <a href={cur.url} target="_blank" rel="noreferrer" className="block text-xs text-brand underline">
              打开原笔记
            </a>
          )}
          {t.note_id === cur.id ? (
            <button className="btn w-full" onClick={() => go("cover")}>
              下一步：做封面
            </button>
          ) : (
            <button
              className="btn w-full"
              disabled={locked || !!busy}
              onClick={async () => {
                if (await act("bench", `/api/tickets/${t.id}`, { method: "PATCH", json: { note_id: cur.id } })) go("cover");
              }}
            >
              用这篇做主对标，去做封面
            </button>
          )}
          <p className="text-xs text-muted">只借结构和选题角度，内容换成自己的资料。</p>
        </aside>
      )}
    </div>
  );
}

export function Thumb({ n }: { n: BenchNote }) {
  return n.cover_path ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={fileUrl(n.cover_path)} alt={`《${n.title}》的封面`} className="aspect-[3/4] w-full bg-paper object-cover" />
  ) : (
    <div className="flex aspect-[3/4] w-full items-center justify-center bg-paper p-4 text-center text-sm font-bold text-muted">{n.cover_text?.replace(/\|/g, "\n") || n.title}</div>
  );
}
