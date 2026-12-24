"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { refreshMe } from "@/components/useMe";
import { Del } from "@/components/wb/del";
import { Field, Tag, toast, useAct } from "@/components/wb/ui";
import { api } from "@/lib/api";
import { layName, styName } from "@/lib/draw/meta";
import type { NoteFull } from "@/lib/factoryTypes";
import { MAX_TITLE } from "@/lib/ticketTypes";
import type { StepProps } from "./Note";
import { copyBody, copyText, outOf, pack, saveFinal, setOut } from "./out";
import { Reject } from "./Reject";
import type { NoteApi } from "./useNote";

/* ---------- 9 审核发布 ---------- */
export default function Publish({ api: n, note, flow, count, again, go }: StepProps) {
  const kit = n.s!.kit;
  const [act, busy, err] = useAct();
  const [say, setSay] = useState("");
  const [back, setBack] = useState(false);
  const len = [...(note.title ?? "")].length;
  const mine = note.mine || kit.me.admin;
  const move = (json: Record<string, unknown>, t: string) =>
    act(async () => {
      n.put(await api(`/api/wb/notes/${note.id}/flow`, { json }));
      toast(t);
      refreshMe();
    });
  // 自己查出来的毛病（叠字、出界、漏字）：只提醒，不拦着提交
  const making = note.status === "making";
  const [warns, setWarns] = useState<string[]>([]);
  useEffect(() => {
    if (!flow || !making) return;
    let on = true;
    flow.warns().then(
      (l) => on && setWarns(l.map((w) => w[0])),
      () => {},
    );
    return () => {
      on = false;
    };
  }, [flow, making]);
  const lack: [string, number][] = (flow?.problems() ?? []).map(([t, s]) => [t, s]);
  if (!len) lack.push(["标题还没写", 8]);
  if (len > MAX_TITLE) lack.push([`标题 ${len} 个字，超过 ${MAX_TITLE} 个要改短`, 8]);
  if (!note.body.trim()) lack.push(["正文还没写", 8]);
  const [o, setO] = useState(() => outOf(kit));
  const pick = (x: Partial<typeof o>) => {
    const y = { ...o, ...x };
    setO(y);
    setOut(y);
  };
  const box = (x: ReactNode) => (
    <div className="card st">
      {x}
      {err && <p className="bad">{err}</p>}
    </div>
  );
  if (note.status === "making")
    return box(
      <>
        <h2>做完了就提交</h2>
        <p>管理员会看到首图、{count} 张次图、标题和正文。</p>
        {note.back && (
          <p>
            <Tag t="t1">上次被退回</Tag> {note.back}
          </p>
        )}
        <ul className="chk">
          <li className={count ? "" : "w"}>{count ? `首图和次图齐了，共 ${count + 1} 张 ${o.type}` : "还没有次图"}</li>
          <li>
            次图样式统一：
            {[note.sty && styName(note.sty), note.lay && layName(note.lay)].filter(Boolean).join("，")}
          </li>
          <li className={!len || len > MAX_TITLE ? "w" : ""}>{!len ? "标题还没写" : `标题 ${len} 个字${len > MAX_TITLE ? "，超过 20 个要改短" : ""}`}</li>
        </ul>
        {lack.map(([t, s]) => (
          <p key={t}>
            {t}。
            <button className="lk" onClick={() => go(s)}>
              去第 {s} 步
            </button>
          </p>
        ))}
        {warns.length > 0 && (
          <div>
            <p>
              提交前看一眼，不改也能提交。
              <button className="lk" onClick={() => go(7)}>
                去第 7 步看
              </button>
            </p>
            <ul className="chk">
              {warns.slice(0, 6).map((t) => (
                <li key={t} className="w">
                  {t}
                </li>
              ))}
              {warns.length > 6 && <li className="w">还有 {warns.length - 6} 处，第 7 步的小图上都标着</li>}
            </ul>
          </div>
        )}
        <div className="row">
          <span className="mut">图片格式</span>
          {(["JPG", "PNG"] as const).map((t) => (
            <button key={t} className="gh sm" aria-pressed={o.type === t} disabled={busy} onClick={() => pick({ type: t })}>
              {t}
            </button>
          ))}
          {o.type === "JPG" &&
            (["高", "标准"] as const).map((t) => (
              <button key={t} className="gh sm" aria-pressed={o.quality === t} disabled={busy} onClick={() => pick({ quality: t })}>
                {t}质量
              </button>
            ))}
        </div>
        <Plan n={n} note={note} />
        <div className="row">
          <button
            className="btn"
            disabled={busy || !flow || !!lack.length || !note.can_edit || !note.owner_id}
            onClick={() =>
              act(async () => {
                try {
                  setSay("正在存…");
                  await flow!.settled();
                  await n.flush();
                  await saveFinal(note.id, flow!, o, (i, all) => setSay(`正在存第 ${i} / ${all} 张图`));
                  n.put(await api(`/api/wb/notes/${note.id}/flow`, { json: { action: "submit" } }));
                  toast("提交了");
                  refreshMe();
                } finally {
                  setSay("");
                }
              })
            }
          >
            {say || "提交审核"}
          </button>
          {say && <span className="mut">图在你这台电脑上生成，存完之前别关网页。</span>}
        </div>
      </>,
    );
  if (note.status === "review")
    return box(
      <>
        <h2>等管理员审核</h2>
        {kit.me.admin ? (
          <>
            <p>{note.mine ? "你自己就是管理员，可以在这里直接审。" : `${note.who}做的，看完首图、次图、标题和正文再定。`}</p>
            <h3>{note.title}</h3>
            <p style={{ whiteSpace: "pre-wrap" }}>{copyBody(note)}</p>
            <div className="row">
              <button className="btn" disabled={busy} onClick={() => move({ action: "approve" }, "通过了，可以发布")}>
                通过
              </button>
              <button className="gh" disabled={busy} onClick={() => setBack(true)}>
                退回，要改
              </button>
            </div>
          </>
        ) : (
          <p>提交上去了，管理员看完会通过或者退回。先做下一篇吧。</p>
        )}
        {mine && (
          <div>
            <button className="lk" disabled={busy} onClick={() => move({ action: "withdraw" }, "撤回来了，可以改了")}>
              撤回来改
            </button>
          </div>
        )}
        {back && <Reject id={note.id} onDone={(j) => n.put(j)} onClose={() => setBack(false)} />}
      </>,
    );
  if (note.status === "approved")
    return box(
      <>
        <h2>可以发了</h2>
        <ol className="dl">
          <li>下载图片包，{note.images.length} 张图，按顺序编好号</li>
          <li>复制标题和正文，到小红书手动发布</li>
          <li>把笔记链接贴回来</li>
        </ol>
        <div className="row">
          <button className="gh" disabled={busy} onClick={() => act(() => pack(note))}>
            {busy ? "正在打包…" : "下载图片包"}
          </button>
          <button className="gh" onClick={() => act(async () => (await copyText(note.title ?? ""), toast("标题复制好了")))}>
            复制标题
          </button>
          <button className="gh" onClick={() => act(async () => (await copyText(copyBody(note)), toast("正文复制好了")))}>
            复制正文
          </button>
        </div>
        {mine && (
          <>
            <div className="fm">
              <Field label="用哪个号发">
                <input value={note.account} maxLength={40} placeholder="写小红书号的名字" onChange={(e) => n.save({ account: e.target.value })} />
              </Field>
              <Field label="笔记链接">
                <input value={note.link} maxLength={500} placeholder="https://www.xiaohongshu.com/" onChange={(e) => n.save({ link: e.target.value })} />
              </Field>
            </div>
            {!!note.link && !/https?:\/\/\S+/.test(note.link) && <p className="bad">链接要以 https:// 开头，整段分享文字贴进来也行。</p>}
            <div className="row">
              <button className="btn" disabled={busy} onClick={() => act(async () => (await n.flush(), n.put(await api(`/api/wb/notes/${note.id}/flow`, { json: { action: "publish", link: note.link } })), toast("记下来了")))}>
                记为已发布
              </button>
              <button className="lk" disabled={busy} onClick={() => move({ action: "withdraw" }, "撤回来了，可以改了")}>
                还要改，撤回来
              </button>
            </div>
          </>
        )}
      </>,
    );
  if (note.status === "dropped") return box(
      <>
        <h2>这篇已经删了</h2>
        <p>还想要的话，到回收站点“找回”，内容都还在。</p>
        <div className="row">
          <Link href="/trash" className="btn">
            去回收站
          </Link>
        </div>
      </>,
    );
  return box(
    <>
      <h2>已发布</h2>
      <p>{kit.set.day} 天后会提醒你填赞、藏、评。填完在复盘里看这种样式的表现。</p>
      {note.link && (
        <p>
          <a className="lk" href={note.link} target="_blank" rel="noreferrer">
            打开这篇笔记
          </a>
        </p>
      )}
      <div className="row">
        <button className="btn" onClick={again}>
          再来一篇
        </button>
        <Link href="/recap" className="gh">
          去复盘
        </Link>
        <button className="gh" disabled={busy} onClick={() => act(() => pack(note))}>
          下载图片包
        </button>
        <button className="lk" disabled={busy} onClick={() => move({ action: "unpublish" }, "改回待发布了")}>
          点错了，还没发
        </button>
      </div>
      <p className="mut">再来一篇会换样式、换首图、换内容，考试可以换。</p>
    </>,
  );
}

/** 哪个号发、几点发、谁做 */
function Plan({ n, note }: { n: NoteApi; note: NoteFull }) {
  const kit = n.s!.kit;
  const router = useRouter();
  const [act, busy, err] = useAct();
  const [ask, setAsk] = useState(false);
  return (
    <>
      <div className="fm">
        <Field label="用哪个号发，可以发的时候再定">
          <input list="wb-acc" value={note.account} maxLength={40} placeholder="写小红书号的名字" onChange={(e) => n.save({ account: e.target.value })} />
          <datalist id="wb-acc">
            {kit.accounts.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
        </Field>
        <Field label="几点发">
          <input type="datetime-local" value={note.due} onChange={(e) => n.save({ due: e.target.value })} />
        </Field>
        {kit.me.admin && (
          <Field label="谁做">
            <select
              value={note.owner_id ?? ""}
              disabled={busy}
              onChange={(e) =>
                act(async () => {
                  await n.flush();
                  await api(`/api/wb/notes/${note.id}`, { method: "PATCH", json: { owner_id: e.target.value } });
                  await n.load();
                })
              }
            >
              <option value="">先不定，谁有空谁领</option>
              {kit.people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id === kit.me.id ? `${p.name}（你）` : p.name}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
      {err && <p className="bad">{err}</p>}
      <p>
        <button className="lk" onClick={() => setAsk(true)}>
          不做了，删除这篇
        </button>
      </p>
      {ask && <Del kind="note" items={[{ id: note.id, name: note.title || note.exam }]} before={() => n.flush().catch(() => {})} onClose={() => setAsk(false)} onDone={() => router.replace("/")} />}
    </>
  );
}
