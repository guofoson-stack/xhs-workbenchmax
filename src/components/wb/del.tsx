"use client";
import { useState } from "react";
import { refreshMe } from "@/components/useMe";
import { api } from "@/lib/api";
import { KINDS, type TrashKind } from "@/lib/trashTypes";
import { Dlg, changed, toast, useAct } from "./ui";

/** 删掉以后会怎样，按种类说清楚 */
const SAY: Record<TrashKind, string> = {
  note: "会从今日、全部笔记和复盘里拿掉，用到的内容让出来给别人用。",
  exam: "做过的笔记都还在，只是这个考试不再出现在列表里。",
  src: "拆出来的内容一起删。已经提交的图不受影响，还没做完的笔记会换别的内容。",
  paper: "已经提交的图不受影响，还没做完的笔记要换别的题。",
  photo: "已经提交的图不受影响，还没做完的笔记会换用别的图片。",
  hit: "照它做过的笔记不受影响。",
};
const UNIT: Record<TrashKind, string> = { note: "篇笔记", exam: "个考试", src: "份资料", paper: "份卷子", photo: "张照片", hit: "篇对标" };

/** 删除：先问一句，删完还能马上撤销，30 天内能从回收站找回 */
export function Del({ kind, items, before, onDone, onClose }: { kind: TrashKind; items: { id: string; name: string }[]; before?: () => Promise<unknown>; onDone?: () => void; onClose: () => void }) {
  const [act, busy, err] = useAct();
  const n = items.length;
  return (
    <Dlg title={n > 1 ? `删掉这 ${n} ${UNIT[kind]}？` : `删掉${KINDS[kind]}“${items[0].name}”？`} onClose={onClose}>
      <div className="st">
        <p>{SAY[kind]}删错了能找回，回收站里留 30 天。</p>
        {err && <p className="bad">{err}</p>}
        <div className="row">
          <button
            className="btn"
            disabled={busy}
            onClick={() =>
              act(async () => {
                await before?.();
                const j = await api<{ done: string[]; bad: string }>("/api/wb/trash", { json: { action: "del", kind, ids: items.map((x) => x.id) } });
                onClose();
                onDone?.();
                changed();
                refreshMe();
                toast(j.bad || (n > 1 ? `删掉了 ${n} ${UNIT[kind]}` : "删掉了"), () =>
                  api("/api/wb/trash", { json: { action: "back", ids: j.done } }).then(
                    () => (changed(), refreshMe(), toast("找回来了")),
                    (e: Error) => toast(e.message),
                  ),
                );
              })
            }
          >
            删掉
          </button>
          <button className="gh" onClick={onClose}>
            先不删
          </button>
        </div>
      </div>
    </Dlg>
  );
}

/** 表格上面那一条：全选，和选中以后能做的事。没选的时候也在，找得到 */
export function PickBar({ p, n, unit, children }: { p: ReturnType<typeof usePick>; n: number; unit: string; children?: React.ReactNode }) {
  const on = p.ids.length;
  return (
    <div className="sticky top-2 z-[9] mb-3 flex min-h-[46px] flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line bg-white px-3 py-1.5 text-sm" role="group" aria-label="批量处理">
      <button className="gh sm" onClick={p.all ? p.clear : p.pickAll}>
        {p.all ? "取消全选" : `全选 ${n} ${unit}`}
      </button>
      <span className="text-muted">{on ? `选了 ${on} ${unit}` : "勾上几份，可以一起处理"}</span>
      {children}
    </div>
  );
}

/** 表格里勾选好几个 */
export function usePick(ids: string[]) {
  const [on, set] = useState<string[]>([]);
  const now = on.filter((x) => ids.includes(x));
  const all = !!ids.length && now.length === ids.length;
  return {
    ids: now,
    all,
    clear: () => set([]),
    pickAll: () => set(ids),
    box: (id: string, label: string) => <input type="checkbox" className="ckb" aria-label={`选中${label}`} checked={now.includes(id)} onChange={() => set(now.includes(id) ? now.filter((x) => x !== id) : [...now, id])} />,
    allBox: <input type="checkbox" className="ckb" aria-label="全选" checked={all} disabled={!ids.length} ref={(e) => void (e && (e.indeterminate = !!now.length && !all))} onChange={() => set(all ? [] : ids)} />,
  };
}
