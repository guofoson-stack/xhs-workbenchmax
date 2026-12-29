"use client";
import Link from "next/link";
import { useMemo } from "react";
import { Err, Tag, Wait, md, useLoad } from "@/components/wb/ui";
import type { KqDoc } from "@/lib/kaoqingTypes";
import Md, { headId, headsOf } from "./Md";

type Ref = { id: string; name: string };

/** 一份考情：先用一屏说清楚，下面是完整档案 */
export default function RadarDoc({ id }: { id: string }) {
  const { d, err, load } = useLoad<{ doc: KqDoc; parts: Ref[]; main: Ref | null; dead: string[] }>(`/api/kaoqing/${id}`);
  // 开头的大标题和页面标题重复，去掉
  const body = useMemo(() => d?.doc.body.replace(/^\s*#\s+.+\r?\n/, "") ?? "", [d]);
  const heads = useMemo(() => {
    const h = headsOf(body);
    const top = Math.min(...h.map((x) => Math.max(2, x.level)));
    return h.filter((x) => Math.max(2, x.level) === top);
  }, [body]);
  if (!d) return err ? <Err text={err} retry={load} /> : <Wait />;
  const x = d.doc;
  const top = [
    ["笔试时间", [x.date && `${x.date.slice(0, 4)}年${md(x.date)}`, x.note].filter(Boolean).join("，") || "见正文"],
    ["考什么", x.what],
    ["题型题量", x.form],
    ["今年变化", x.change],
  ].filter(([, v]) => v);
  return (
    <>
      <p style={{ marginBottom: 8 }}>
        <Link href="/kaoqing" className="lk">
          ← 考情雷达
        </Link>
      </p>
      <div className="hd">
        <div>
          <h1>{x.name}</h1>
          <p className="row" style={{ marginTop: 6 }}>
            <Tag>{x.region}</Tag>
            <Tag>{x.type}</Tag>
            {x.updated && <span className="mut">{md(x.updated)}研究，之后的变化以官方公告为准</span>}
          </p>
        </div>
      </div>
      {d.main ? (
        <p className="warn">
          <span>
            这是补充材料，主要考情看{" "}
            <Link href={`/kaoqing/${d.main.id}`} className="lk">
              {d.main.name}
            </Link>
          </span>
        </p>
      ) : (
        <dl className="card kqtop">
          {top.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {!!d.parts.length && (
        <p className="row" style={{ marginBottom: 14 }}>
          补充材料：
          {d.parts.map((p) => (
            <Link key={p.id} href={`/kaoqing/${p.id}`} className="lk">
              {p.name}
            </Link>
          ))}
        </p>
      )}
      <div className="kqdoc">
        {heads.length > 1 && (
          <nav aria-label="目录">
            <b>目录</b>
            {heads.map((h) => (
              <a key={h.n} href={`#${headId(h.n)}`}>
                {h.text}
              </a>
            ))}
          </nav>
        )}
        <article className="card">
          <Md text={body} dead={d.dead} />
        </article>
      </div>
    </>
  );
}
