"use client";
import { useEffect, useState } from "react";
import { draw, type Ask, type Drawn } from "./page";

/** 排好的图记在内存里，来回切换不用重排。排队一张一张来，页面不会卡住 */

const done = new Map<string, Drawn>();
const doing = new Map<string, Promise<Drawn>>();
const MAX = 400;
let line: Promise<unknown> = Promise.resolve();

export function drawn(key: string, ask: () => Ask | Promise<Ask>): Promise<Drawn> {
  const old = done.get(key);
  if (old) return Promise.resolve(old);
  const now = doing.get(key);
  if (now) return now;
  const p = line.then(() => new Promise((r) => setTimeout(r))).then(ask).then(draw);
  line = p.catch(() => {});
  doing.set(key, p);
  p.then(
    (d) => {
      if (done.size >= MAX) done.delete(done.keys().next().value!);
      done.set(key, d);
      doing.delete(key);
    },
    () => doing.delete(key),
  );
  return p;
}
export const peek = (key: string) => done.get(key) ?? null;

/** key 变了就重排；没排好之前返回空。key 为空表示先不排 */
export function useDrawn(key: string | null, ask: () => Ask | Promise<Ask>) {
  const [got, setGot] = useState<{ key: string; d: Drawn | null; err?: string }>({ key: "", d: null });
  useEffect(() => {
    if (!key || peek(key)) return;
    let on = true;
    drawn(key, ask).then(
      (d) => on && setGot({ key, d }),
      (e: Error) => on && setGot({ key, d: null, err: e.message }),
    );
    return () => {
      on = false;
    };
    // ask 的内容都写在 key 里了
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!key) return { d: null, err: "" };
  const now = peek(key);
  return now ? { d: now, err: "" } : got.key === key ? { d: got.d, err: got.err ?? "" } : { d: null, err: "" };
}
