"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { guessCat } from "@/lib/cats";
import { shortExam } from "@/lib/examName";
import { Dlg, Field, toast, useAct } from "./ui";

/** 录一个考试，或者改已经录的 */
export function AddExam({ old, cats = [], cat0 = "", onDone, onClose }: { old?: { id: string; name: string; short: string; city: string; cat?: string; date?: string }; cats?: { id: string; name: string }[]; cat0?: string; onDone: (id: string) => void; onClose: () => void }) {
  const [name, setName] = useState(old?.name ?? "");
  const [short, setShort] = useState(old?.short ?? "");
  const [city, setCity] = useState(old?.city ?? "");
  const [date, setDate] = useState(old?.date ?? "");
  // 类目：没选过就按考试名认
  const [cat, setCat] = useState<string | null>(old ? (old.cat ?? "") : null);
  const catNow = cat ?? (guessCat(name, cats) || cat0);
  const [act, busy, err] = useAct();
  return (
    <Dlg title={old ? `编辑考试：${old.name}` : "新增考试"} onClose={onClose}>
      <form
        className="st"
        onSubmit={(e) => {
          e.preventDefault();
          act(async () => {
            const j = await api<{ id?: string }>(old ? `/api/wb/exams/${old.id}` : "/api/wb/exams", old ? { method: "PATCH", json: { name, short: old.short === shortExam(old.name) && short === old.short ? shortExam(name) : short, city, ...(cats.length && { cat_id: catNow }), ...(old.date !== undefined && { date }) } } : { json: { name, short: short.trim() || shortExam(name), city, date, ...(catNow && { cat_id: catNow }) } });
            toast(old ? "已保存" : "考试已新增");
            onDone(old?.id ?? j.id!);
          });
        }}
      >
        <Field label="考试名称">
          <input value={name} maxLength={40} placeholder="例如 26长沙事业单位" autoFocus onChange={(e) => setName(e.target.value)} />
        </Field>
        {!!cats.length && (
          <Field label="所属类目（自动载入该类目的通用资料）">
            <select value={catNow} onChange={(e) => setCat(e.target.value)}>
              <option value="">未归类</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="图片上显示的名称（建议 10 个字以内）">
          <input value={short} maxLength={24} placeholder={name.trim() ? shortExam(name) : "例如 国家粮食局"} onChange={(e) => setShort(e.target.value)} />
        </Field>
        <Field label="所在城市（用于匹配地标照片，全国性考试可留空）">
          <input value={city} maxLength={12} placeholder="长沙" onChange={(e) => setCity(e.target.value)} />
        </Field>
        {(!old || old.date !== undefined) && (
          <Field label="笔试日期（未公布可留空）">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        )}
        {old && <p className="mut">制作中的笔记，图片和标题正文中的考试名称将同步更新。</p>}
        {err && <p className="bad">{err}</p>}
        <button className="btn" disabled={busy || !name.trim()}>
          {old ? "保存" : "新增"}
        </button>
      </form>
    </Dlg>
  );
}
