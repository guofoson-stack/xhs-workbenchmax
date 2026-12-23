"use client";
import { useEffect, useRef } from "react";
import { fileUrl } from "@/lib/ticketTypes";
import type { PieceImage } from "@/lib/sourceTypes";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** 带记号的文字变成网页：[k]红[/] [g]蓝[/] [a][w]底色[/] d 下标 u 上标 [i0] 小图 */
export function toHtml(s: string, im: PieceImage[] = [], scale = 1.45) {
  return s
    .split(/(\[\/\]|\[(?:[kgaw][du]?|[du])\]|\[i\d+\]|\n)/)
    .map((t) => {
      if (t === "\n") return "<br>";
      if (t === "[/]") return "</span>";
      const m = /^\[([kgaw]?)([du]?)\]$/.exec(t);
      if (m && (m[1] || m[2])) return `<span data-m="${m[1]}${m[2]}">`;
      const i = /^\[i(\d+)\]$/.exec(t);
      if (i) {
        const p = im[+i[1]];
        if (!p?.path) return `<img data-i="${i[1]}" alt="图" contenteditable="false">`;
        return `<img data-i="${i[1]}" alt="照原文截的图" contenteditable="false" draggable="false" src="${fileUrl(p.path)}" style="width:${((p.x1 - p.x0) * scale).toFixed(1)}px">`;
      }
      return esc(t);
    })
    .join("");
}

/** 网页变回带记号的文字。只认自己放进去的那几种，其他一律当普通字 */
export function toMarks(root: Node): string {
  let out = "";
  const walk = (n: Node, mark: string) => {
    if (n.nodeType === Node.TEXT_NODE) {
      const t = (n.textContent ?? "").replace(/[\u200B\u00A0]/g, (c) => (c === "\u00A0" ? " " : "")).replace(/\[(?=\/\]|[kgaw]?[du]?\]|i\d+\])/g, "［");
      if (t) out += mark ? `[${mark}]${t}[/]` : t;
      return;
    }
    if (!(n instanceof HTMLElement)) return;
    if (n.dataset.i !== undefined) out += `[i${n.dataset.i}]`;
    else if (n.tagName === "BR") out += "\n";
    else {
      if (/^(DIV|P)$/.test(n.tagName) && out && !out.endsWith("\n")) out += "\n";
      n.childNodes.forEach((c) => walk(c, n.dataset.m ?? mark));
    }
  };
  root.childNodes.forEach((c) => walk(c, ""));
  // 挨着的同一种记号并起来
  return out.replace(/\[([kgaw]?[du]?)\]([^[]*)\[\/\]\[\1\]/g, "[$1]$2").replace(/\n+$/, "");
}

/** 点一下就能改的一段字。离开时保存，按 Esc 不要这次的改动 */
export default function Rich({ s, im, label, onSave, onFocus, className = "", multi = false }: { s: string; im?: PieceImage[]; label: string; onSave: (s: string) => void; onFocus?: () => void; className?: string; multi?: boolean }) {
  const el = useRef<HTMLDivElement>(null);
  const was = useRef("");
  const put = useRef(onSave);
  useEffect(() => {
    put.current = onSave;
  });
  // 图没变就不重画，免得别处存好了，把这里正在打的字冲掉
  const pics = JSON.stringify(im ?? []);
  useEffect(() => {
    if (!el.current) return;
    el.current.innerHTML = toHtml(s, JSON.parse(pics));
    was.current = toMarks(el.current);
  }, [s, pics]);
  useEffect(() => {
    const e = el.current;
    return () => {
      // 正改着就按了返回，也要存
      const now = e ? toMarks(e) : was.current;
      if (now !== was.current) put.current(now);
    };
  }, []);
  return (
    <div
      ref={el}
      role="textbox"
      aria-label={label}
      tabIndex={0}
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      className={`rich outline-none focus:bg-[#e7f0fa] ${className}`}
      onFocus={onFocus}
      onPaste={(e) => {
        e.preventDefault();
        const t = e.clipboardData.getData("text/plain").replace(/\s*\r?\n\s*/g, multi ? "\n" : "");
        document.execCommand("insertText", false, t);
      }}
      onDrop={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if ((e.ctrlKey || e.metaKey) && /^[biu]$/i.test(e.key)) e.preventDefault();
        if (e.key === "Enter") {
          e.preventDefault();
          if (multi && e.shiftKey) document.execCommand("insertLineBreak");
          else e.currentTarget.blur();
        }
        if (e.key === "Escape") {
          e.currentTarget.innerHTML = toHtml(s, im);
          e.currentTarget.blur();
        }
      }}
      onBlur={(e) => {
        const now = toMarks(e.currentTarget);
        if (now === was.current) return;
        was.current = now;
        onSave(now);
      }}
    />
  );
}
