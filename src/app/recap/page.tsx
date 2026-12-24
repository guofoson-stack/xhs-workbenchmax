"use client";
import { useState } from "react";
import { refreshMe } from "@/components/useMe";
import { Dlg, Err, Field, Tag, Wait, toast, useAct, useLoad } from "@/components/wb/ui";
import { api } from "@/lib/api";
import { STY, layName, type Sty } from "@/lib/draw/meta";

interface Item {
  id: string;
  title: string | null;
  exam: string;
  who: string | null;
  sty: Sty | null;
  lay: string | null;
  likes: number | null;
  collects: number | null;
  comments: number | null;
  link: string | null;
  filled: boolean;
  due: boolean;
  can: boolean;
}
const NO = Object.fromEntries(STY.flatMap((g) => g.list.map((x) => [x[0], x[1]])));

/** 复盘：发布后的赞、藏、评，和每种样式平均多少收藏 */
export default function RecapPage() {
  const { d, err, load } = useLoad<{ items: Item[]; avg: Record<string, number>; day: number }>("/api/wb/recap");
  const [fill, setFill] = useState<Item | null>(null);
  if (!d) return err ? <Err text={err} retry={load} /> : <Wait />;
  const avg = Object.entries(d.avg).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...avg.map((x) => x[1]));
  const items = [...d.items.filter((x) => x.due), ...d.items.filter((x) => !x.due)];
  return (
    <>
      <div className="hd">
        <div>
          <h1>复盘</h1>
          <p className="mut">发布满 {d.day} 天提醒填数据，收藏高的样式在选样式时排前面</p>
        </div>
      </div>
      <div className="work">
        <div className="scroll">
          {items.length ? (
            <table className="stack">
              <thead>
                <tr>
                  <th>笔记</th>
                  <th>谁发的</th>
                  <th>样式和版式</th>
                  <th className="r">赞</th>
                  <th className="r">藏</th>
                  <th className="r">评</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {items.map((x) => (
                  <tr key={x.id}>
                    <td>
                      {x.link ? (
                        <a className="lk" href={x.link} target="_blank" rel="noreferrer">
                          {x.title || x.exam}
                        </a>
                      ) : (
                        x.title || x.exam
                      )}{" "}
                      {x.due && <Tag t="t2">该填了</Tag>}
                    </td>
                    <td data-l="谁发的">{x.who ?? "已停用的同事"}</td>
                    <td data-l="样式和版式">{[x.sty && NO[x.sty], x.lay && layName(x.lay)].filter(Boolean).join("，") || "旧版做的"}</td>
                    <td className="r" data-l="赞">
                      {x.filled ? x.likes : "没填"}
                    </td>
                    <td className="r" data-l="藏">
                      {x.filled ? x.collects : "没填"}
                    </td>
                    <td className="r" data-l="评">
                      {x.filled ? x.comments : "没填"}
                    </td>
                    <td className="r">
                      {x.can && (
                        <button className="gh sm" onClick={() => setFill(x)}>
                          {x.filled ? "改数据" : "填数据"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="card">最近 90 天还没有发布的笔记。发布以后，它们会列在这里。</p>
          )}
        </div>
        <aside className="card">
          <h2>每种样式平均收藏</h2>
          <div style={{ marginTop: 8 }}>
            {avg.map(([k, v]) => (
              <div className="hb" key={k}>
                <span>{NO[k] ?? k}</span>
                <span className="bar">
                  <i style={{ width: `${(v / max) * 100}%` }} />
                </span>
                <b>{v}</b>
              </div>
            ))}
            {!avg.length && <p className="mut">填过数据以后才有。</p>}
          </div>
        </aside>
      </div>
      {fill && <Fill x={fill} onClose={() => setFill(null)} onDone={load} />}
    </>
  );
}

function Fill({ x, onClose, onDone }: { x: Item; onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState({ likes: x.filled ? String(x.likes ?? 0) : "", collects: x.filled ? String(x.collects ?? 0) : "", comments: x.filled ? String(x.comments ?? 0) : "" });
  const [act, busy, err] = useAct();
  return (
    <Dlg title={x.title || x.exam} onClose={onClose}>
      <form
        className="st"
        onSubmit={(e) => {
          e.preventDefault();
          act(async () => {
            await api(`/api/wb/notes/${x.id}/flow`, { json: { action: "recap", likes: Number(v.likes), collects: Number(v.collects), comments: Number(v.comments) } });
            toast("填好了");
            refreshMe();
            onDone();
            onClose();
          });
        }}
      >
        {(
          [
            ["likes", "赞"],
            ["collects", "藏"],
            ["comments", "评"],
          ] as const
        ).map(([k, n]) => (
          <Field key={k} label={n}>
            <input type="number" min={0} max={9999999} required value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
          </Field>
        ))}
        {err && <p className="bad">{err}</p>}
        <button className="btn" disabled={busy}>
          填好了
        </button>
      </form>
    </Dlg>
  );
}
