"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import type { Kit, PaperInfo } from "@/lib/factoryTypes";
import { AddExam } from "./AddExam";
import { Dlg, Field, changed, toast, useAct } from "./ui";

export type EditKind = "exam" | "src" | "paper";

/** 改考试、资料、卷子。在哪一页点的都是同一个框 */
export function Edit({ kind, id, kit, onDone, onClose }: { kind: EditKind; id: string; kit: Kit; onDone?: () => void; onClose: () => void }) {
  const done = () => {
    onClose();
    onDone?.();
    changed();
  };
  if (kind === "exam") {
    const e = kit.exams.find((x) => x.id === id);
    return e ? <AddExam old={e} cats={kit.cats} onClose={onClose} onDone={done} /> : <Gone what="该考试" onClose={onClose} />;
  }
  if (kind === "paper") {
    const p = kit.papers.find((x) => x.id === id);
    return p ? <EditPaper p={p} exams={kit.exams} onClose={onClose} onDone={done} /> : <Gone what="该试卷" onClose={onClose} />;
  }
  const w = kit.wait.find((x) => x.id === id);
  const r = kit.rows.find((x) => x.src === id);
  const s = w ? { name: w.name, label: w.label, exam_id: w.exam_id, cats: w.cats } : r && { name: r.from, label: r.label, exam_id: r.exam_id, cats: r.cats };
  return s ? <EditSource id={id} s={s} cats={kit.cats} exams={kit.exams} onClose={onClose} onDone={done} /> : <Gone what="该资料" onClose={onClose} />;
}
const Gone = ({ what, onClose }: { what: string; onClose: () => void }) => (
  <Dlg title="无法编辑" onClose={onClose}>
    <p>{what}已不存在，请刷新页面后重试。</p>
  </Dlg>
);

