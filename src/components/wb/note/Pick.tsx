"use client";
import { useState } from "react";
import { Dlg, Field, Tag } from "@/components/wb/ui";
import { newKey, segOf, sortRows, takeSegs, usedBy } from "@/lib/factoryPick";
import type { Img, Kit, Row, Seg } from "@/lib/factoryTypes";

export const usedTag = (kit: Kit, r: Row, s: Seg) => {
  const u = usedBy(kit.uses, r.src, r.mode, s.a, s.b)[0];
  return u ? <Tag t="t2">{u.mine ? "你用过" : `${u.who}用过`}</Tag> : null;
};

/** 选一段内容：加一张，或者把一张换掉 */
export default function Pick({ kit, list, old, onPick, onClose }: { kit: Kit; list: Img[]; old?: Img; onPick: (i: Img) => void; onClose: () => void }) {
  const rows = sortRows(kit.rows);
  const [key, setKey] = useState(old ? old.src + old.mode : (rows[0]?.key ?? ""));
  const row = rows.find((r) => r.key === key) ?? rows[0];
  if (!row)
    return (
      <Dlg title="选内容" onClose={onClose}>
        <p>还没有能用的资料。</p>
      </Dlg>
    );
  const has = (s: Seg) => list.some((i) => i.src === row.src && i.mode === row.mode && i.a === s.a);
  const pick = (a: number) => {
    onPick({ id: newKey(), src: row.src, mode: row.mode, a });
    onClose();
  };
  return (
    <Dlg title={old ? "换一段内容" : "加一张"} onClose={onClose}>
      <div className="st">
        {old && <p className="mut">现在是：{segOf(kit.rows, old)?.title ?? "资料不在了"}。换掉以后，这张图上改过的字也会一起换掉。</p>}
        <Field label="科目">
          <select value={row.key} onChange={(e) => setKey(e.target.value)}>
            {rows.map((r) => (
              <option key={r.key} value={r.key}>
                {r.subject === r.name ? r.name : `${r.subject}：${r.name}`}
              </option>
            ))}
          </select>
        </Field>
        <button className="btn" onClick={() => pick(takeSegs(row, 1, kit.uses, list)[0] ?? row.segs[0].a)}>
          随便来一段没用过的
        </button>
        <div className="ps" style={{ maxHeight: "46vh", overflow: "auto" }}>
          {row.segs.map((s) => (
            <button key={s.a} className="gh sm" disabled={has(s)} style={{ whiteSpace: "normal", textAlign: "left" }} onClick={() => pick(s.a)}>
              {s.title} {has(s) ? <Tag>这篇已经有了</Tag> : usedTag(kit, row, s)}
            </button>
          ))}
        </div>
      </div>
    </Dlg>
  );
}
