"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { refreshMe } from "@/components/useMe";
import AddHit, { type FromBook } from "@/components/wb/AddHit";
import { Pic } from "@/components/wb/note/Pic";
import { Del } from "@/components/wb/del";
import { Dlg, Err, Field, Tag, Wait, md, toast, useAct, useLoad } from "@/components/wb/ui";
import { api } from "@/lib/api";
import type { Hit } from "@/lib/factoryTypes";

/** 爆款对标：从小红书采集来的笔记 */
export default function HitsPage() {
  const { d, err, load } = useLoad<{ hits: Hit[]; days: number; heat: number; admin: boolean }>("/api/wb/hits");
  const [add, setAdd] = useState<FromBook | true | null>(null);
  const [see, setSee] = useState<Hit | null>(null);
  const router = useRouter();
  const [del, setDel] = useState<Hit | null>(null);
  const [edit, setEdit] = useState<Hit | null>(null);
  const [q, setQ] = useState("");
  const [n, setN] = useState(60);
  const [act, busy, bad] = useAct();
  // 在小红书点书签过来：网址 #xhs= 后面带着那篇笔记，没登录时先不动它
  useEffect(() => {
    const take = async () => {
      const h = location.hash;
      if (!h.startsWith("#xhs=") || !(await fetch("/api/me")).ok) return;
      history.replaceState(null, "", location.pathname);
      try {
        setAdd({ raw: JSON.parse(decodeURIComponent(h.slice(5))) });
      } catch {
        toast("书签带过来的内容不完整，回到那篇笔记再点一次书签");
      }
    };
    take();
    addEventListener("hashchange", take);
    return () => removeEventListener("hashchange", take);
  }, []);
  if (!d) return err ? <Err text={err} retry={load} /> : <Wait />;
  const list = d.hits.filter((h) => !q.trim() || (h.title + h.kind).includes(q.trim()));
  const review = (h: Hit, ok: boolean) =>
    act(async () => {
      await api(`/api/notes/${h.id}`, { method: "PATCH", json: { review: ok ? "ok" : "rejected" } });
      await load();
      refreshMe();
      setSee(null);
      toast(ok ? "可以当对标了" : "没收下");
    });
  return (
    <>
      <div className="hd">
        <p className="mut">
          从小红书采集，近 {d.days % 30 ? `${d.days} 天` : `${d.days / 30} 个月`}且赞藏过 {d.heat} 才能当对标。
        </p>
        <div className="row">
          {d.hits.length > 12 && <input type="search" aria-label="搜标题" placeholder="搜标题" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 180 }} />}
          <button className="btn" onClick={() => setAdd(true)}>
            加一篇
          </button>
        </div>
      </div>
      {bad && <p className="warn">{bad}</p>}
      {!d.hits.length ? (
        <p className="card">还没有对标。点“加一篇”，贴上小红书的链接，或者装一个书签，看到爆款时点一下就存过来。</p>
      ) : (
        <table className="stack">
          <thead>
            <tr>
              <th>标题</th>
              <th>类型</th>
              <th className="r">赞</th>
              <th className="r">藏</th>
              <th className="r">评</th>
              <th>发布</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.slice(0, n).map((h) => (
              <tr key={h.id}>
                <td>
                  <button className="lk" onClick={() => setSee(h)}>
                    {h.title}
                  </button>{" "}
                  {h.wait && <Tag t="t2">{d.admin ? "等你看" : "等管理员看"}</Tag>}
                </td>
                <td data-l="类型">
                  <Tag t="t3">{h.kind}</Tag>
                </td>
                <td className="r" data-l="赞">
                  {h.likes}
                </td>
                <td className="r" data-l="藏">
                  {h.collects}
                </td>
                <td className="r" data-l="评">
                  {h.comments}
                </td>
                <td data-l="发布">{md(h.day)}</td>
                <td className="r">
                  {h.wait ? (
                    d.admin && (
                      <button className="gh sm" onClick={() => setSee(h)}>
                        看一眼
                      </button>
                    )
                  ) : h.fit ? (
                    <button className="gh sm" onClick={() => router.push(`/note/new?hit=${h.id}`)}>
                      照它新建笔记
                    </button>
                  ) : (
                    <span className="mut">热度不够或者太久了</span>
                  )}
                </td>
              </tr>
            ))}
            {!list.length && (
              <tr>
                <td colSpan={7} className="mut">
                  没有找到
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
      {list.length > n && (
        <p style={{ marginTop: 12 }}>
          <button className="gh" onClick={() => setN(n + 60)}>
            再看 {Math.min(60, list.length - n)} 篇
          </button>
        </p>
      )}
      {see && (
        <Dlg big title={see.title} onClose={() => setSee(null)}>
          <div className={see.cover ? "two" : ""}>
            {see.cover && <Pic path={see.cover} label="它的首图" />}
            <div className="st">
              <p>
                赞 {see.likes}，藏 {see.collects}，评 {see.comments}，{md(see.day)}发布
              </p>
              <h3>它是怎么写的</h3>
              <ol className="dl">
                {see.how.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ol>
              {see.url && (
                <p>
                  <a className="lk" href={see.url} target="_blank" rel="noreferrer">
                    打开原笔记
                  </a>
                </p>
              )}
              <div className="row">
                {see.wait && d.admin && (
                  <>
                    <button className="btn" disabled={busy} onClick={() => review(see, true)}>
                      可以当对标
                    </button>
                    <button className="gh" disabled={busy} onClick={() => review(see, false)}>
                      不要
                    </button>
                  </>
                )}
                {see.fit && (
                  <button className="btn" onClick={() => router.push(`/note/new?hit=${see.id}`)}>
                    照它新建笔记
                  </button>
                )}
                {(d.admin || see.can_delete) && (
                  <button className="gh" onClick={() => (setEdit(see), setSee(null))}>
                    修改
                  </button>
                )}
                {see.can_delete && (
                  <button className="lk" onClick={() => (setDel(see), setSee(null))}>
                    删除
                  </button>
                )}
              </div>
            </div>
          </div>
        </Dlg>
      )}
      {add && <AddHit key={add === true ? "add" : "book"} from={add === true ? undefined : add} onClose={() => setAdd(null)} onDone={load} />}
      {del && <Del kind="hit" items={[{ id: del.id, name: del.title }]} onClose={() => setDel(null)} />}
      {edit && <EditHit h={edit} onClose={() => setEdit(null)} onDone={() => (setEdit(null), load())} />}
    </>
  );
}

/** 采集时抓错了的，标题和数据能改 */
function EditHit({ h, onClose, onDone }: { h: Hit; onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState({ title: h.title, likes: String(h.likes), collects: String(h.collects), comments: String(h.comments) });
  const [act, busy, err] = useAct();
  return (
    <Dlg title="修改对标" onClose={onClose}>
      <form
        className="st"
        onSubmit={(e) => {
          e.preventDefault();
          act(async () => {
            await api(`/api/notes/${h.id}`, { method: "PATCH", json: v });
            toast("改好了");
            onDone();
          });
        }}
      >
        <Field label="标题">
          <input value={v.title} maxLength={100} autoFocus onChange={(e) => setV({ ...v, title: e.target.value })} />
        </Field>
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
        <button className="btn" disabled={busy || !v.title.trim()}>
          改好了
        </button>
      </form>
    </Dlg>
  );
}
