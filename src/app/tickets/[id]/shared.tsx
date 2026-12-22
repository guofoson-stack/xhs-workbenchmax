"use client";
import { useEffect, useRef, useState } from "react";
import type { Check, TicketDetail } from "@/lib/ticketTypes";

export type View = "benchmark" | "cover" | "inner" | "copy" | "final";

export interface StepProps {
  t: TicketDetail;
  /** 已提交、已作废，或者不是自己的单子：只能看 */
  locked: boolean;
  busy: string;
  /** 调接口并用返回的最新选题单刷新页面；失败返回 null，错误显示在页面顶部 */
  act: (label: string, url: string, opts?: { method?: string; json?: unknown; form?: FormData }) => Promise<TicketDetail | null>;
  go: (v: View) => void;
}

/** 选文件、拖进来、Ctrl+V 粘贴都行 */
export function Drop({ onFiles, multiple, disabled, children }: { onFiles: (f: File[]) => void; multiple?: boolean; disabled?: boolean; children: React.ReactNode }) {
  const [over, setOver] = useState(false);
  const cb = useRef(onFiles);
  useEffect(() => {
    cb.current = onFiles;
  });
  useEffect(() => {
    if (disabled) return;
    const paste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
      if (files.length) {
        e.preventDefault();
        cb.current(multiple ? files : files.slice(0, 1));
      }
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [disabled, multiple]);
  const take = (list: FileList | null) => {
    const files = [...(list ?? [])].filter((f) => f.type.startsWith("image/"));
    if (files.length) onFiles(multiple ? files : files.slice(0, 1));
  };
  return (
    <label
      className={`flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed p-4 text-center text-sm focus-within:border-brand ${over ? "border-brand bg-brand-soft" : "border-line bg-paper"} ${disabled ? "pointer-events-none opacity-50" : ""}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files);
      }}
    >
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        multiple={multiple}
        disabled={disabled}
        className="sr-only"
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />
      {children}
    </label>
  );
}

export function Checks({ checks }: { checks: Check[] }) {
  return (
    <ul className="text-sm">
      {checks.map((c) => (
        <li key={c.key} className="border-t border-line py-2.5">
          <div className="flex items-center justify-between gap-3">
            <span>{c.label}</span>
            <span className={`tag !whitespace-normal ${c.level === "ok" ? "tag-ok" : "tag-warn"}`}>{c.text}</span>
          </div>
          {c.items && (
            <details className="text-xs text-muted" open={c.level === "warn"}>
              <summary className="cursor-pointer">看明细</summary>
              <ul className="mt-1 space-y-0.5 pl-3">
                {c.items.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}

export function useCopied() {
  const [copied, setCopied] = useState("");
  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // 同事用 http://192.168… 打开时浏览器不给剪贴板权限，退回老办法
      const el = document.createElement("textarea");
      el.value = text;
      el.style.position = "fixed";
      el.style.opacity = "0";
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      el.remove();
    }
    setCopied(what);
    setTimeout(() => setCopied(""), 1500);
  }
  return { copied, copy };
}
