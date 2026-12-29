"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Err, Wait, useLoad } from "@/components/wb/ui";
import type { KqDoc, KqItem } from "@/lib/kaoqingTypes";
import { ExamDay, Paper, Where, days } from "./bits";
import Md, { headId, headsOf } from "./Md";

type Near = Pick<KqItem, "id" | "name" | "region" | "type" | "date" | "note" | "was" | "updated">;
type Ref = { id: string; name: string };

/** 一份考情：先用一屏说清楚，下面是完整档案 */
export default function RadarDoc({ id }: { id: string }) {
  const { d, err, load } = useLoad<{ doc: KqDoc; parts: Ref[]; main: Ref | null; dead: string[]; near: Near[]; today: string }>(`/api/kaoqing/${id}`);
  const go = useRouter();
  // 开头的大标题和页面标题重复，去掉
  const body = useMemo(() => d?.doc.body.replace(/^\s*#\s+.+\r?\n/, "") ?? "", [d]);
  const heads = useMemo(() => {
    const h = headsOf(body);
    const top = Math.min(...h.map((x) => Math.max(2, x.level)));
    return h.filter((x) => Math.max(2, x.level) === top);
  }, [body]);
  // 读到哪一节，目录里就标哪一节
  const [at, setAt] = useState(-1);
  useEffect(() => {
    const see = () => {
      let n = heads[0]?.n ?? -1;
      for (const h of heads) if ((document.getElementById(headId(h.n))?.getBoundingClientRect().top ?? 1e9) < 120) n = h.n;
      setAt(n);
    };
    see();
    addEventListener("scroll", see, { passive: true });
    return () => removeEventListener("scroll", see);
  }, [heads]);
  if (!d) return err ? <Err text={err} retry={load} /> : <Wait />;
  const x = d.doc;
  const more = x.date && !/^(暂定|预计|拟定|初定|考生帖推断)$/.test(x.note) ? x.note : "";
  const left = !d.main && x.date ? days(x.date, d.today) : -1;
  const top = [
    ["考试内容", x.what],
    ["题型题量", x.paper.length ? <Paper key="p" x={x} /> : x.form],
    ["本次变化", x.change],
  ].filter(([, v]) => v) as [string, ReactNode][];
  return (
    <>
      <nav className="kqway" aria-label="当前位置">
        <Link href="/kaoqing">考情雷达</Link>
        <span aria-hidden>/</span>
        <Link
          href="/kaoqing/list"
          onClick={(e) => {
            // 刚才筛选过的，带着筛选回去
            const old = sessionStorage.getItem("kq-list");
            if (!old || e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            go.push(`/kaoqing/list${old}`);
          }}
        >
          考试列表
        </Link>
        <span aria-hidden>/</span>
        <span>{x.name}</span>
      </nav>
      <section className="kqbox kqtop">
        <header>
          {left >= 0 && (
            <div className={`kqbig ${left <= 14 ? "near" : ""}`}>
              {left ? (
                <>
                  距笔试<b>{left}</b>天
                </>
              ) : (
                <b>今日笔试</b>
              )}
            </div>
          )}
          <h1>{x.name}</h1>
          <p>
            <span>{x.region}</span>
            <span>{x.type}</span>
            {x.added && <span>录入 {x.added}</span>}
            {x.updated > x.added && <span>更新 {x.updated}</span>}
          </p>
        </header>
        {d.main ? (
          <p className="kqpt">
            本文为补充材料，主档案：<Link href={`/kaoqing/${d.main.id}`}>{d.main.name}</Link>
          </p>
        ) : (
          <dl className={x.paper.length ? "pp" : undefined}>
            <div>
              <dt>笔试时间</dt>
              <dd className="tm">
                <ExamDay x={x} today={d.today} bare={left >= 0} />
                {more && <span className="kqnt">{more}</span>}
              </dd>
            </div>
            {top.map(([k, v]) => (
              <div key={k} className={k === "题型题量" ? "fm2" : undefined}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {!!d.parts.length && (
          <p className="kqpt">
            补充材料：
            {d.parts.map((p) => (
              <Link key={p.id} href={`/kaoqing/${p.id}`}>
                {p.name}
              </Link>
            ))}
          </p>
        )}
      </section>
      <div className="kqdoc">
        {heads.length > 1 && (
          <nav aria-label="目录">
            <b>目录</b>
            {heads.map((h) => (
              <a key={h.n} href={`#${headId(h.n)}`} aria-current={at === h.n ? "true" : undefined}>
                {h.text}
              </a>
            ))}
          </nav>
        )}
        <article className="kqbox">
          <Md text={body} dead={d.dead} />
          <p className="kqft">考情信息以官方最新公告为准。标注“推测”“回忆”的内容仅供参考。</p>
        </article>
      </div>
      {!!d.near.length && (
        <section className="kqnear">
          <h2>相关考试</h2>
          <div>
            {d.near.map((n) => (
              <Link key={n.id} href={`/kaoqing/${n.id}`} className="kqbox">
                <b>{n.name}</b>
                <Where x={n} />
                <span className="tm">
                  <ExamDay x={n} today={d.today} />
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
