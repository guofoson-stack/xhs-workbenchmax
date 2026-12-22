"use client";
import { useState } from "react";
import { IMAGE_ROLES, MAX_INNER, fileUrl } from "@/lib/ticketTypes";
import { Drop, type StepProps } from "./shared";

export default function InnerStep({ t, locked, busy, act, go }: StepProps) {
  const [progress, setProgress] = useState("");
  const [drag, setDrag] = useState<string | null>(null);
  const off = locked || !!busy || !!progress;
  const url = `/api/tickets/${t.id}/files`;
  const ids = t.images.map((x) => x.id);

  async function add(files: File[]) {
    // 一张一张传，顺序和选的一样；中间有一张失败就停，前面的都留着
    for (const [i, file] of files.entries()) {
      setProgress(`上传第 ${i + 1} / ${files.length} 张…`);
      const form = new FormData();
      form.append("kind", "inner");
      form.append("file", file);
      if (!(await act("upload", url, { form }))) break;
    }
    setProgress("");
  }

  function move(id: string, to: number) {
    const order = ids.filter((x) => x !== id);
    order.splice(Math.max(0, Math.min(order.length, to)), 0, id);
    if (order.join() !== ids.join()) act("order", url, { method: "PATCH", json: { order } });
  }

  const finish = async () => {
    if (locked || t.inner_done) return go("copy");
    if (await act("done", `/api/tickets/${t.id}`, { method: "PATCH", json: { inner_done: true } })) go("copy");
  };

  const want = (t.bench?.image_count ?? 0) - 1;
  return (
    <section className="card space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-bold">图序</h2>
        <span className="text-xs text-muted">
          拖动或点箭头调顺序，标一下每张放的是什么，写正文时会对上
          {want > 0 ? `。对标有 ${want} 张次图` : ""}
        </span>
      </div>
      <datalist id="image-roles">
        {IMAGE_ROLES.map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>
      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <li className="rounded-xl border border-line bg-paper p-2">
          {t.cover_path ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={fileUrl(t.cover_path)} alt="封面" className="aspect-[3/4] w-full rounded-lg object-contain" />
          ) : (
            <button className="flex aspect-[3/4] w-full items-center justify-center rounded-lg bg-white text-sm text-muted" onClick={() => go("cover")}>
              封面还没传
            </button>
          )}
          <div className="mt-2 text-sm">图 1　封面</div>
        </li>
        {t.images.map((x, i) => (
          <li
            key={x.id}
            draggable={!off}
            onDragStart={() => setDrag(x.id)}
            onDragEnd={() => setDrag(null)}
            onDragOver={(e) => drag && e.preventDefault()}
            onDrop={(e) => {
              if (!drag) return;
              e.preventDefault();
              move(drag, i);
              setDrag(null);
            }}
            className={`rounded-xl border bg-white p-2 ${drag === x.id ? "border-brand opacity-50" : "border-line"} ${off ? "" : "cursor-grab"}`}
          >
            <a href={fileUrl(x.path)} target="_blank" rel="noreferrer" draggable={false}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={fileUrl(x.path)} alt={`图 ${i + 2}${x.role ? "：" + x.role : ""}`} draggable={false} className="aspect-[3/4] w-full rounded-lg bg-paper object-contain" />
            </a>
            <div className="mt-2 flex items-center gap-1 text-sm">
              <span className="shrink-0">图 {i + 2}</span>
              <input
                key={x.role ?? ""}
                className="input min-w-0 px-2 py-1 text-xs"
                list="image-roles"
                defaultValue={x.role ?? ""}
                disabled={locked}
                placeholder="放的是什么"
                aria-label={`图 ${i + 2} 放的是什么`}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                onBlur={(e) => e.target.value.trim() !== (x.role ?? "") && act("role", url, { method: "PATCH", json: { image_id: x.id, role: e.target.value } })}
              />
            </div>
            <div className="mt-1 flex justify-between text-xs text-muted">
              <span className="flex gap-1">
                <button className="rounded px-1.5 py-0.5 hover:bg-paper disabled:opacity-30" disabled={off || i === 0} onClick={() => move(x.id, i - 1)} aria-label={`图 ${i + 2} 往前移`}>
                  ←
                </button>
                <button className="rounded px-1.5 py-0.5 hover:bg-paper disabled:opacity-30" disabled={off || i === t.images.length - 1} onClick={() => move(x.id, i + 1)} aria-label={`图 ${i + 2} 往后移`}>
                  →
                </button>
              </span>
              <button className="hover:text-brand disabled:opacity-30" disabled={off} onClick={() => act("del", `${url}?image=${x.id}`, { method: "DELETE" })}>
                删除
              </button>
            </div>
          </li>
        ))}
      </ol>
      {t.images.length < MAX_INNER && (
        <Drop multiple disabled={off} onFiles={add}>
          <b>{progress || "把次图拖进来，或点这里选图，可以一次选多张"}</b>
          <span className="text-xs text-muted">从资料包里导出的页、稿定做的图都行，也可以 Ctrl+V 粘贴</span>
        </Drop>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted">确认图里没有价格、联系方式和二维码，年份和考试名都对。</p>
        <button className={t.images.length ? "btn" : "btn-ghost"} disabled={!!busy || !!progress} onClick={finish}>
          {t.images.length ? "次图完成，去写文案" : "这篇只发封面，去写文案"}
        </button>
      </div>
    </section>
  );
}
