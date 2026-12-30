import "server-only";
import fs from "node:fs";
import path from "node:path";
import { WORKBENCH_HOME } from "@/lib/config";

/**
 * 和启动程序（scripts/start.mjs）通气：它把在做什么写在「运行\状态.json」，网页要它做的事写进「运行\请求.json」。
 * 更新、重新启动都是它来做，工作台自己只管递话。
 */
const RUN = path.join(/*turbopackIgnore: true*/ WORKBENCH_HOME, "运行");
const file = (n: string) => path.join(/*turbopackIgnore: true*/ RUN, n);
const json = <T,>(n: string): T | null => {
  try {
    return JSON.parse(fs.readFileSync(file(n), "utf8")) as T;
  } catch {
    return null;
  }
};

export interface RunState {
  id: string;
  bg: boolean;
  state: "busy" | "run" | "err";
  text: string;
  version: string;
  last: { msg: string; at: number } | null;
  next: { sha: string; news: string[] } | null;
  checked: number;
  err: string;
  failed: { sha: string; why: string; at: number } | null;
  stops: { at: number; code: string }[];
}

/** 没有启动程序看着时（比如直接用 next start 跑的）是 null */
export function runState(): RunState | null {
  return json<{ pid: number }>("进程.json")?.pid === process.ppid ? json<RunState>("状态.json") : null;
}

export function askRunner(what: "update" | "restart" | "check") {
  fs.writeFileSync(file("请求.tmp"), JSON.stringify({ do: what }));
  fs.renameSync(file("请求.tmp"), file("请求.json"));
}

/* ---------- 谁正在用 ---------- */
declare global {
  var __workbenchSeen: Map<string, { name: string; at: number }> | undefined;
}
const seen = () => (globalThis.__workbenchSeen ??= new Map());
export const saw = (id: string, name: string) => void seen().set(id, { name, at: Date.now() });
/** 最近五分钟里还有谁在用，不算自己 */
export const others = (me: string) => [...seen()].filter(([id, x]) => id !== me && Date.now() - x.at < 5 * 60000).map(([, x]) => x.name);
