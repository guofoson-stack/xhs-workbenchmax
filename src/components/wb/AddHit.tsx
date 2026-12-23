"use client";
import { useEffect, useRef, useState } from "react";
import { refreshMe } from "@/components/useMe";
import { api } from "@/lib/api";
import { buildBookmarklet } from "@/lib/bookmarklet";
import { SCENES, type DecomposeResult } from "@/lib/types";
import { Dlg, Field, toast, useAct } from "./ui";

export interface FromBook {
  raw: unknown;
}
interface Got {
  note: { url: string; title: string; body: string; likes: number | null; collects: number | null; comments: number | null; published_at: string | null; cover: { dataUrl: string; mime: string } | null; imageCount?: number };
  duplicate: string | null;
}
const EMPTY = { url: "", title: "", body: "", scene: "", likes: "", collects: "", comments: "", published_at: "" };

/** 加一篇爆款：贴链接、点书签带过来，或者自己填 */
export default function AddHit({ from, onClose, onDone }: { from?: FromBook; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState(EMPTY);
  const [link, setLink] = useState("");
  const [cover, setCover] = useState<File | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [say, setSay] = useState("");
  const [act, busy, err] = useAct();
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const take = async (url: string, json: unknown) => {
    const { note: n, duplicate } = await api<Got>(url, { json });
    if (duplicate) throw new Error(duplicate);
    setF({ ...EMPTY, url: n.url, title: n.title || n.body.slice(0, 20), body: n.body, likes: String(n.likes ?? ""), collects: String(n.collects ?? ""), comments: String(n.comments ?? ""), published_at: (n.published_at ?? "").slice(0, 10) });
    setCount(n.imageCount ?? null);
    if (n.cover) setCover(new File([await (await fetch(n.cover.dataUrl)).blob()], "cover." + (n.cover.mime.split("/")[1] || "jpg"), { type: n.cover.mime }));
    setSay(n.likes == null ? "读到了，赞和收藏没读到，自己补一下" : "读到了，看一眼对不对，再点存进对标");
  };
  const first = useRef(from);
  useEffect(() => {
    const x = first.current;
    first.current = undefined;
    if (x) act(() => take("/api/import-note", x.raw));
    // 只在打开时读一次书签带来的内容
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = () =>
    act(async () => {
      let r: DecomposeResult | null = null;
      let path: string | null = null;
      let no = "";
      if (f.body.trim() || cover) {
        setSay("正在拆它是怎么写的，大约半分钟…");
        const d = new FormData();
        for (const [k, v] of Object.entries({ ...f, body: f.body.trim() || f.title })) d.set(k, v);
        if (cover) d.set("cover", cover);
        try {
          const j = await api<{ result: DecomposeResult | null; coverPath: string | null; error?: string }>("/api/decompose", { form: d });
          r = j.result;
          path = j.coverPath;
          no = j.error ?? "";
        } catch (e) {
          no = (e as Error).message;
        }
      }
      setSay("");
      const j = await api<{ pending: boolean }>("/api/notes", {
        json: {
          note: { ...f, url: f.url || link, cover_path: path, image_count: count, ...(r && { cover_text: r.cover_text, exam_name: r.exam_name, exam_category: r.exam_category, account_type: r.account_type, summary: r.summary }), scene: f.scene || r?.scene },
          elements: r?.elements ?? [],
        },
      });
      toast((j.pending ? "存好了，等管理员看过就能当对标" : "存好了") + (no ? `。没拆成它的写法：${no}` : ""));
      refreshMe();
      onDone();
      onClose();
    });

  return (
    <Dlg title="加一篇爆款" onClose={onClose}>
      <div className="st">
        <form
          className="row"
          style={{ flexWrap: "nowrap" }}
          onSubmit={(e) => {
            e.preventDefault();
            act(() => take("/api/fetch-note", { text: link }));
          }}
        >
          <input aria-label="小红书链接" style={{ flex: 1, minWidth: 0 }} placeholder="贴小红书链接，或者整段分享文字" value={link} onChange={(e) => setLink(e.target.value)} />
          <button className="gh" disabled={busy || !link.trim()}>
            读一下
          </button>
        </form>
        {say && <p className="mut">{say}</p>}
        {err && <p className="bad">{err}</p>}
        <Field label="标题">
          <input value={f.title} maxLength={100} onChange={set("title")} />
        </Field>
        <div className="fm">
          <Field label="赞">
            <input type="number" min={0} value={f.likes} onChange={set("likes")} />
          </Field>
          <Field label="藏">
            <input type="number" min={0} value={f.collects} onChange={set("collects")} />
          </Field>
          <Field label="评">
            <input type="number" min={0} value={f.comments} onChange={set("comments")} />
          </Field>
          <Field label="哪天发的">
            <input type="date" value={f.published_at} onChange={set("published_at")} />
          </Field>
          <Field label="类型">
            <select value={f.scene} onChange={set("scene")}>
              <option value="">让 AI 分</option>
              {SCENES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label="它的首图">
            <input type="file" accept="image/*" onChange={(e) => setCover(e.target.files?.[0] ?? null)} />
          </Field>
        </div>
        {cover && <p className="mut">首图有了：{cover.name}</p>}
        <Field label="正文，有正文才能拆它是怎么写的">
          <textarea rows={5} value={f.body} onChange={set("body")} />
        </Field>
        <button className="btn" disabled={busy || !f.title.trim()} onClick={save}>
          {busy ? "稍等…" : "存进对标"}
        </button>
        <Book />
      </div>
    </Dlg>
  );
}

/** 书签：在小红书网页上点一下，就把那篇带过来 */
function Book() {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    // React 不让直接写 javascript: 的链接，只能挂上去以后再设
    ref.current?.setAttribute("href", buildBookmarklet(location.origin));
  });
  return (
    <details>
      <summary className="mut">更快的办法：装一个书签，看到爆款点一下就过来</summary>
      <ol className="dl">
        <li>按 Ctrl + Shift + B，打开浏览器的书签栏</li>
        <li>
          按住这个按钮，拖到书签栏上松开{" "}
          <a
            ref={ref}
            className="btn"
            style={{ display: "inline-block", cursor: "grab" }}
            onClick={(e) => {
              e.preventDefault();
              toast("要按住它拖到书签栏上，不是点它");
            }}
          >
            存到爆款工作台
          </a>
        </li>
        <li>在小红书网页版打开一篇笔记，点一下书签，这里会自动打开并填好</li>
      </ol>
      <p>
        拖不上去的话，
        <button className="lk" type="button" onClick={() => navigator.clipboard?.writeText(buildBookmarklet(location.origin)).then(() => toast("复制好了，新建一个书签，网址粘贴这一段")) ?? toast("这个浏览器不让复制，用拖的吧")}>
          复制书签的网址
        </button>
        ，自己新建一个书签粘进去。
      </p>
    </details>
  );
}
