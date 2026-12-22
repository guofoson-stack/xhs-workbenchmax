"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { MAX_TITLE, type Check } from "@/lib/ticketTypes";
import { Checks, type StepProps } from "./shared";

const QUICK = ["更口语", "更短", "多点干货", "开头更抓人", "去掉 AI 味"];
const splitTags = (s: string) => [...new Set(s.split(/[\s,，]+/).map((x) => x.replace(/^#+/, "")).filter(Boolean))].map((x) => "#" + x);

interface Draft {
  title: string;
  body: string;
  tags: string;
}

export default function CopyStep({ t, locked, busy, act, go }: StepProps) {
  const [d, setD] = useState<Draft>({ title: t.title ?? "", body: t.body ?? "", tags: t.tags.join(" ") });
  const [checks, setChecks] = useState<Check[]>(t.checks);
  const [saved, setSaved] = useState<"saved" | "saving" | "error">("saved");
  const [say, setSay] = useState("");
  const dirty = useRef<Draft | null>(null);
  const sending = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const url = `/api/tickets/${t.id}`;

  /** 把没存的改动存掉。返回是否存成功 */
  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const x = dirty.current;
    if (!x) return true;
    dirty.current = null;
    sending.current = true;
    setSaved("saving");
    try {
      const { item } = await api<{ item: { checks: Check[] } }>(url, { method: "PATCH", json: { title: x.title, body: x.body, tags: splitTags(x.tags) } });
      setChecks(item.checks);
      setSaved(dirty.current ? "saving" : "saved");
      return true;
    } catch {
      dirty.current ??= x; // 留着，下次改动或提交时再存
      setSaved("error");
      return false;
    } finally {
      sending.current = false;
    }
  }, [url]);

  // 切到别的步骤、离开页面时把最后一次改动存掉
  useEffect(
    () => () => {
      flush();
    },
    [flush]
  );

  // 页面重新拿到选题单时跟上服务器（比如管理员刚改过）；正在输入或正在保存的不覆盖
  useEffect(() => {
    if (dirty.current || sending.current) return;
    setD({ title: t.title ?? "", body: t.body ?? "", tags: t.tags.join(" ") });
    setChecks(t.checks);
  }, [t]);

  function edit(patch: Partial<Draft>) {
    const next = { ...d, ...patch };
    setD(next);
    dirty.current = next;
    setSaved("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 800);
  }

  async function write(scope: "all" | "titles" | "body", feedback = "") {
    if (!(await flush())) return;
    const r = await act("write", `${url}/copy`, { json: { scope, feedback, title: d.title, body: d.body } });
    if (r) setSay("");
  }

  async function submit() {
    if (!(await flush())) return;
    if (await act("submit", `${url}/flow`, { json: { action: "submit" } })) go("final");
  }

  const len = [...d.title].length;
  const writing = busy === "write";
  const off = locked || !!busy;
  const lack = [!t.note_id && "对标", !t.cover_path && "封面", !t.inner_done && "次图", !d.title && "标题", !d.body && "正文"].filter(Boolean);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(320px,28%)]">
      <section className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold">标题</h2>
          {d.body ? (
            <button className="btn-ghost" disabled={off} onClick={() => write("titles")}>
              {writing ? "正在写…" : "换 3 个标题"}
            </button>
          ) : (
            <button className="btn" disabled={off} onClick={() => write("all")}>
              {writing ? "正在写，约 30 秒…" : "根据封面、次图和考情写初稿"}
            </button>
          )}
        </div>
        {t.titles.length > 0 && (
          <div className="space-y-2">
            {t.titles.map((x, i) => (
              <button key={i} disabled={off} onClick={() => edit({ title: x.title })} className={`flex w-full flex-wrap items-baseline justify-between gap-x-3 rounded-lg border px-3 py-2 text-left text-sm ${d.title === x.title ? "border-brand bg-brand-soft" : "border-line hover:border-muted"}`}>
                <span className="font-medium">{x.title}</span>
                <span className="text-xs text-muted">
                  {[...x.title].length} 字{x.how ? `　${x.how}` : ""}
                </span>
              </button>
            ))}
          </div>
        )}
        <label className="block">
          <span className={`label ${len > MAX_TITLE ? "text-brand" : ""}`}>
            用这个标题（{len}/{MAX_TITLE} 字）
          </span>
          <input className="input font-medium" value={d.title} disabled={locked || writing} onChange={(e) => edit({ title: e.target.value })} placeholder="选上面的，或者自己写" />
        </label>

        <label className="block">
          <span className="label">正文</span>
          <textarea className="input min-h-80 leading-relaxed" value={d.body} disabled={locked || writing} onChange={(e) => edit({ body: e.target.value })} placeholder="提到某张图时写「图 3」，封面是图 1" />
        </label>
        {d.body && !locked && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              {QUICK.map((q) => (
                <button key={q} className="btn-ghost" disabled={off} onClick={() => write("body", q)}>
                  {q}
                </button>
              ))}
            </div>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (say.trim()) write("body", say.trim());
              }}
            >
              <input className="input" aria-label="修改意见" value={say} disabled={off} onChange={(e) => setSay(e.target.value)} placeholder="自己写意见，比如：第二段多写点报名系统怎么操作" />
              <button className="btn-ghost shrink-0" disabled={off || !say.trim()}>
                {writing ? "正在改…" : "按意见改"}
              </button>
            </form>
          </div>
        )}
        <label className="block">
          <span className="label">标签，用空格隔开</span>
          <input className="input" value={d.tags} disabled={locked || writing} onChange={(e) => edit({ tags: e.target.value })} placeholder="#四川事业单位 #事业编备考" />
        </label>
      </section>

      <aside className="card space-y-4 lg:sticky lg:top-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-bold">发布前检查</h2>
          {!locked && <span className={`text-xs ${saved === "error" ? "text-brand" : "text-muted"}`}>{{ saved: "已自动保存", saving: "保存中…", error: "没存上，再改一个字重试" }[saved]}</span>}
        </div>
        <Checks checks={checks} />
        {!locked && (
          <>
            <button className="btn w-full" disabled={!!busy || lack.length > 0 || len > MAX_TITLE} onClick={submit}>
              {busy === "submit" ? "提交中…" : t.back_step ? "改好了，重新提交审核" : "提交审核"}
            </button>
            <p className="text-xs text-muted">{lack.length ? `还差：${lack.join("、")}` : "标黄的不拦提交，但审核人也会看到。"}</p>
          </>
        )}
      </aside>
    </div>
  );
}
