"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { Kit, NoteFull, Spec } from "@/lib/factoryTypes";

/** 一篇笔记的数据：改了马上显示，停下来半秒存一次；存不上会一直提醒，直到存好 */

type Patch = Partial<Pick<NoteFull, "account" | "due" | "kind" | "title" | "body" | "tags" | "titles" | "link" | "spec">>;
type Both = { note: NoteFull; kit: Kit };

export function useNote(id: string) {
  const [s, set] = useState<Both | null>(null);
  const [err, setErr] = useState("");
  const [lost, setLost] = useState("");
  const want = useRef<Patch>({});
  const ends = useRef<Record<string, number>>({});
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const busy = useRef<Promise<void> | null>(null);

  const send = useCallback(async (): Promise<void> => {
    clearTimeout(timer.current);
    if (busy.current) await busy.current.catch(() => {});
    const p = want.current;
    if (!Object.keys(p).length) return;
    want.current = {};
    const job = api<{ checks?: NoteFull["checks"] }>(`/api/wb/notes/${id}`, { method: "PATCH", json: { ...p, ...(p.spec && { ends: ends.current }) } }).then(
      (j) => {
        setLost("");
        if (j.checks) set((o) => o && { ...o, note: { ...o.note, checks: j.checks! } });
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
  }, [id]);
  /** 把还没存的都存掉，存不上会报错 */
  const flush = useCallback(async () => {
    while (Object.keys(want.current).length || busy.current) await send();
  }, [send]);

  const save = useCallback(
    (p: Patch) => {
      want.current = { ...want.current, ...p };
      set((o) => o && { ...o, note: { ...o.note, ...p } });
      clearTimeout(timer.current);
      timer.current = setTimeout(() => send().catch(() => {}), 500);
    },
    [send],
  );
  const spec = useRef<Spec | null>(null);
  useEffect(() => {
    spec.current = s?.note.spec ?? null;
  }, [s]);
  const setSpec = useCallback(
    (f: (s: Spec) => Spec) => {
      const now = want.current.spec ?? spec.current;
      if (now) save({ spec: f(now) });
    },
    [save],
  );

  const load = useCallback(async () => {
    try {
      await flush();
    } catch {
      return; // 还有没存上的，先不拿新的，免得把改动冲掉
    }
    try {
      const j = await api<Both>(`/api/wb/notes/${id}`);
      if (Object.keys(want.current).length) return;
      set(j);
      setErr("");
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [id, flush]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 打开时读一次，读完才改状态
    load();
    const back = () => {
      if (document.visibilityState === "visible") load();
      else send().catch(() => {});
    };
    // 关网页时还没存的，用浏览器能保证送到的方式存
    const bye = () => {
      const p = want.current;
      if (Object.keys(p).length) fetch(`/api/wb/notes/${id}`, { method: "PATCH", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...p, ...(p.spec && { ends: ends.current }) }) });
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

  return useMemo(() => ({ s, err, lost, load, save, setSpec, flush, ends, put: (b: Both) => set(b) }), [s, err, lost, load, save, setSpec, flush]);
}
export type NoteApi = ReturnType<typeof useNote>;
