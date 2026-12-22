"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { IMAGE_ROLES, MAX_INNER, SHARED, fileUrl, type Check, type MaterialPage, type Pack } from "@/lib/ticketTypes";
import { Checks, Drop, type StepProps } from "./shared";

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
  const total = t.images.length;
  const bad = t.images.flatMap((x, i) => (x.hits.length ? [`图 ${i + 2} 里有「${x.hits.join("」「")}」`] : []));
  const old = t.images.flatMap((x, i) => (x.stale ? [`图 ${i + 2}${x.role ? `「${x.role}」` : ""}`] : []));
  const unnamed = t.images.filter((x) => !x.role).length;
  const checks: Check[] = [
    { key: "count", label: "张数", level: "ok", text: `${total} 张次图${want > 0 ? `，对标有 ${want} 张` : ""}` },
    { key: "role", label: "每张标了是什么", level: unnamed ? "warn" : "ok", text: unnamed ? `${unnamed} 张没标` : "都标了" },
    { key: "stale", label: "过期内容", level: old.length ? "warn" : "ok", text: old.length ? `${old.length} 张要换新版` : "没有", items: old.length ? old : undefined },
    { key: "words", label: "违禁词", level: bad.length ? "warn" : "ok", text: bad.length ? `${bad.length} 张有` : "没有发现", items: bad.length ? bad : undefined },
  ];
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,24%)]">
      <div className="min-w-0 space-y-4">
        <section className="card space-y-3">
          <div className="head">
            <h2>图序</h2>
            <span>拖动或点箭头调顺序，标一下每张放的是什么，写正文时会对上</span>
          </div>
          <datalist id="image-roles">
            {IMAGE_ROLES.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4 2xl:grid-cols-7">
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
        </section>
        {!locked && total < MAX_INNER && (
          <>
            <section className="card flex flex-wrap items-center justify-between gap-3">
              <div className="head">
                <h2>在工作台里做次图</h2>
                <span>押题、考情、范文、笔记、经验都能排，做好直接放进这篇</span>
              </div>
              <Link href={`/yati?ticket=${t.id}&view=inner`} className="btn">
                去做次图
              </Link>
            </section>
            <Picker exam={t.exam_name} disabled={off} picked={(id) => act("pick", `/api/tickets/${t.id}/pages`, { json: { page_id: id } })} />
            <section className="card space-y-3">
              <div className="head">
                <h2>自己传图</h2>
                <span>稿定做的图、素材库里没有的页</span>
              </div>
              <Drop multiple disabled={off} onFiles={add}>
                <b>{progress || "把次图拖进来，或点这里选图，可以一次选多张"}</b>
                <span className="text-xs text-muted">也可以 Ctrl+V 粘贴</span>
              </Drop>
            </section>
          </>
        )}
      </div>
      <aside className="card space-y-3 lg:sticky lg:top-4">
        <h2 className="text-base font-bold">检查</h2>
        <Checks checks={checks} />
        <button className={`${total ? "btn" : "btn-ghost"} w-full`} disabled={!!busy || !!progress} onClick={finish}>
          {total ? "次图完成，去写文案" : "这篇只发封面，去写文案"}
        </button>
        <p className="text-xs text-muted">违禁词只能查从 PDF 拆出来的页。自己传的图，要看一眼有没有价格、联系方式和二维码。</p>
      </aside>
    </div>
  );
}

interface Materials {
  shared: MaterialPage[];
  packs: (Pack & { match: boolean })[];
}

/** 挑内容：资料包的页和共性内容，点一下就加到图序最后 */
function Picker({ exam, disabled, picked }: { exam: string; disabled: boolean; picked: (id: string) => Promise<unknown> }) {
  const [d, setD] = useState<Materials | null>(null);
  const [tab, setTab] = useState("");
  const [pack, setPack] = useState<{ id: string; pages: MaterialPage[] } | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api<Materials>("/api/materials?exam=" + encodeURIComponent(exam)).then(
      (j) => {
        setD(j);
        setTab((v) => v || (j.packs[0]?.match ? j.packs[0].id : j.shared.length ? (Object.keys(SHARED).find((s) => j.shared.some((p) => p.shared === s)) ?? "") : (j.packs[0]?.id ?? "")));
      },
      (e) => setErr(e.message),
    );
  }, [exam]);

  const isPack = !!d?.packs.some((p) => p.id === tab);
  useEffect(() => {
    if (!isPack) return;
    let live = true;
    api<{ pages: MaterialPage[] }>(`/api/materials/packs/${tab}`).then(
      (j) => live && setPack({ id: tab, pages: j.pages }),
      (e) => live && setErr(e.message),
    );
    return () => {
      live = false;
    };
  }, [tab, isPack]);

  const pages = isPack ? (pack?.id === tab ? pack.pages : null) : (d?.shared.filter((p) => p.shared === tab) ?? []);
  const empty = d && !d.packs.length && !d.shared.length;
  return (
    <section className="card space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="head">
          <h2>挑内容</h2>
          <span>点一页，就加到图序最后</span>
        </div>
        <Link href="/materials" className="text-[13px] text-brand">
          去素材库导入
        </Link>
      </div>
      {err && <p className="text-sm text-brand">{err}</p>}
      {empty ? (
        <p className="text-sm text-muted">素材库还是空的。去素材库导入一份资料包 PDF，会自动拆成一页一页，回来就能挑。</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="从哪里挑">
            {d?.packs
              .filter((p) => p.match)
              .map((p) => (
                <Tab key={p.id} on={tab === p.id} onClick={() => setTab(p.id)}>
                  {p.name}
                </Tab>
              ))}
            {Object.keys(SHARED).map((s) => (
              <Tab key={s} on={tab === s} onClick={() => setTab(s)}>
                {s}
              </Tab>
            ))}
            {d?.packs.some((p) => !p.match) && (
              <select
                className={`input w-auto max-w-60 ${isPack && !d.packs.find((p) => p.id === tab)?.match ? "border-brand text-brand" : ""}`}
                aria-label="别的资料包"
                value={d.packs.some((p) => p.id === tab && !p.match) ? tab : ""}
                onChange={(e) => e.target.value && setTab(e.target.value)}
              >
                <option value="">别的资料包…</option>
                {d.packs
                  .filter((p) => !p.match)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            )}
          </div>
          <ul className="grid max-h-[560px] grid-cols-3 gap-3 overflow-y-auto sm:grid-cols-5 2xl:grid-cols-8">
            {pages?.map((p) => (
              <li key={p.id}>
                <button
                  className="block w-full rounded-lg border border-line p-2 text-left hover:border-brand disabled:opacity-60"
                  disabled={disabled}
                  onClick={() => picked(p.id)}
                  aria-label={`加上这页：${p.label ?? "没起名"}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={fileUrl(p.path)} alt="" loading="lazy" className="aspect-[3/4] w-full rounded bg-paper object-contain" />
                  <span className="mt-1.5 line-clamp-2 text-xs">{p.label ?? "没起名"}</span>
                  {p.stale && <span className="tag tag-warn mt-1">要更新了</span>}
                </button>
              </li>
            ))}
          </ul>
          {pages && !pages.length && tab && <p className="text-sm text-muted">「{tab in SHARED ? tab : "这份资料包"}」里还没有页。</p>}
        </>
      )}
    </section>
  );
}

function Tab({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button aria-pressed={on} className={`btn-ghost ${on ? "border-brand bg-brand-soft text-brand" : ""}`} onClick={onClick}>
      {children}
    </button>
  );
}
