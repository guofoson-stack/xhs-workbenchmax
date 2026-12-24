"use client";
import { useState } from "react";
import { usePick } from "@/components/wb/del";
import { Ask, Err, Tag, Wait, changed, toast, useAct, useLoad } from "@/components/wb/ui";
import { api } from "@/lib/api";
import { KINDS, type TrashKind, type TrashRow } from "@/lib/trashTypes";

/** 回收站：删掉的留 30 天，能放回去 */
export default function TrashPage() {
  const { d, err, load } = useLoad<{ items: TrashRow[] }>("/api/wb/trash");
  const [kind, setKind] = useState<TrashKind | "">("");
  const [ask, setAsk] = useState<string[] | null>(null);
  const [act, busy, bad] = useAct();
  const list = (d?.items ?? []).filter((x) => !kind || x.kind === kind);
  const p = usePick(list.map((x) => x.id));
  if (!d) return err ? <Err text={err} retry={load} /> : <Wait />;
  const run = async (action: "back" | "purge", ids: string[]) => {
    const j = await api<{ done: string[]; bad: string }>("/api/wb/trash", { json: { action, ids } });
    p.clear();
    changed();
    toast(j.bad || (action === "back" ? "找回来了，放回原来的地方了" : "彻底删掉了"));
  };
  return (
    <>
      <div className="hd">
        <div>
          <h1>回收站</h1>
          <p className="mut">删掉的东西在这里留 30 天，到期自动清掉</p>
        </div>
        {!!list.length && (
          <button className="gh" onClick={() => setAsk(list.map((x) => x.id))}>
            {kind ? `清空这里的${KINDS[kind]}` : "清空回收站"}
          </button>
        )}
      </div>
      {(bad || err) && <p className="warn">{bad || err}</p>}
      {!!d.items.length && (
        <nav className="tabs" aria-label="哪一种">
          {(["", ...Object.keys(KINDS)] as (TrashKind | "")[])
            .filter((k) => !k || d.items.some((x) => x.kind === k))
            .map((k) => (
              <button key={k} className="gh" aria-pressed={k === kind} onClick={() => setKind(k)}>
                {k ? KINDS[k] : "全部"} {d.items.filter((x) => !k || x.kind === k).length}
              </button>
            ))}
        </nav>
      )}
      {!!p.ids.length && (
        <div className="bulk">
          选了 {p.ids.length} 个
          <button className="gh sm" disabled={busy} onClick={() => act(() => run("back", p.ids))}>
            找回
          </button>
          <button className="gh sm" disabled={busy} onClick={() => setAsk(p.ids)}>
            彻底删掉
          </button>
          <button className="lk" style={{ color: "#fff" }} onClick={p.clear}>
            不选了
          </button>
        </div>
      )}
      {!list.length ? (
        <p className="card">回收站是空的。</p>
      ) : (
        <table className="stack">
          <thead>
            <tr>
              <th className="cb">{p.allBox}</th>
              <th>名字</th>
              <th>是什么</th>
              <th>谁删的</th>
              <th>还能留</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map((x) => (
              <tr key={x.id}>
                <td className="cb">{p.box(x.id, x.name)}</td>
                <td>{x.name || "没有名字"}</td>
                <td data-l="是什么">
                  <Tag>{KINDS[x.kind]}</Tag>
                </td>
                <td data-l="谁删的">{x.who}</td>
                <td data-l="还能留">{x.left ? `${x.left} 天` : "今天清掉"}</td>
                <td className="r">
                  <span className="row" style={{ justifyContent: "flex-end" }}>
                    <button className="gh sm" disabled={busy} onClick={() => act(() => run("back", [x.id]))}>
                      找回
                    </button>
                    <button className="lk" onClick={() => setAsk([x.id])}>
                      彻底删掉
                    </button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {ask && (
        <Ask
          title={ask.length > 1 ? `彻底删掉这 ${ask.length} 个？` : "彻底删掉？"}
          text="这一步找不回来了，图和原文件也一起删。"
          yes="彻底删掉"
          onClose={() => setAsk(null)}
          onYes={async () => {
            await run("purge", ask);
            setAsk(null);
          }}
        />
      )}
    </>
  );
}
