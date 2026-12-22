"use client";
import Link from "next/link";
import { useState } from "react";
import { coverUrl } from "@/components/VersionCard";
import { fileUrl } from "@/lib/ticketTypes";
import type { CoverSpec } from "@/lib/types";
import { Thumb } from "./BenchmarkStep";
import { Drop, useCopied, type StepProps } from "./shared";

const EMPTY: CoverSpec = { layout: "bigword", main: "", sub: "", badge: "", lines: [] };
const same = (a: CoverSpec | null, b: CoverSpec) =>
  !!a && a.main === b.main && (a.sub ?? "") === (b.sub ?? "") && (a.badge ?? "") === (b.badge ?? "") && a.layout === b.layout && (a.lines ?? []).join() === (b.lines ?? []).join();
const LAYOUTS = { bigword: "大字报", list: "清单", note: "笔记纸" };

export default function CoverStep({ t, locked, busy, act, go }: StepProps) {
  const [spec, setSpec] = useState<CoverSpec>(t.cover_spec ?? EMPTY);
  const [warn, setWarn] = useState("");
  const { copied, copy } = useCopied();
  const el = t.bench?.elements.cover;
  const detail = el?.detail ?? {};
  const off = locked || !!busy;

  const save = (s = spec) => (same(t.cover_spec, s) || locked ? Promise.resolve(t) : act("spec", `/api/tickets/${t.id}`, { method: "PATCH", json: { cover_spec: s } }));
  const choose = (o: CoverSpec) => {
    setSpec(o);
    save(o);
  };

  async function upload(file: File) {
    const form = new FormData();
    form.append("kind", "cover");
    form.append("file", file);
    await act("upload", `/api/tickets/${t.id}/files`, { form });
  }

  async function applyTemplate() {
    if (!(await save())) return;
    const r = await fetch(coverUrl(spec));
    if (r.ok) await upload(new File([await r.blob()], "cover.png", { type: "image/png" }));
  }

  const lines = spec.main.split("\n");
  const long = lines.some((l) => [...l].length > 7);
  const copyText = [spec.badge, spec.main, spec.sub, ...(spec.layout === "list" ? (spec.lines ?? []) : [])].filter(Boolean).join("\n");

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,24%)]">
      <div className="space-y-4">
        <section className="card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="head">
              <h2>第一步：定封面文案</h2>
              <span>{t.cover_options.length ? "按对标写了 3 组，选一组再改也行" : "可以让工作台按对标写，也可以自己写"}</span>
            </div>
            <button className={t.cover_options.length ? "btn-ghost" : "btn"} disabled={off} onClick={() => act("copy", `/api/tickets/${t.id}/cover-copy`, { method: "POST" })}>
              {busy === "copy" ? "正在写，约 20 秒…" : t.cover_options.length ? "再写 3 组" : "按对标写 3 组"}
            </button>
          </div>
          {t.cover_options.length > 0 && (
            <div className="grid gap-2">
              {t.cover_options.map((o, i) => (
                <button key={i} disabled={off} onClick={() => choose(o)} className={`rounded-lg border px-3.5 py-2.5 text-left text-sm ${same(spec, o) ? "border-brand bg-brand-soft" : "border-line hover:border-muted"}`}>
                  <div className="font-bold">{o.main.split("\n").join(" / ")}</div>
                  <div className="mt-0.5 text-[13px] text-muted">{[o.sub && `副文案：${o.sub}`, o.badge && `角标：${o.badge}`].filter(Boolean).join("　")}</div>
                </button>
              ))}
            </div>
          )}
          <div>
            <fieldset disabled={locked} className="space-y-2">
              <label className="block">
                <span className="label">主文案（一行一句，2 到 3 行）</span>
                <textarea className="input h-24" value={spec.main} onChange={(e) => setSpec({ ...spec, main: e.target.value })} onBlur={() => save()} placeholder={"也可以自己写\n每行不超过 7 个字"} />
              </label>
              <div className="grid grid-cols-[1fr_110px_110px] gap-2">
                <label className="block">
                  <span className="label">副文案</span>
                  <input className="input" value={spec.sub ?? ""} onChange={(e) => setSpec({ ...spec, sub: e.target.value })} onBlur={() => save()} />
                </label>
                <label className="block">
                  <span className="label">角标</span>
                  <input className="input" value={spec.badge ?? ""} onChange={(e) => setSpec({ ...spec, badge: e.target.value })} onBlur={() => save()} />
                </label>
                <label className="block">
                  <span className="label">版式</span>
                  <select className="input" value={spec.layout} onChange={(e) => choose({ ...spec, layout: e.target.value as CoverSpec["layout"] })}>
                    {Object.entries(LAYOUTS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {spec.layout === "list" && (
                <label className="block">
                  <span className="label">清单，一行一条</span>
                  <textarea className="input h-20" value={(spec.lines ?? []).join("\n")} onChange={(e) => setSpec({ ...spec, lines: e.target.value.split("\n") })} onBlur={() => save()} />
                </label>
              )}
              <p className={`text-xs ${long ? "text-brand" : "text-muted"}`}>{long ? "有一行超过 7 个字，手机列表里会看不清" : "写标题和正文时会用到这里的字，成品改过字的话这里也改一下"}</p>
            </fieldset>
          </div>
        </section>

        <div className="grid items-start gap-4 md:grid-cols-2">
          <section className="card space-y-3">
            <h2 className="text-base font-bold">第二步：做图</h2>
            <div className="flex gap-3">
              {t.bench && (
                <div className="w-28 shrink-0 overflow-hidden rounded-lg border border-line">
                  <Thumb n={t.bench} />
                </div>
              )}
              <dl className="min-w-0 space-y-1 text-sm">
                {[
                  ["对标版式", el?.pattern],
                  ["配色", detail.colors],
                  ["画面", Array.isArray(detail.visual) ? detail.visual.join("、") : detail.visual],
                  ["尺寸", "1080 × 1440，3:4"],
                ]
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k as string}>
                      <dt className="inline text-muted">{k as string}：</dt>
                      <dd className="inline">{String(v)}</dd>
                    </div>
                  ))}
                <p className="text-xs text-muted">底纹、字体、配色至少换两样，不要和对标太像。</p>
              </dl>
            </div>
            <div className="flex flex-wrap gap-2">
              {!off && (
                <Link className="btn" href={`/yati?ticket=${t.id}&view=cover`}>
                  在工作台里做
                </Link>
              )}
              <button className="btn-ghost" disabled={!spec.main} onClick={() => copy(copyText, "ok")}>
                {copied ? "已复制" : "复制文案"}
              </button>
              <a className="btn-ghost" href={t.design_url} target="_blank" rel="noreferrer">
                打开稿定
              </a>
            </div>
          </section>

          <section className="card space-y-3">
            <h2 className="text-base font-bold">第三步：传回成品</h2>
            <div className="flex gap-3">
              {t.cover_path && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={fileUrl(t.cover_path)}
                  alt="封面成品"
                  className="w-28 shrink-0 self-start rounded-lg border border-line"
                  onLoad={(e) => {
                    const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
                    setWarn(Math.abs(w / h - 0.75) > 0.02 ? `这张是 ${w} × ${h}，不是 3:4，发出去会被裁掉一部分` : w < 1000 ? `这张只有 ${w} × ${h}，有点糊，导出时选大一点` : "");
                  }}
                />
              )}
              <div className="min-w-0 flex-1">
                <Drop disabled={off} onFiles={(f) => upload(f[0])}>
                  <b>{busy === "upload" ? "上传中…" : t.cover_path ? "换一张" : "拖进来，或点这里选图"}</b>
                  <span className="text-xs text-muted">也可以直接 Ctrl+V 粘贴</span>
                </Drop>
              </div>
            </div>
            {warn && t.cover_path && <p className="text-xs text-brand">{warn}</p>}
            <button className="text-xs text-muted underline disabled:opacity-50" disabled={off || !spec.main.trim()} onClick={applyTemplate}>
              赶时间：用工作台自带的模板出一张
            </button>
            <button className="btn w-full" disabled={!t.cover_path} onClick={() => go("inner")}>
              封面完成，去做次图
            </button>
          </section>
        </div>
      </div>

      <aside className="card space-y-3 lg:sticky lg:top-4">
        <div className="head">
          <h2>文案预览</h2>
          <span>只看字数和断行，不是成品</span>
        </div>
        <div className="flex aspect-[3/4] flex-col rounded-lg bg-[#ffe14a] p-[9%] text-[#1d1d1f] [container-type:inline-size]">
          {spec.badge && <div className="self-start rounded bg-[#1d1d1f] px-2 py-1 text-xs font-bold text-[#ffe14a]">{spec.badge}</div>}
          <div className="my-auto whitespace-pre-line text-[14cqw] font-black leading-[1.25]">{spec.main || "主文案"}</div>
          {spec.layout === "list" && <div className="mb-3 whitespace-pre-line text-sm">{(spec.lines ?? []).join("\n")}</div>}
          {spec.sub && <div className="text-sm">{spec.sub}</div>}
        </div>
        <p className={`text-[13px] ${long ? "text-brand" : "text-muted"}`}>主文案每行不超过 7 个字，手机列表里也看得清。</p>
      </aside>
    </div>
  );
}
