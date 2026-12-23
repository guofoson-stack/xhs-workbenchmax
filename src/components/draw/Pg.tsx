"use client";
import { useEffect, useRef } from "react";
import { IMG_H, IMG_W } from "@/lib/draw/meta";
import { sheet } from "@/lib/draw/stage";

/** 把排好的一张图缩小显示。图是真的网页，字可以直接点 */

const sizes = new WeakMap<Element, () => void>();
let ro: ResizeObserver | null = null;
const watch = (e: Element, f: () => void) => {
  ro ??= new ResizeObserver((l) => l.forEach((x) => sizes.get(x.target)?.()));
  sizes.set(e, f);
  ro.observe(e);
  return () => {
    sizes.delete(e);
    ro!.unobserve(e);
  };
};

export function Pg({ html, label, className = "", hot, onRoot, w = IMG_W, children }: { html: string | null; label: string; className?: string; hot?: boolean; onRoot?: (page: HTMLElement | null) => void; w?: number; children?: React.ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const cb = useRef(onRoot);
  useEffect(() => {
    cb.current = onRoot;
  });
  useEffect(() => {
    const e = ref.current!;
    const root = e.shadowRoot ?? e.attachShadow({ mode: "open" });
    let box = root.querySelector<HTMLDivElement>("div");
    if (!box) {
      box = document.createElement("div");
      box.style.cssText = `width:${w}px;height:${(w * IMG_H) / IMG_W}px;transform-origin:0 0;position:absolute;left:0;top:0`;
      root.append(box);
    }
    inner.current = box;
    const fit = () => (box.style.transform = `scale(${e.clientWidth / w})`);
    fit();
    sheet().then(
      (s) => (root.adoptedStyleSheets = [s]),
      () => {},
    );
    return watch(e, fit);
  }, [w]);
  useEffect(() => {
    const box = inner.current!;
    box.innerHTML = html ?? "";
    const pg = box.firstElementChild as HTMLElement | null;
    pg?.classList.toggle("hot", !!hot);
    cb.current?.(pg);
  }, [html, hot]);
  return (
    <span className={`pg sh ${html === null && !children ? "ld" : ""} ${className}`} role={hot ? "group" : "img"} aria-label={label} aria-busy={(html === null && !children) || undefined}>
      <span ref={ref} style={{ position: "absolute", inset: 0 }} />
      {children}
    </span>
  );
}
