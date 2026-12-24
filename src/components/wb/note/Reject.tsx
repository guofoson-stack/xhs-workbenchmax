"use client";
import { useState } from "react";
import { refreshMe } from "@/components/useMe";
import { Dlg, Field, toast, useAct } from "@/components/wb/ui";
import { api } from "@/lib/api";

export function Reject({ id, onDone, onClose }: { id: string; onDone: (j: never) => void; onClose: () => void }) {
  const [t, setT] = useState("");
  const [act, busy, err] = useAct();
  return (
    <Dlg title="退回哪里要改" onClose={onClose}>
      <div className="st">
        <div className="row">
          {["首图字太小", "换一个样式", "标题太平", "次图内容重复"].map((x) => (
            <button key={x} className="gh sm" onClick={() => setT(x)}>
              {x}
            </button>
          ))}
        </div>
        <Field label="说清楚要改什么">
          <input value={t} maxLength={80} onChange={(e) => setT(e.target.value)} />
        </Field>
        {err && <p className="bad">{err}</p>}
        <button
          className="btn"
          disabled={busy || !t.trim()}
          onClick={() =>
            act(async () => {
              onDone((await api(`/api/wb/notes/${id}/flow`, { json: { action: "reject", note: t } })) as never);
              toast("退回到制作中了");
              refreshMe();
              onClose();
            })
          }
        >
          退回
        </button>
      </div>
    </Dlg>
  );
}
