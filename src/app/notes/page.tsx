"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Del, usePick } from "@/components/wb/del";
import { Pic } from "@/components/wb/note/Pic";
import { NoteMore } from "@/components/wb/NoteMore";
import NoteTabs from "@/components/wb/NoteTabs";
import { Err, Tag, Wait, md, useLoad } from "@/components/wb/ui";
import { LANES, type NoteCard } from "@/lib/factoryTypes";

type Row = NoteCard & { day: string; can: boolean; link: string | null };
const TONE = ["", "t2", "t3", "t4", "t4"] as const;

/** 全部笔记：以前做的都在这里，能搜、能筛、能一起删 */
export default function NotesPage() {
  const router = useRouter();
  const { d, err, load } = useLoad<{ items: Row[]; admin: boolean }>("/api/wb/all");
  const [q, setQ] = useState("");
  const [st, setSt] = useState("");
  const [who, setWho] = useState("");
  const [max, setMax] = useState(60);
  const [del, setDel] = useState<Row[] | null>(null);
  const w = q.trim().toLowerCase();
  const list = (d?.items ?? []).filter((x) => (!w || `${x.exam} ${x.title ?? ""}`.toLowerCase().includes(w)) && (st === "" || x.st === Number(st)) && (!who || (who === "我" ? x.mine : x.who === who)));
  const show = list.slice(0, max);
  const p = usePick(show.filter((x) => x.can).map((x) => x.id));
  if (!d) return err ? <Err text={err} retry={load} /> : <Wait />;
  const people = [...new Set(d.items.filter((x) => !x.mine && x.who).map((x) => x.who!))];
  return (
    <>
      <div className="hd">
        <h1>全部笔记</h1>
        <button className="btn" onClick={() => router.push("/note/new")}>
          新建笔记
        </button>
      </div>
      <NoteTabs />
      {err && <p className="warn">{err}</p>}
      <div className="sift">
        <input type="search" aria-label="搜考试名或标题" placeholder="搜考试名或标题" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="做到哪一步" value={st} onChange={(e) => setSt(e.target.value)}>
          <option value="">全部状态</option>
          {LANES.map((l, i) => (
            <option key={l} value={i}>
              {l}
            </option>
          ))}
        </select>
        <select aria-label="谁做的" value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="">所有人</option>
          <option value="我">我做的</option>
          {people.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      {!!p.ids.length && (
        <div className="bulk">
          选了 {p.ids.length} 篇
          <button className="gh sm" onClick={() => setDel(show.filter((x) => p.ids.includes(x.id)))}>
            删除
          </button>
          <button className="lk" style={{ color: "#fff" }} onClick={p.clear}>
            不选了
          </button>
        </div>
      )}
      {!list.length ? (
        <p className="card">{d.items.length ? "没有符合的笔记，换个词或者换个状态试试。" : "还没有笔记，点右上角新建一篇。"}</p>
      ) : (
        <table className="stack">
          <thead>
            <tr>
              <th className="cb">{p.allBox}</th>
              <th className="im1" />
              <th>笔记</th>
              <th>谁做的</th>
              <th>状态</th>
              <th>哪天建的</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {show.map((x) => (
              <tr key={x.id}>
                <td className="cb">{x.can && p.box(x.id, x.title || x.exam)}</td>
                <td className="im1">{x.cover && <Pic path={x.cover} label="首图" />}</td>
                <td>
                  <Link href={`/note/${x.id}`} className="lk">
                    {x.exam}
                  </Link>
                  {x.title && <span className="mut" style={{ display: "block" }}>{x.title}</span>}
                </td>
                <td data-l="谁做的">{x.mine ? "你" : (x.who ?? "没人领")}</td>
                <td data-l="状态">
                  <Tag t={TONE[x.st]}>{LANES[x.st]}</Tag>
                </td>
                <td data-l="哪天建的">{md(x.day)}</td>
                <td className="r">
                  <span className="row" style={{ justifyContent: "flex-end" }}>
                    <Link href={`/note/${x.id}`} className="gh sm">
                      打开
                    </Link>
                    <NoteMore id={x.id} exam={x.exam} title={x.title} making={x.st < 2} can={x.can} />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {list.length > max && (
        <p style={{ marginTop: 12 }}>
          <button className="gh" onClick={() => setMax(max + 100)}>
            再看 {Math.min(100, list.length - max)} 篇
          </button>
        </p>
      )}
      {del && <Del kind="note" items={del.map((x) => ({ id: x.id, name: x.title || x.exam }))} onClose={() => setDel(null)} onDone={p.clear} />}
    </>
  );
}
