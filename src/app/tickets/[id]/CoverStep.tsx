"use client";
import { useState } from "react";
import { coverUrl } from "@/components/VersionCard";
import { fileUrl } from "@/lib/ticketTypes";
import type { CoverSpec } from "@/lib/types";
import { Thumb } from "./BenchmarkStep";
import { Drop, useCopied, type StepProps } from "./shared";

const EMPTY: CoverSpec = { layout: "bigword", main: "", sub: "", badge: "", lines: [] };
const same = (a: CoverSpec | null, b: CoverSpec) => !!a && a.main === b.main && (a.sub ?? "") === (b.sub ?? "") && (a.badge ?? "") === (b.badge ?? "") && a.layout === b.layout && (a.lines ?? []).join() === (b.lines ?? []).join();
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
    <div className="space-y-5">
      <section className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">第一步：定封面文案</h2>
          <button className={t.cover_options.length ? "btn-ghost" : "btn"} disabled={off} onClick={() => act("copy", `/api/tickets/${t.id}/cover-copy`, { method: "POST" })}>
            {busy === "copy" ? "正在写，约 20 秒…" : t.cover_options.length ? "再写 3 组" : "按对标写 3 组"}
          </button>
        </div>
        {t.cover_options.length > 0 && (
          <div className="grid gap-3 md:grid-cols-3">
            {t.cover_options.map((o, i) => (
              <button key={i} disabled={off} onClick={() => choose(o)} className={`rounded-xl border p-3 text-left text-sm ${same(spec, o) ? "border-brand bg-brand-soft" : "border-line hover:border-muted"}`}>
                <div className="whitespace-pre-line text-base font-bold leading-snug">{o.main}</div>
                {o.sub && <div className="mt-1 text-muted">{o.sub}</div>}
                {o.badge && <div className="mt-1 text-xs text-muted">角标：{o.badge}</div>}
              </button>
            ))}
          </div>
        )}
        <div className="grid gap-4 md:grid-cols-[1fr_170px]">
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
          <div>
            <div className="label">文案预览，不是成品</div>
            <div className="flex aspect-[3/4] flex-col justify-center rounded-lg bg-[#ffe14a] p-3 text-[#1d1d1f]">
              {spec.badge && <div className="mb-2 self-start rounded bg-[#1d1d1f] px-1.5 text-[10px] text-white">{spec.badge}</div>}
              <div className="whitespace-pre-line text-xl font-black leading-tight">{spec.main || "主文案"}</div>
              {spec.sub && <div className="mt-2 text-xs">{spec.sub}</div>}
            </div>
          </div>
        </div>
      </section>

      <div className="grid items-start gap-5 md:grid-cols-2">
        <section className="card space-y-3">
          <h2 className="font-bold">第二步：去稿定做图</h2>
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
            <button className="btn" disabled={!spec.main} onClick={() => copy(copyText, "ok")}>
              {copied ? "已复制" : "复制文案"}
            </button>
            <a className="btn-ghost" href={t.design_url} target="_blank" rel="noreferrer">
              打开稿定
            </a>
          </div>
        </section>

        <section className="card space-y-3">
          <h2 className="font-bold">第三步：传回成品</h2>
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
  );
}