type Scope = { exam_id: string; cats: string[] };
/** 适用范围：类目通用（可以勾几个类目，一个不勾是全部类目），或者仅限一个考试 */
export function ScopeFields({ v, set, cats, exams, gone }: { v: Scope; set: (v: Scope) => void; cats: { id: string; name: string }[]; exams: { id: string; name: string }[]; gone?: string }) {
  const one = !!v.exam_id;
  return (
    <fieldset className="st">
      <legend className="mb-1.5 text-[13.5px] text-muted">适用范围</legend>
      <label className="flex items-start gap-2.5">
        <input type="radio" name="scope" className="ckb mt-[3px] shrink-0" checked={!one} onChange={() => set({ exam_id: "", cats: v.cats })} />
        <span>
          <b>类目通用</b>
          <span className="mut">　该类目下的考试自动载入，可多选</span>
        </span>
      </label>
      {!one && (
        <div className="ml-7 grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-x-3 gap-y-1">
          <label className="row col-span-full" style={{ flexWrap: "nowrap" }}>
            <input type="checkbox" checked={!v.cats.length} onChange={(e) => set({ exam_id: "", cats: e.target.checked ? [] : cats.slice(0, 1).map((c) => c.id) })} />
            <span>全部类目</span>
          </label>
          {cats.map((c) => (
            <label key={c.id} className="row" style={{ flexWrap: "nowrap" }}>
              <input type="checkbox" checked={v.cats.includes(c.id)} onChange={(e) => set({ exam_id: "", cats: e.target.checked ? [...v.cats, c.id] : v.cats.filter((x) => x !== c.id) })} />
              <span>{c.name}</span>
            </label>
          ))}
        </div>
      )}
      <label className="flex items-start gap-2.5">
        <input type="radio" name="scope" className="ckb mt-[3px] shrink-0" checked={one} disabled={!exams.length && !v.exam_id} onChange={() => set({ exam_id: exams[0]?.id ?? "", cats: v.cats })} />
        <span>
          <b>仅限单个考试</b>
          <span className="mut">　真题、地方性内容等</span>
        </span>
      </label>
      {one && (
        <select className="ml-7 !w-auto" aria-label="选择考试" value={v.exam_id} onChange={(e) => set({ exam_id: e.target.value, cats: v.cats })}>
          {!exams.some((x) => x.id === v.exam_id) && <option value={v.exam_id}>{gone || "已删除的考试"}</option>}
          {exams.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      )}
    </fieldset>
  );
}
const scopeJson = (v: Scope) => (v.exam_id ? { exam_id: v.exam_id } : { exam_id: "", cats: v.cats });

/** 一份或几份资料一起设置适用范围 */
export function ScopeDlg({ items, cats, exams, onClose, onDone }: { items: { id: string; name: string; exam_id: string; cats: string[]; exam?: string }[]; cats: { id: string; name: string }[]; exams: { id: string; name: string }[]; onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState<Scope>({ exam_id: items[0].exam_id, cats: items[0].cats });
  const [act, busy, err, setErr] = useAct();
  return (
    <Dlg title={items.length > 1 ? `设置 ${items.length} 份资料的适用范围` : `适用范围：${items[0].name}`} onClose={onClose}>
      <form
        className="st"
        onSubmit={(e) => {
          e.preventDefault();
          act(async () => {
            const r = await Promise.allSettled(items.map((s) => api(`/api/sources/${s.id}`, { method: "PATCH", json: scopeJson(v) })));
            const bad = r.filter((x) => x.status === "rejected").length;
            if (bad === items.length) return setErr((r[0] as PromiseRejectedResult).reason?.message ?? "保存失败，请重试");
            toast(bad ? `${items.length - bad} 份已更新，${bad} 份更新失败` : "适用范围已更新");
            onDone();
          });
        }}
      >
        <ScopeFields v={v} set={setV} cats={cats} exams={exams} gone={items[0].exam} />
        {err && <p className="bad">{err}</p>}
        <button className="btn" disabled={busy}>
          保存
        </button>
      </form>
    </Dlg>
  );
}

export function EditSource({ id, s, cats, exams, onClose, onDone }: { id: string; s: { name: string; label: string; exam_id: string; cats: string[]; exam?: string }; cats: { id: string; name: string }[]; exams: { id: string; name: string }[]; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(s.name);
  const [label, setLabel] = useState(s.label);
  const [scope, setScope] = useState<Scope>({ exam_id: s.exam_id, cats: s.cats });
  const [act, busy, err] = useAct();
  const moved = scope.exam_id !== s.exam_id || scope.cats.join() !== s.cats.join();
  return (
    <Dlg title="编辑资料" onClose={onClose}>
      <form
        className="st"
        onSubmit={(e) => {
          e.preventDefault();
          act(async () => {
            await api(`/api/sources/${id}`, { method: "PATCH", json: { name, label, ...(moved && scopeJson(scope)) } });
            toast("已保存");
            onDone();
          });
        }}
      >
        <Field label="资料名称（显示在图片标题中）">
          <input value={name} maxLength={60} autoFocus onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="栏目名称（如公基、企业文化；同栏目的资料在出图时归为一组）">
          <input value={label} maxLength={12} onChange={(e) => setLabel(e.target.value.replace(/[\s~:：]/g, ""))} />
        </Field>
        <ScopeFields v={scope} set={setScope} cats={cats} exams={exams} gone={s.exam} />
        {err && <p className="bad">{err}</p>}
        <button className="btn" disabled={busy || !name.trim() || !label.trim()}>
          保存
        </button>
      </form>
    </Dlg>
  );
}

export function EditPaper({ p, exams, onClose, onDone }: { p: PaperInfo; exams: Kit["exams"]; onClose: () => void; onDone: () => void }) {
  const [title, setTitle] = useState(p.title);
  const [kind, setKind] = useState(p.kind);
  const [exam, setExam] = useState(p.exam_id ?? "");
  const [act, busy, err] = useAct();
  return (
    <Dlg title="编辑试卷" onClose={onClose}>
      <form
        className="st"
        onSubmit={(e) => {
          e.preventDefault();
          act(async () => {
            await api(`/api/wb/papers/${p.id}`, { method: "PATCH", json: { title, kind, ...(exam && { exam_id: exam }) } });
            toast("已保存");
            onDone();
          });
        }}
      >
        <Field label="试卷名称">
          <input value={title} maxLength={60} autoFocus onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="试卷类型">
          <select value={kind} onChange={(e) => setKind(e.target.value as PaperInfo["kind"])}>
            <option value="yt">押题卷</option>
            <option value="zt">历年真题</option>
          </select>
        </Field>
        <Field label="所属考试">
          <select value={exam} onChange={(e) => setExam(e.target.value)}>
            {!exams.some((x) => x.id === exam) && <option value={exam}>{p.exam}（已删除）</option>}
            {exams.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </Field>
        {err && <p className="bad">{err}</p>}
        <button className="btn" disabled={busy || !title.trim()}>
          保存
        </button>
      </form>
    </Dlg>
  );
}
