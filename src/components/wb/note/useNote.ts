"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { Kit, NoteFull, UseSet } from "@/lib/factoryTypes";

/** 一篇笔记的数据：改了马上显示，停下来半秒存一次；存不上会一直提醒，直到存好 */

type Patch = Partial<Pick<NoteFull, "account" | "due" | "title" | "body" | "tags" | "titles" | "link" | "spec">> & { uses?: UseSet };
export type Both = { note: NoteFull | null; kit: Kit };
/** 关网页时来不及存的，先放在浏览器里，下次打开这篇再补上 */
const LEFT = "wb-left:";
const DAY = 86400000;

/** id 为空就是还没选考试的新笔记，只拿零件 */
export function useNote(id: string | null) {
  const [s, set] = useState<Both | null>(null);
  const [err, setErr] = useState("");
  const [lost, setLost] = useState("");
  // 框里的页面随时会来问现在的数据，不能等页面重画
  const cur = useRef<Both | null>(null);
  const want = useRef<Patch>({});
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const busy = useRef<Promise<void> | null>(null);
  /** 关网页或切走之前先做的事：把框里还没交出来的改动拿过来 */
  const before = useRef<() => void>(() => {});
  const put = useCallback((b: Both) => {
    const old = cur.current;
    // 零件没变就用原来那份，免得整页跟着重排
    cur.current = { note: b.note, kit: old && JSON.stringify(old.kit) === JSON.stringify(b.kit) ? old.kit : b.kit };
    set(cur.current);
  }, []);
  const edit = useCallback((p: Partial<NoteFull>) => {
    const o = cur.current;
    if (!o?.note) return;
    cur.current = { ...o, note: { ...o.note, ...p } };
    set(cur.current);
  }, []);

  const send = useCallback(async (): Promise<void> => {
    clearTimeout(timer.current);
    if (busy.current) await busy.current.catch(() => {});
    const p = want.current;
    if (!id || !Object.keys(p).length) return;
    want.current = {};
    const job = api<{ checks?: NoteFull["checks"] }>(`/api/wb/notes/${id}`, { method: "PATCH", json: p }).then(
      (j) => {
        setLost("");
        if (j.checks) edit({ checks: j.checks });
      },
      (e: Error) => {
        // 没存上的留着，后来又改过的以后来的为准
        want.current = { ...p, ...want.current };
        setLost(e.message);
        throw e;
      },
    );
    busy.current = job;
    try {
      await job;
    } finally {
      if (busy.current === job) busy.current = null;
    }
  }, [id, edit]);
  /** 把还没存的都存掉，存不上会报错 */
  const flush = useCallback(async () => {
    while (Object.keys(want.current).length || busy.current) await send();
  }, [send]);

  const save = useCallback(
    (p: Patch) => {
      want.current = { ...want.current, ...p };
      const { uses, ...note } = p;
      void uses;
      edit(note);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => send().catch(() => {}), 500);
    },
    [send, edit],
  );

  const load = useCallback(async () => {
    try {
      await flush();
    } catch {
      return; // 还有没存上的，先不拿新的，免得把改动冲掉
    }
    try {
      if (id && !cur.current) await again(id);
      const j = id ? await api<Both>(`/api/wb/notes/${id}`) : { note: null, kit: (await api<{ kit: Kit }>("/api/wb/kit")).kit };
      if (Object.keys(want.current).length) return;
      put(j);
      setErr("");
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [id, flush, put]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 打开时读一次，读完才改状态
    load();
    const back = () => {
      if (document.visibilityState === "visible") load();
      else {
        before.current();
        send().catch(() => {});
      }
    };
    // 关网页时还没存的：小的用浏览器能保证送到的方式存，大的先放在浏览器里
    const bye = () => {
      before.current();
      const p = want.current;
      if (!id || !Object.keys(p).length) return;
      const body = JSON.stringify(p);
      try {
        localStorage.setItem(LEFT + id, JSON.stringify({ at: Date.now(), p }));
      } catch {}
      if (new Blob([body]).size < 60000) fetch(`/api/wb/notes/${id}`, { method: "PATCH", keepalive: true, headers: { "Content-Type": "application/json" }, body }).catch(() => {});
    };
    document.addEventListener("visibilitychange", back);
    addEventListener("pagehide", bye);
    return () => {
      document.removeEventListener("visibilitychange", back);
      removeEventListener("pagehide", bye);
      send().catch(() => {});
    };
  }, [load, send, id]);
  useEffect(() => {
    if (!lost) return;
    const t = setInterval(() => send().catch(() => {}), 5000);
    return () => clearInterval(t);
  }, [lost, send]);

  const asking = useCallback((f: () => void) => {
    before.current = f;
  }, []);
  return useMemo(() => ({ s, cur, asking, err, lost, load, save, flush, put }), [s, asking, err, lost, load, save, flush, put]);
}
export type NoteApi = ReturnType<typeof useNote>;

/** 上次关网页时没来得及存的，补存一次 */
async function again(id: string) {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(LEFT + id);
    if (raw) localStorage.removeItem(LEFT + id);
  } catch {}
  if (!raw) return;
  const { at, p } = JSON.parse(raw) as { at: number; p: Patch };
  if (Date.now() - at < DAY) await api(`/api/wb/notes/${id}`, { method: "PATCH", json: p }).catch(() => {});
}
