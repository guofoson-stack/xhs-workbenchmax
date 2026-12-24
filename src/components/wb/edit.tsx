"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { SUBJECTS, type Kit, type PaperInfo } from "@/lib/factoryTypes";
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
    return e ? <AddExam old={e} onClose={onClose} onDone={done} /> : <Gone what="这个考试" onClose={onClose} />;
  }
  if (kind === "paper") {
    const p = kit.papers.find((x) => x.id === id);
    return p ? <EditPaper p={p} exams={kit.exams} onClose={onClose} onDone={done} /> : <Gone what="这份卷子" onClose={onClose} />;
  }
  const w = kit.wait.find((x) => x.id === id);
  const r = kit.rows.find((x) => x.src === id);
  const s = w ? { name: w.name, subject: w.subject, area: w.area } : r && { name: r.from, subject: r.subject, area: r.area };
  return s ? <EditSource id={id} s={s} onClose={onClose} onDone={done} /> : <Gone what="这份资料" onClose={onClose} />;
}
const Gone = ({ what, onClose }: { what: string; onClose: () => void }) => (
  <Dlg title="改不了" onClose={onClose}>
    <p>{what}已经不在了，刷新一下再看。</p>
  </Dlg>
);

export function EditSource({ id, s, onClose, onDone }: { id: string; s: { name: string; subject: string; area: string }; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(s.name);
  const [subject, setSubject] = useState(s.subject);
  const [area, setArea] = useState(s.area);
  const [act, busy, err] = useAct();
  const local = subject === "省情" || subject === "市情";
  return (
    <Dlg title="修改资料" onClose={onClose}>
      <form
        className="st"
        onSubmit={(e) => {
          e.preventDefault();
          act(async () => {
            await api(`/api/sources/${id}`, { method: "PATCH", json: { name, subject, ...(local && { area }) } });
            toast("改好了");
            onDone();
          });
        }}
      >
        <Field label="名字，会写在图的标题里">
          <input value={name} maxLength={60} autoFocus onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="哪一类">
          <select value={subject} onChange={(e) => setSubject(e.target.value)}>
            {SUBJECTS.map((x) => (
              <option key={x} value={x}>
                {x === "行测" ? "职测" : x}
              </option>
            ))}
          </select>
        </Field>
        {local && (
          <Field label={subject === "省情" ? "哪个省" : "哪个市"}>
            <input value={area} maxLength={12} onChange={(e) => setArea(e.target.value)} />
          </Field>
        )}
        {err && <p className="bad">{err}</p>}
        <button className="btn" disabled={busy || !name.trim()}>
          改好了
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
    <Dlg title="修改卷子" onClose={onClose}>
      <form
        className="st"
        onSubmit={(e) => {
          e.preventDefault();
          act(async () => {
            await api(`/api/wb/papers/${p.id}`, { method: "PATCH", json: { title, kind, ...(exam && { exam_id: exam }) } });
            toast("改好了");
            onDone();
          });
        }}
      >
        <Field label="名字">
          <input value={title} maxLength={60} autoFocus onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="哪一类">
          <select value={kind} onChange={(e) => setKind(e.target.value as PaperInfo["kind"])}>
            <option value="yt">押题卷</option>
            <option value="zt">历年真题</option>
          </select>
        </Field>
        <Field label="给哪个考试用">
          <select value={exam} onChange={(e) => setExam(e.target.value)}>
            {!exams.some((x) => x.id === exam) && <option value={exam}>{p.exam}（已经删了）</option>}
            {exams.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </Field>
        {err && <p className="bad">{err}</p>}
        <button className="btn" disabled={busy || !title.trim()}>
          改好了
        </button>
      </form>
    </Dlg>
  );
}
