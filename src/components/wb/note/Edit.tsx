"use client";
import { useEffect, useRef, useState } from "react";
import { Pg } from "@/components/draw/Pg";
import { toMarks } from "@/components/content/Rich";
import { Dlg } from "@/components/wb/ui";
import { useDrawn } from "@/lib/draw/cache";
import { askOf } from "./asks";
import type { StepProps } from "./Note";
import { nameOf } from "./Note";

const read = (e: Element) => toMarks(e).replace(/\u2009/g, "");
const PLAIN = /^[XT]$/;

/** 直接在图上改字：点哪段改哪段，点到别处就存好，后面的字自动重新排 */
export default function Edit({ api: n, note, kit, list, look, i, open }: StepProps & { i: number }) {
  const img = list[i];
  const a = askOf(kit, img, list, look(img));
  const { d, err } = useDrawn(a?.key ?? null, a?.ask ?? (() => Promise.reject(new Error(""))));
  // 重新排的时候先留着上一张，不闪
  const [shown, setShown] = useState(d);
  if (d && d !== shown) setShown(d);
  const [key, setKey] = useState("");
  const [msg, setMsg] = useState("");
  const page = useRef<HTMLElement | null>(null);
  const was = useRef("");
  const count = useRef<number | null>(null);
  const now = useRef<HTMLElement | null>(null);
  const ed = note.spec.ed[img.id] ?? {};

  const put = (k: string, v: string | null) => {
    count.current = d?.used.length ?? null;
    n.setSpec((s) => {
      const m = { ...s.ed[img.id] };
      if (v === null) delete m[k];
      else m[k] = v;
      const all = { ...s.ed, [img.id]: m };
      if (!Object.keys(m).length) delete all[img.id];
      return { ...s, ed: all };
    });
  };
  const done = () => {
    const e = now.current;
    if (!e) return;
    now.current = null;
    e.contentEditable = "false";
    const v = PLAIN.test(e.dataset.k!) ? (e.textContent ?? "").replace(/\s+/g, " ").trim() : read(e).trim();
    if (v === was.current) return;
    if (!v) {
      setMsg("这段不能空着。不想要这段，可以换内容，或者到资料里点“不用”。");
      e.innerHTML = e.dataset.was!;
      return;
    }
    put(e.dataset.k!, v);
  };
  const doneRef = useRef(done);
  useEffect(() => {
    doneRef.current = done;
  });
  // 关掉弹窗时，正在打的字也要存
  useEffect(() => () => doneRef.current(), []);

  // 改完重新排：说一声最后有没有字被挤出去
  useEffect(() => {
    if (!d || count.current === null) return;
    const m = d.used.length - count.current;
    count.current = null;
    setMsg(m < 0 ? `这段变长了，最后 ${-m} 段放不下，没有印在这张图上。删几个字，或者换一段内容。` : "");
  }, [d]);

  const onRoot = (p: HTMLElement | null) => {
    page.current = p;
    if (!p) return;
    p.querySelectorAll<HTMLElement>("[data-k]").forEach((e) => e.toggleAttribute("data-on", e.dataset.k === key));
    p.onpointerdown = (ev) => {
      const e = (ev.target as HTMLElement).closest<HTMLElement>("[data-k]");
      if (e === now.current) return;
      doneRef.current();
      if (!e) return;
      p.querySelectorAll("[data-on]").forEach((x) => x.removeAttribute("data-on"));
      e.setAttribute("data-on", "");
      e.dataset.was = e.innerHTML;
      was.current = PLAIN.test(e.dataset.k!) ? (e.textContent ?? "").replace(/\s+/g, " ").trim() : read(e).trim();
      now.current = e;
      e.contentEditable = "true";
      e.spellcheck = false;
      e.focus();
      setKey(e.dataset.k!);
      setMsg("");
    };
    p.onfocus = null;
    p.addEventListener("focusout", (ev) => ev.target === now.current && doneRef.current());
    p.onkeydown = (ev) => {
      if (ev.isComposing || !now.current) return;
      if ((ev.ctrlKey || ev.metaKey) && /^[biu]$/i.test(ev.key)) ev.preventDefault();
      if (ev.key === "Enter") {
        ev.preventDefault();
        doneRef.current();
      }
      if (ev.key === "Escape") {
        // 只取消这一段，不关弹窗
        ev.preventDefault();
        ev.stopPropagation();
        const e = now.current;
        now.current = null;
        e.contentEditable = "false";
        e.innerHTML = e.dataset.was!;
      }
    };
    p.onpaste = (ev) => {
      ev.preventDefault();
      document.execCommand("insertText", false, (ev.clipboardData?.getData("text/plain") ?? "").replace(/\s*\r?\n\s*/g, ""));
    };
    p.ondrop = (ev) => ev.preventDefault();
  };

  /** 选中几个字就标这几个，没选就标整段。已经是红的就取消 */
  const red = () => {
    const e = page.current?.querySelector<HTMLElement>(`[data-k="${CSS.escape(key)}"]`);
    if (!e) return;
    const root = e.getRootNode() as ShadowRoot & { getSelection?: () => Selection | null };
    const sel = root.getSelection?.() ?? getSelection();
    const r = sel?.rangeCount ? sel.getRangeAt(0) : null;
    if (r && !r.collapsed && e.contains(r.commonAncestorContainer)) {
      const b = document.createElement("b");
      b.className = "k";
      b.dataset.m = "k";
      b.append(r.extractContents());
      // 里面原来的记号去掉，只留红
      b.querySelectorAll("b[data-m]").forEach((x) => !/[du]$/.test((x as HTMLElement).dataset.m!) && x.replaceWith(...x.childNodes));
      r.insertNode(b);
      const v = read(e).trim();
      now.current = null;
      e.contentEditable = "false";
      put(key, v);
      return;
    }
    const v = read(e).trim();
    const bare = v.replace(/\[(?:\/|[kgaw])\]/g, "");
    now.current = null;
    put(key, v === `[k]${bare}[/]` ? bare : bare.replace(/(\[[kgaw]?[du]\][^[]*\[\/\]|\[i\d+\])|([^[]+)/g, (_, keep, t) => keep ?? `[k]${t}[/]`));
  };
  const can = !!key && !PLAIN.test(key);

  return (
    <Dlg
      big
      title={`改第 ${i + 1} 张：${nameOf(kit, img)}`}
      onClose={() => {
        done();
        open(null);
      }}
    >
      <div className="ed">
        <Pg html={shown?.html ?? null} label={`第 ${i + 1} 张，点字可以改`} hot onRoot={onRoot}>
          {err ? <span className="no">{err}</span> : null}
        </Pg>
        <div className="side st">
          <p>点图上任何一段字，直接改。改完点别处，后面的字会自动重新排。</p>
          <div className="row">
            <button className="gh" disabled={!can} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={red}>
              标红
            </button>
            <button
              className="gh"
              disabled={!key || ed[key] === undefined}
              onPointerDown={(e) => e.preventDefault()}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                now.current = null;
                put(key, null);
              }}
            >
              恢复这段原文
            </button>
          </div>
          <p className="mut">先选中几个字再点标红，就只标这几个字。</p>
          {msg && (
            <p className="bad" role="status">
              {msg}
            </p>
          )}
          <div className="row">
            <button className="gh sm" disabled={!i} onClick={() => (done(), open({ t: "edit", i: i - 1 }))}>
              上一张
            </button>
            <button className="gh sm" disabled={i >= list.length - 1} onClick={() => (done(), open({ t: "edit", i: i + 1 }))}>
              下一张
            </button>
          </div>
          <button className="btn" onClick={() => (done(), open(null))}>
            改好了
          </button>
          <p className="mut">改的只是这一篇，内容库里的原文不动。</p>
        </div>
      </div>
    </Dlg>
  );
}
