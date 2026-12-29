"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useMe } from "@/components/useMe";
import { Err, Tag, Wait, md, toast, useAct, useLoad } from "@/components/wb/ui";
import { api } from "@/lib/api";
import type { KqItem, KqState } from "@/lib/kaoqingTypes";

const KEEP = "wb_radar";

/** 考情雷达：每天研究的考试，研究完自动到这里 */
export default function RadarPage() {
  const [q, setQ] = useState("");
  const [ask, setAsk] = useState("");
  const [f, setF] = useState({ region: "", type: "", by: "new" });
  useEffect(() => {
    const t = setTimeout(() => setAsk(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  // 看完一份回来，筛选还在
  useEffect(() => {
    try {
      const o = JSON.parse(sessionStorage.getItem(KEEP) ?? "null");
      if (o) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setQ(o.q);
        setAsk(o.q);
        setF(o.f);
      }
    } catch {}
  }, []);
  const pick = (p: Partial<typeof f>) => setF({ ...f, ...p });
  useEffect(() => {
    try {
      sessionStorage.setItem(KEEP, JSON.stringify({ q, f }));
    } catch {}
  }, [q, f]);
  const { d, err, load } = useLoad<{ items: KqItem[]; state: KqState; today: string }>(`/api/kaoqing?q=${encodeURIComponent(ask)}`);
  const [act, busy] = useAct();
  const admin = useMe()?.user.role === "admin";
  const count = (k: "region" | "type") => {
    const m = new Map<string, number>();
    for (const x of d?.items ?? []) m.set(x[k], (m.get(x[k]) ?? 0) + 1);
    if (f[k] && !m.has(f[k])) m.set(f[k], 0);
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  const list = useMemo(() => {
    const l = (d?.items ?? []).filter((x) => (!f.region || x.region === f.region) && (!f.type || x.type === f.type));
    if (f.by === "new") return l.sort((a, b) => b.updated.localeCompare(a.updated) || a.name.localeCompare(b.name, "zh"));
    return l.filter((x) => x.date && x.date >= (d?.today ?? "")).sort((a, b) => a.date.localeCompare(b.date));
  }, [d, f]);
  if (!d) return err ? <Err text={err} retry={load} /> : <Wait />;
  const left = (x: KqItem) => Math.round((Date.parse(x.date) - Date.parse(d.today)) / 86400000);
  const sync = () =>
    act(async () => {
      try {
        await api("/api/kaoqing", { method: "POST" });
        toast("已经是最新的");
      } catch (e) {
        toast((e as Error).message);
      }
      await load();
    });
  return (
    <>
      <div className="hd">
        <div>
          <h1>考情雷达</h1>
          <p className="mut">
            每个考试考什么、题型题量、什么时候考。研究完自动到这里
            {d.state.at && `，上次更新 ${new Date(d.state.at).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}`}
          </p>
        </div>
        {d.state.ready && (
          <button className="gh" disabled={busy} onClick={sync}>
            {busy ? "正在取…" : "取最新的"}
          </button>
        )}
      </div>
      {(d.state.err || !d.state.ready) && <p className="warn">{d.state.err || (admin ? "还没连上考情仓库，到“设置”里填一次访问令牌就会自动更新" : "还没连上考情仓库，请管理员到“设置”里填访问令牌")}</p>}
      <div className="sift">
        <input id="kq-q" type="search" value={q} placeholder="搜考试名、题型、考点，正文也能搜到" aria-label="搜考情" onChange={(e) => setQ(e.target.value)} />
        <select id="kq-region" aria-label="地区" value={f.region} onChange={(e) => pick({ region: e.target.value })}>
          <option value="">全部地区</option>
          {count("region").map(([k, n]) => (
            <option key={k} value={k}>
              {k}（{n}）
            </option>
          ))}
        </select>
        <select id="kq-type" aria-label="类型" value={f.type} onChange={(e) => pick({ type: e.target.value })}>
          <option value="">全部类型</option>
          {count("type").map(([k, n]) => (
            <option key={k} value={k}>
              {k}（{n}）
            </option>
          ))}
        </select>
        <button className="gh" aria-pressed={f.by === "new"} onClick={() => pick({ by: "new" })}>
          最近研究
        </button>
        <button className="gh" aria-pressed={f.by === "soon"} onClick={() => pick({ by: "soon" })}>
          快要笔试
        </button>
      </div>
      <div className="kqs">
        {list.map((x) => (
          <Link key={x.id} href={`/kaoqing/${x.id}`} className="card">
            <span className="nm">
              <b>{x.name}</b>
              <span className="mut">
                {x.region} · {x.type}
              </span>
            </span>
            <span className="tm">
              {x.date ? (
                <>
                  <b>{md(x.date)}笔试</b>
                  {left(x) < 0 ? <Tag>考完了</Tag> : <Tag t={left(x) <= 14 ? "t1" : "t3"}>{left(x) ? `还有 ${left(x)} 天` : "今天"}</Tag>}
                </>
              ) : (
                <span className="mut">{x.note ? `笔试：${x.note}` : "笔试时间见正文"}</span>
              )}
            </span>
            <span className="tx">
              {x.hit ? (
                <span className="mut">正文提到：…{x.hit}…</span>
              ) : (
                <>
                  <span>
                    <i>考什么</i>
                    {x.what}
                  </span>
                  <span>
                    <i>题型题量</i>
                    {x.form}
                  </span>
                </>
              )}
            </span>
            <span className="mut up">{md(x.updated)}研究</span>
          </Link>
        ))}
      </div>
      {!list.length && (
        <p className="card">
          {ask || f.region || f.type ? "没有符合的考情，" : f.by === "soon" ? "最近没有定了笔试日期的考试。" : "还没有考情。"}
          {(ask || f.region || f.type) && (
            <button className="lk" onClick={() => (setQ(""), setAsk(""), setF({ region: "", type: "", by: "new" }))}>
              清掉筛选
            </button>
          )}
        </p>
      )}
    </>
  );
}
