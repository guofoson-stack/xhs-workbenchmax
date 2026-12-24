"use client";
import { useState } from "react";
import { Field, toast, useAct } from "@/components/wb/ui";
import { api } from "@/lib/api";
import { draftTitles } from "@/lib/draftCopy";
import { MAX_TITLE } from "@/lib/ticketTypes";
import type { StepProps } from "./Note";

/* ---------- 8 标题正文 ---------- */
export default function Words({ api: n, note, count }: StepProps) {
  const [act, busy, err] = useAct();
  const [tag, setTag] = useState("");
  const title = note.title ?? "";
  const len = [...title].length;
  const cnt = Number(/一共 ?(\d+) ?张/.exec(note.body)?.[1] ?? 0);
  const next = () => {
    if (!note.spec) return;
    const tset = note.spec.tset + 1;
    n.save({ spec: { ...note.spec, tset }, titles: draftTitles(note.ex, note.kind, tset) });
  };
  const ai = (scope: "titles" | "body") =>
    act(async () => {
      await n.flush();
      const j = await api<{ titles: string[]; body: string; tags: string[] }>(`/api/wb/notes/${note.id}/copy`, { json: { scope } });
      const old = { title, body: note.body, tags: note.tags };
      if (scope === "titles") n.save({ titles: j.titles });
      else {
        n.save({ body: j.body, ...(j.tags.length && { tags: j.tags.map((t) => t.replace(/^#/, "")) }) });
        toast("正文写好了，记得看一遍", () => n.save({ body: old.body, tags: old.tags }));
      }
    });
  const addTag = () => {
    const l = tag.split(/[\s#，,、]+/).filter(Boolean);
    if (l.length) n.save({ tags: [...new Set([...note.tags, ...l])].slice(0, 15) });
    setTag("");
  };
  const checks = note.checks.filter((c) => c.key !== "title" && c.key !== "images");
  return (
    <>
      <div className="card st">
        <div className="row sp">
          <h2>标题</h2>
          <div className="row">
            <button className="gh sm" disabled={busy || !note.can_edit} onClick={next}>
              换一批
            </button>
            <button className="gh sm" disabled={busy} onClick={() => ai("titles")}>
              {busy ? "正在写…" : "让 AI 写一批"}
            </button>
          </div>
        </div>
        <div className="row">
          {note.titles.map((t) => (
            <button key={t} className="gh" aria-pressed={t === title} style={{ whiteSpace: "normal", textAlign: "left" }} onClick={() => n.save({ title: t })}>
              {t}
            </button>
          ))}
        </div>
        <Field label="可以直接改">
          <input value={title} maxLength={60} onChange={(e) => n.save({ title: e.target.value })} />
        </Field>
        <p className={len > MAX_TITLE ? "bad" : "mut"}>
          {len} / {MAX_TITLE} 个字
        </p>
        {err && <p className="bad">{err}</p>}
      </div>
      <div className="card st" style={{ marginTop: 14 }}>
        <div className="row sp">
          <h2>正文</h2>
          <button className="gh sm" disabled={busy} onClick={() => ai("body")}>
            {busy ? "正在写…" : "让 AI 重写"}
          </button>
        </div>
        <textarea rows={11} aria-label="正文" value={note.body} maxLength={3000} onChange={(e) => n.save({ body: e.target.value })} />
        <div className="row">
          {note.tags.map((t) => (
            <button key={t} className="tag t3" aria-label={`去掉标签 ${t}`} title="点一下去掉" onClick={() => n.save({ tags: note.tags.filter((x) => x !== t) })}>
              #{t} ×
            </button>
          ))}
          <input
            aria-label="加标签"
            placeholder="加标签，回车"
            style={{ width: 150, minHeight: 34, padding: "4px 10px", fontSize: 14 }}
            maxLength={40}
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            onBlur={addTag}
            onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && (e.preventDefault(), addTag())}
          />
        </div>
      </div>
      <div className="card" style={{ marginTop: 14 }}>
        <h2>发之前查一遍</h2>
        <ul className="chk">
          <li className={len > MAX_TITLE || !len ? "w" : ""}>{!len ? "标题还没写" : len > MAX_TITLE ? `标题超了 ${len - MAX_TITLE} 个字` : `标题没有超过 ${MAX_TITLE} 个字`}</li>
          <li className={cnt && cnt !== count + 1 ? "w" : ""}>{cnt && cnt !== count + 1 ? `正文写了 ${cnt} 张，实际是 ${count + 1} 张` : "正文里的张数和图对得上"}</li>
          {checks.map((c) => (
            <li key={c.key} className={c.level === "warn" ? "w" : ""}>
              {c.label}：{c.text}
              {c.level === "warn" && c.items?.slice(0, 4).map((x) => (
                <span key={x} className="mut" style={{ display: "block" }}>
                  {x}
                </span>
              ))}
            </li>
          ))}
        </ul>
        <p className="mut">标题和正文的初稿不用 AI，按这篇的内容拼出来的。</p>
      </div>
    </>
  );
}
