"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { Dlg, Field, toast, useAct } from "./ui";

/** 录一个考试，或者改已经录的 */
export function AddExam({ old, onDone, onClose }: { old?: { id: string; name: string; short: string; city: string; date: string }; onDone: (id: string) => void; onClose: () => void }) {
  const [name, setName] = useState(old?.name ?? "");
  const [short, setShort] = useState(old?.short ?? "");
  const [city, setCity] = useState(old?.city ?? "");
  const [date, setDate] = useState(old?.date ?? "");
  const [act, busy, err] = useAct();
  return (
    <Dlg title={old ? `改 ${old.name}` : "录一个考试"} onClose={onClose}>
      <form
        className="st"
        onSubmit={(e) => {
          e.preventDefault();
          act(async () => {
            const j = await api<{ id?: string }>(old ? `/api/wb/exams/${old.id}` : "/api/wb/exams", old ? { method: "PATCH", json: { short, city, date } } : { json: { name, city, date } });
            toast(old ? "改好了" : "录好了");
            onDone(old?.id ?? j.id!);
          });
        }}
      >
        {old ? (
          <Field label="图上写的考试名，越短越好">
            <input value={short} maxLength={24} onChange={(e) => setShort(e.target.value)} />
          </Field>
        ) : (
          <Field label="考试名">
            <input value={name} maxLength={40} placeholder="比如 26长沙事业单位" autoFocus onChange={(e) => setName(e.target.value)} />
          </Field>
        )}
        <Field label="城市，用来带出地标照片">
          <input value={city} maxLength={12} placeholder="长沙" onChange={(e) => setCity(e.target.value)} />
        </Field>
        <Field label="笔试日期，还没公布就空着">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        {err && <p className="bad">{err}</p>}
        <button className="btn" disabled={busy || (!old && !name.trim()) || !city.trim()}>
          {old ? "改好了" : "录进去"}
        </button>
      </form>
    </Dlg>
  );
}
