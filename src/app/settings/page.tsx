"use client";
import Link from "next/link";
import { useState } from "react";
import { useMe } from "@/components/useMe";
import { RunCard } from "@/components/wb/Update";
import { Dlg, Err, Field, Wait, toast, useAct, useLoad } from "@/components/wb/ui";
import { api } from "@/lib/api";
import type { Settings } from "@/lib/config";

type S = Settings & { aiApiKeyMasked: string; aiTextApiKeyMasked: string; searchApiKeyMasked: string; kqTokenMasked: string; keyReady: boolean; searchReady: boolean };
const PRESETS = [
  { name: "DeepSeek", url: "https://api.deepseek.com", model: "deepseek-flash", site: "platform.deepseek.com" },
  { name: "通义千问", url: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-max", site: "阿里云百炼控制台" },
  { name: "豆包", url: "https://ark.cn-beijing.volces.com/api/v3", model: "", site: "火山方舟控制台，模型名填接入点 ID" },
];

/** 设置：改了马上存 */
export default function SettingsPage() {
  const me = useMe();
  if (!me) return <Wait />;
  if (me.user.role !== "admin") return <p className="card">设置只有管理员能改，有需要找管理员。</p>;
  return <Set />;
}
function Set() {
  const { d: s, err, load, put } = useLoad<S>("/api/settings");
  const [dlg, setDlg] = useState<"ai" | "words" | "kq" | null>(null);
  if (!s) return err ? <Err text={err} retry={load} /> : <Wait />;
  const save = async (p: Partial<Settings>) => {
    put({ ...s, ...p });
    try {
      await api("/api/settings", { json: p });
      toast("存好了");
    } catch (e) {
      toast((e as Error).message);
      load();
    }
  };
  const now = PRESETS.find((p) => p.url === (s.aiTextBaseUrl || s.aiBaseUrl))?.name ?? "自己填的地址";
  return (
    <>
      <div className="hd">
        <h1>设置</h1>
      </div>
      <div className="two">
        <div className="card st">
          <h2>出图</h2>
          <div className="fm">
            <Field label="图片尺寸">
              <input value="1242 × 1656（3:4）" disabled />
            </Field>
            <Field label="格式">
              <select value={s.imgType} onChange={(e) => save({ imgType: e.target.value as "PNG" })}>
                <option>PNG</option>
                <option>JPG</option>
              </select>
            </Field>
            <Field label="质量">
              <select value={s.imgQuality} onChange={(e) => save({ imgQuality: e.target.value as "高" })}>
                <option>高</option>
                <option>标准</option>
              </select>
            </Field>
          </div>
          <p className="mut">质量只对 JPG 有用，PNG 本来就不压缩。做每一篇的时候还能单独改。</p>
          <p>
            <Link className="lk" href="/check">
              次图体检和测速
            </Link>
            <span className="mut">：把资料在每种样式里排一遍，看哪些图有毛病；也能看这台电脑做图时慢在哪。</span>
          </p>
        </div>
        <div className="card st">
          <h2>每天做多少</h2>
          <div className="fm">
            <Num label="每人每天几篇" max={30} v={s.perDay} on={(perDay) => save({ perDay })} />
            <Num label="几天内不重复用同一段" max={60} v={s.gapDays} on={(gapDays) => save({ gapDays })} />
            <Num label="发布几天后提醒填数据" max={30} v={s.recapDays} on={(recapDays) => save({ recapDays })} />
          </div>
        </div>
        <div className="card st">
          <h2>AI</h2>
          <label className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}>
            <input type="checkbox" checked={s.aiMark} onChange={(e) => save({ aiMark: e.target.checked })} />
            <span>遇到代码读不懂的格式，允许用 AI 标行。每次用之前都会先问。</span>
          </label>
          <p>
            现在用的是 {now}，{s.keyReady ? "密钥填好了" : "还没填密钥"}。{!s.searchReady && "联网查考情还用不了，要填搜索密钥。"}
          </p>
          <p className="mut">做图、标题和正文的初稿都不用 AI。只有让 AI 写标题正文、拆爆款、联网查考情时才用。</p>
          <div>
            <button className="gh" onClick={() => setDlg("ai")}>
              换模型和密钥
            </button>
          </div>
        </div>
        <div className="card st">
          <h2>审核</h2>
          <label className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}>
            <input type="checkbox" checked={s.mustCheck} onChange={(e) => save({ mustCheck: e.target.checked })} />
            <span>新资料须经人工核对后才能用于出图。不勾选时，上传后即可使用，存疑内容在出图后提示。</span>
          </label>
          <p className="mut">每篇笔记发布前由管理员看一次整篇。</p>
          <div>
            <button className="gh" onClick={() => setDlg("words")}>
              改违禁词
            </button>
          </div>
        </div>
        <div className="card st">
          <h2>考情雷达</h2>
          <p>{s.kqTokenMasked ? "访问令牌已配置，考情数据自动同步。" : "尚未配置访问令牌，配置后考情数据将自动同步。"}</p>
          <div>
            <button className="gh" onClick={() => setDlg("kq")}>
              {s.kqTokenMasked ? "更换访问令牌" : "配置访问令牌"}
            </button>
          </div>
        </div>
        <RunCard />
      </div>
      {dlg === "kq" && <Kq s={s} onClose={() => (setDlg(null), load())} />}
      {dlg === "ai" && <Ai s={s} onClose={() => (setDlg(null), load())} />}
      {dlg === "words" && <Words onClose={() => setDlg(null)} />}
    </>
  );
}
function Num({ label, v, max, on }: { label: string; v: number; max: number; on: (n: number) => void }) {
  const [t, setT] = useState(String(v));
  const done = () => {
    const n = Math.min(max, Math.max(1, Math.round(Number(t)) || v));
    setT(String(n));
    if (n !== v) on(n);
  };
  return (
    <Field label={label}>
      <input type="number" min={1} max={max} value={t} onChange={(e) => setT(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === "Enter" && done()} />
    </Field>
  );
}

function Ai({ s, onClose }: { s: S; onClose: () => void }) {
  const [f, setF] = useState({ aiBaseUrl: s.aiBaseUrl, aiModel: s.aiModel, aiApiKey: "", aiTextBaseUrl: s.aiTextBaseUrl, aiTextModel: s.aiTextModel, aiTextApiKey: "", searchApiKey: "" });
  const [two, setTwo] = useState(!!(s.aiTextBaseUrl || s.aiTextModel));
  const [say, setSay] = useState<string[]>([]);
  const [act, busy, err] = useAct();
  const inp = (k: keyof typeof f, key = false, hint = "") => <input type={key ? "password" : "text"} autoComplete="off" value={f[k]} placeholder={hint} onChange={(e) => setF({ ...f, [k]: e.target.value })} />;
  const hint = (m: string) => (m ? `填好了（${m}），不改就空着` : "粘贴密钥");
  const save = () => api("/api/settings", { json: two ? f : { ...f, aiTextBaseUrl: "", aiTextModel: "" } });
  return (
    <Dlg title="模型和密钥" onClose={onClose}>
      <div className="st">
        <div className="row">
          {PRESETS.map((p) => (
            <button key={p.name} className="gh sm" aria-pressed={f.aiBaseUrl === p.url} title={`密钥在 ${p.site} 申请`} onClick={() => setF({ ...f, aiBaseUrl: p.url, aiModel: p.model || (f.aiBaseUrl === p.url ? f.aiModel : "") })}>
              {p.name}
            </button>
          ))}
        </div>
        <Field label="接口地址">{inp("aiBaseUrl")}</Field>
        <Field label="模型名，拆爆款时要能看图">{inp("aiModel")}</Field>
        <Field label="密钥">{inp("aiApiKey", true, hint(s.aiApiKeyMasked))}</Field>
        <label className="row">
          <input type="checkbox" checked={two} onChange={(e) => setTwo(e.target.checked)} />
          写标题正文用另一个模型
        </label>
        {two && (
          <>
            <Field label="接口地址，和上面同一家就空着">{inp("aiTextBaseUrl")}</Field>
            <Field label="模型名">{inp("aiTextModel")}</Field>
            {f.aiTextBaseUrl && f.aiTextBaseUrl !== f.aiBaseUrl && <Field label="这一家的密钥">{inp("aiTextApiKey", true, hint(s.aiTextApiKeyMasked))}</Field>}
          </>
        )}
        <Field label="联网查考情的 DeepSeek 密钥，上面用的就是 DeepSeek 时不用填">{inp("searchApiKey", true, hint(s.searchApiKeyMasked))}</Field>
        {err && <p className="bad">{err}</p>}
        <div className="row">
          <button className="btn" disabled={busy} onClick={() => act(async () => (await save(), toast("存好了"), onClose()))}>
            存好
          </button>
          <button
            className="gh"
            disabled={busy}
            onClick={() =>
              act(async () => {
                setSay([]);
                await save();
                type R = { ok: boolean; error?: string };
                const j = await api<{ model: string; text?: R; vision?: R; search?: R }>("/api/settings/test", { json: { vision: true } });
                setSay([
                  `${j.model} 能用`,
                  j.vision?.ok ? "能看图，拆爆款时会看首图" : "不能看图，拆爆款时只看文字",
                  ...(j.text ? [j.text.ok ? "写标题正文的模型能用" : `写标题正文的模型不通：${j.text.error}`] : []),
                  j.search?.ok ? "联网查考情能用" : `联网查考情还不能用：${j.search?.error ?? "没填密钥"}`,
                ]);
              })
            }
          >
            {busy ? "正在试…" : "存好并试一下"}
          </button>
        </div>
        {!!say.length && (
          <ul className="chk">
            {say.map((x) => (
              <li key={x} className={/不/.test(x) ? "w" : ""}>
                {x}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dlg>
  );
}

function Kq({ s, onClose }: { s: S; onClose: () => void }) {
  const [t, setT] = useState("");
  const [act, busy, err] = useAct();
  return (
    <Dlg title="配置访问令牌" onClose={onClose}>
      <div className="st">
        <p className="mut">考情数据存放于 GitHub 私有仓库 {s.kqRepo}，需凭访问令牌读取。令牌仅保存在本机。</p>
        <Field label="访问令牌（以 github_pat_ 开头）">
          <input id="kq-token" type="password" autoComplete="off" value={t} placeholder={s.kqTokenMasked ? `已配置（${s.kqTokenMasked}）` : "请粘贴访问令牌"} onChange={(e) => setT(e.target.value)} />
        </Field>
        {err && <p className="bad">{err}</p>}
        <button
          className="btn"
          disabled={busy || !t.trim()}
          onClick={() =>
            act(async () => {
              await api("/api/settings", { json: { kqToken: t } });
              await api("/api/kaoqing", { method: "POST" });
              toast("配置成功，考情数据已同步");
              onClose();
            })
          }
        >
          {busy ? "同步中…" : "保存并同步"}
        </button>
      </div>
    </Dlg>
  );
}

function Words({ onClose }: { onClose: () => void }) {
  const { d, err: bad, load } = useLoad<{ custom: string; rules: { label: string; category: string; tip: string }[] }>("/api/sensitive");
  const [t, setT] = useState<string | null>(null);
  const [act, busy, err] = useAct();
  return (
    <Dlg title="违禁词" onClose={onClose}>
      {!d ? (
        bad ? (
          <Err text={bad} retry={load} />
        ) : (
          <Wait />
        )
      ) : (
        <div className="st">
          <p className="mut">第 7 步“发之前查一遍”用的词。已经有一份常见的，发现新的限流词加在下面。</p>
          <Field label="自己加的，一行一个。要写替换成什么，就写成：词|类别|替换成">
            <textarea rows={7} value={t ?? d.custom ?? ""} onChange={(e) => setT(e.target.value)} placeholder="上岸率|承诺夸大" />
          </Field>
          <details>
            <summary className="mut">看已经有的 {d.rules.filter((r) => r.category !== "自定义").length} 组</summary>
            <ul className="chk">
              {d.rules
                .filter((r) => r.category !== "自定义")
                .map((r, i) => (
                  <li key={i}>
                    {r.category}：{r.label}
                    {r.tip && `，${r.tip}`}
                  </li>
                ))}
            </ul>
          </details>
          {err && <p className="bad">{err}</p>}
          <button className="btn" disabled={busy || t === null} onClick={() => act(async () => (await api("/api/sensitive", { json: { custom: t } }), toast("存好了"), onClose()))}>
            存好
          </button>
        </div>
      )}
    </Dlg>
  );
}
