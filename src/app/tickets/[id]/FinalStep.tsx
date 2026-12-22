"use client";
import Link from "next/link";
import { useState } from "react";
import JSZip from "jszip";
import { MAKE_STEPS, STEP_LABELS, fileUrl, type MakeStep } from "@/lib/ticketTypes";
import { Checks, useCopied, type StepProps } from "./shared";

const safe = (s: string) => s.replace(/[\\/:*?"<>|\s]/g, "").slice(0, 20) || "笔记";

export default function FinalStep(p: StepProps) {
  const { t } = p;
  const images = [...(t.cover_path ? [{ path: t.cover_path, role: "封面" }] : []), ...t.images];
  const [at, setAt] = useState(0);
  const cur = images[Math.min(at, images.length - 1)];

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <section className="card space-y-4">
        <h2 className="text-base font-bold">整篇预览</h2>
        <div className="max-w-xl space-y-2">
          {cur ? (
            <a href={fileUrl(cur.path)} target="_blank" rel="noreferrer" className="block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={fileUrl(cur.path)} alt={cur.role ?? "次图"} className="aspect-[3/4] w-full rounded-lg border border-line bg-paper object-contain" />
            </a>
          ) : (
            <div className="flex aspect-[3/4] items-center justify-center rounded-lg bg-paper text-sm text-muted">还没有图</div>
          )}
          <div className="grid grid-cols-6 gap-2">
            {images.map((x, i) => (
              <button key={x.path} onClick={() => setAt(i)} aria-label={`看图 ${i + 1}`} className={`overflow-hidden rounded border ${cur === x ? "border-brand ring-1 ring-brand" : "border-line"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={fileUrl(x.path)} alt="" className="aspect-[3/4] w-full object-cover" />
              </button>
            ))}
          </div>
        </div>
        <div className="min-w-0 space-y-2">
          <h3 className="text-lg font-bold">{t.title || "还没写标题"}</h3>
          <div className="whitespace-pre-wrap break-words text-sm leading-relaxed">{t.body || "还没写正文"}</div>
          <div className="text-sm text-blue-700">{t.tags.join(" ")}</div>
        </div>
      </section>

      <div className="space-y-4">
        <section className="card space-y-3">
          <h2 className="text-base font-bold">发布前检查</h2>
          <Checks checks={t.checks} />
          {t.bench && (
            <p className="text-xs text-muted">
              对标：
              {t.bench.url ? (
                <a href={t.bench.url} target="_blank" rel="noreferrer" className="underline">
                  {t.bench.title}
                </a>
              ) : (
                t.bench.title
              )}
            </p>
          )}
        </section>
        <Review {...p} />
        <Publish {...p} />
      </div>
    </div>
  );
}

function Review({ t, busy, act }: StepProps) {
  const [back, setBack] = useState<MakeStep | "">("");
  const [note, setNote] = useState("");
  const flow = (json: Record<string, unknown>) => act("flow", `/api/tickets/${t.id}/flow`, { json });

  if (t.status === "making") {
    return <section className="card text-sm text-muted">做完封面、次图和文案，在「标题正文」提交审核后，管理员在这里看整篇。</section>;
  }
  if (t.status === "dropped") {
    return (
      <section className="card flex items-center justify-between text-sm">
        <span>这张单子已作废。</span>
        {t.can_edit && (
          <button className="btn-ghost" disabled={!!busy} onClick={() => flow({ action: "restore" })}>
            恢复
          </button>
        )}
      </section>
    );
  }
  return (
    <section className="card space-y-3">
      <h2 className="text-base font-bold">审核</h2>
      {t.status === "review" ? (
        <p className="text-sm text-muted">
          {t.owner} {t.submitted_at?.slice(5, 16)} 提交，{t.can_review ? "图和文一起看" : "等管理员审核"}
        </p>
      ) : (
        <p className="text-sm text-green-700">
          {t.reviewer} {t.reviewed_at?.slice(5, 16)} 审核通过
        </p>
      )}
      {t.can_review && t.status !== "published" && (
        <>
          {t.status === "review" && (
            <button className="btn w-full" disabled={!!busy} onClick={() => flow({ action: "approve" })}>
              通过，可以发布
            </button>
          )}
          <details className="text-sm" open={!!back}>
            <summary className="cursor-pointer text-muted">不通过，退回修改</summary>
            <div className="mt-2 space-y-2">
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="退回到哪一步">
                {MAKE_STEPS.map((s) => (
                  <button key={s} role="radio" aria-checked={back === s} className={`btn-ghost ${back === s ? "border-brand bg-brand-soft text-brand" : ""}`} onClick={() => setBack(s)}>
                    {s === "benchmark" ? "重新找对标" : STEP_LABELS[s]}
                  </button>
                ))}
              </div>
              <textarea className="input h-16" aria-label="要改什么" value={note} onChange={(e) => setNote(e.target.value)} placeholder="要改什么，比如：封面和上周那篇太像，换个底色" />
              <button className="btn-ghost" disabled={!!busy || !back || !note.trim()} onClick={() => flow({ action: "reject", step: back, note }).then((r) => r && (setBack(""), setNote("")))}>
                退回
              </button>
            </div>
          </details>
        </>
      )}
      {t.can_edit && (t.status === "review" || t.status === "approved") && (
        <button className="text-xs text-muted underline" disabled={!!busy} onClick={() => flow({ action: "withdraw" })}>
          撤回修改
        </button>
      )}
    </section>
  );
}

function Publish({ t, busy, act }: StepProps) {
  const { copied, copy } = useCopied();
  const [f, setF] = useState({ account: null as string | null, post_url: "", ai_labelled: false });
  const [zipping, setZipping] = useState("");
  if (t.status !== "approved" && t.status !== "published") return null;
  const account = f.account ?? t.account ?? "";
  const text = `${t.body}\n\n${t.tags.join(" ")}`;

  /** 发布包：按发布顺序编号的图片 + 标题正文 txt */
  async function download() {
    setZipping("打包中…");
    try {
      const zip = new JSZip();
      const list = [{ path: t.cover_path!, role: "封面" as string | null }, ...t.images];
      for (const [i, x] of list.entries()) {
        const r = await fetch(fileUrl(x.path));
        if (!r.ok) throw new Error(`图 ${i + 1} 读不出来`);
        zip.file(`${String(i + 1).padStart(2, "0")}-${safe(x.role ?? "次图")}.${x.path.split(".").pop()}`, await r.blob());
      }
      zip.file("标题正文.txt", "\ufeff" + `${t.title}\n\n${text}`.replace(/\r?\n/g, "\r\n"));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await zip.generateAsync({ type: "blob" }));
      a.download = `${safe(t.exam_name)}-${safe(t.title ?? "")}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      setZipping("");
    } catch (e) {
      setZipping("没打包成功：" + (e as Error).message);
    }
  }

  return (
    <section className="card space-y-3">
      <h2 className="text-base font-bold">发布</h2>
      <div className="flex flex-wrap gap-2">
        <button className="btn-ghost" onClick={download} disabled={zipping === "打包中…"}>
          下载发布包
        </button>
        <button className="btn-ghost" onClick={() => copy(t.title ?? "", "title")}>
          {copied === "title" ? "已复制" : "复制标题"}
        </button>
        <button className="btn-ghost" onClick={() => copy(text, "body")}>
          {copied === "body" ? "已复制" : "复制正文和标签"}
        </button>
      </div>
      {zipping && <p className="text-xs text-muted">{zipping}</p>}
      {t.status === "published" ? (
        <p className="text-sm">
          {t.published_at?.slice(5, 16)} 发布到「{t.account}」
          {t.post_url && (
            <a href={t.post_url} target="_blank" rel="noreferrer" className="ml-2 text-brand underline">
              打开笔记
            </a>
          )}
          <Link href="/recap" className="ml-2 text-brand underline">
            去复盘回填数据
          </Link>
        </p>
      ) : (
        t.can_edit && (
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              act("flow", `/api/tickets/${t.id}/flow`, { json: { action: "publish", ...f, account } });
            }}
          >
            <p className="text-sm text-muted">在小红书手动发布，发完在这里记一下。工作台不代发，代发有封号风险。</p>
            <label className="block">
              <span className="label">发到哪个账号</span>
              <input className="input" list="ticket-accounts" value={account} onChange={(e) => setF({ ...f, account: e.target.value })} />
            </label>
            <label className="block">
              <span className="label">笔记链接（可以整段粘贴分享口令，也可以复盘时再补）</span>
              <input className="input" value={f.post_url} onChange={(e) => setF({ ...f, post_url: e.target.value })} />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={f.ai_labelled} onChange={(e) => setF({ ...f, ai_labelled: e.target.checked })} />
              已如实标注 AI 辅助创作
            </label>
            <button className="btn w-full" disabled={!!busy || !account.trim()}>
              已经发布了
            </button>
          </form>
        )
      )}
    </section>
  );
}
