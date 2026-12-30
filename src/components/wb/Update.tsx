"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { RunState } from "@/lib/runner";
import { Dlg, toast, useAct } from "./ui";

export type Run = { on: false } | (RunState & { on: true; others?: string[] });
type Reply = { status: number; id?: string; state?: string; text?: string } & Partial<Run>;

const ask = async (): Promise<Reply | null> => {
  try {
    const r = await fetch("/api/update", { cache: "no-store" });
    return { ...(await r.json()), status: r.status };
  } catch {
    return null; // 正在换，连不上是正常的
  }
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 左下角：有新版本时提示管理员 */
export function UpdateTip() {
  const [run, setRun] = useState<Run | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const look = () => document.visibilityState === "visible" && ask().then((r) => r?.status === 200 && setRun(r as Run));
    look();
    const t = setInterval(look, 5 * 60000);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", look);
    };
  }, []);
  if (!run?.on || !run.next) return null;
  return (
    <>
      <button className="upd" onClick={() => ask().then((r) => (r?.status === 200 && setRun(r as Run), setOpen(true)))}>
        <b>有新版本</b>
        <span>点击查看并更新</span>
      </button>
      {open && <Go run={run} what="update" onClose={() => setOpen(false)} />}
    </>
  );
}

/** 更新或者重新启动：先说清楚会停一下、还有谁在用，点了以后等它回来再刷新网页 */
export function Go({ run, what, onClose }: { run: RunState & { others?: string[] }; what: "update" | "restart"; onClose: () => void }) {
  const [act, busy, err, setErr] = useAct();
  const [text, setText] = useState("");
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => void (live.current = false);
  }, []);
  const up = what === "update";
  const go = () =>
    act(async () => {
      setText(up ? "正在下载新版本" : "正在重新启动");
      try {
        await api("/api/update", { json: { do: what } });
        const from = Date.now();
        while (live.current) {
          await wait(1500);
          const r = await ask();
          if (r?.text) setText(r.text);
          // 登录过期、被停用：刷新后会去登录页
          if (r?.status === 401) return location.reload();
          if (r?.status === 200 && r.state === "run" && !r.text) {
            const f = (r as RunState).failed;
            if (up && f && f.at > (run.failed?.at ?? 0)) throw new Error(`更新未完成：${f.why}。当前仍为原来的版本，可以正常使用`);
            if (r.id !== run.id) return location.reload();
            if (Date.now() - from > 60000) throw new Error("主机没有响应，请稍后再试");
          }
          if (Date.now() - from > 20 * 60000) throw new Error("等待时间过长，请到主机上查看工作台是否正常运行");
        }
      } finally {
        setText("");
      }
    });
  return (
    <Dlg title={up ? "更新工作台" : "重新启动工作台"} lock={busy} onClose={() => !busy && onClose()}>
      {busy ? (
        <div className="st" role="status">
          <p>
            <b>{text}…</b>
          </p>
          <p className="mut">{up ? "一般需要一两分钟" : "一般需要十几秒"}，完成后本页会自动刷新，请不要关闭。</p>
        </div>
      ) : (
        <div className="st">
          {up && run.next && (
            <div>
              <p>本次更新内容：</p>
              <ul className="chk" style={{ maxHeight: 260, overflow: "auto" }}>
                {run.next.news.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          )}
          <p>{up ? "更新期间工作台无法使用，一般需要一两分钟。资料和笔记不受影响。" : "重新启动期间工作台无法使用，一般需要十几秒。资料和笔记不受影响。"}</p>
          {!!run.others?.length && <p className="bad">最近 5 分钟还有 {run.others.join("、")} 在使用，请先确认对方已保存。</p>}
          {up && run.failed && run.failed.sha === run.next?.sha && !err && <p className="bad">上次更新此版本未完成：{run.failed.why}</p>}
          {err && <p className="bad">{err}</p>}
          <div className="row">
            <button className="btn" onClick={() => (setErr(""), go())}>
              {up ? "立即更新" : "重新启动"}
            </button>
            <button className="gh" onClick={onClose}>
              取消
            </button>
          </div>
        </div>
      )}
    </Dlg>
  );
}

const day = (n: number) => new Date(n).toLocaleString("zh-CN", { month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** 设置页里的一块 */
export function RunCard() {
  const [run, setRun] = useState<Run | null>(null);
  const [dlg, setDlg] = useState<"update" | "restart" | null>(null);
  const [act, busy, err] = useAct();
  const look = useCallback(async () => {
    const r = await ask();
    if (r?.status === 200) setRun(r as Run);
    return r;
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 打开时读一次，读完才改状态
    look();
  }, [look]);
  if (!run) return null;
  if (!run.on)
    return (
      <div className="card st">
        <h2>运行与更新</h2>
        <p>当前运行方式不支持在网页上更新，请在主机上双击“启动工作台.bat”。</p>
      </div>
    );
  const stop = run.stops[0];
  return (
    <div className="card st">
      <h2>运行与更新</h2>
      <p>
        {run.next ? "有新版本可以更新。" : run.err ? `${run.err}，稍后会自动重试。` : run.checked ? "已是最新版本。" : "尚未检查更新。"}
        {run.last && <span className="mut"> 最近一次更新：{day(run.last.at)}</span>}
      </p>
      <p>{run.bg ? "开机后自动在后台运行，意外停止时自动重新启动。" : "由主机上的黑色窗口运行，意外停止时自动重新启动。如需开机自动运行，请在主机上双击“开机自动运行.bat”。"}</p>
      {stop && (
        <p className="mut">
          最近一次意外停止：{day(stop.at)}（代码 {stop.code}），已自动重新启动。
        </p>
      )}
      {err && <p className="bad">{err}</p>}
      <div className="row">
        {run.next ? (
          <button className="btn" onClick={() => look().then(() => setDlg("update"))}>
            查看并更新
          </button>
        ) : (
          <button
            className="gh"
            disabled={busy}
            onClick={() =>
              act(async () => {
                const was = run.checked;
                await api("/api/update", { json: { do: "check" } });
                for (let i = 0; i < 35; i++) {
                  await wait(1000);
                  const r = (await look()) as (RunState & { status: number }) | null;
                  if (r?.status === 200 && r.checked > was) return toast(r.err || (r.next ? "有新版本" : "已是最新版本"));
                }
                throw new Error("主机没有响应，请稍后再试");
              })
            }
          >
            {busy ? "正在检查…" : "检查更新"}
          </button>
        )}
        <button className="gh" onClick={() => look().then(() => setDlg("restart"))}>
          重新启动
        </button>
      </div>
      {dlg && <Go run={run} what={dlg} onClose={() => (setDlg(null), look())} />}
    </div>
  );
}
