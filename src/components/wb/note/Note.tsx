"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBusy } from "@/components/content/useBusy";
import { refreshMe } from "@/components/useMe";
import { Dlg, Err, Tag, Wait, toast, useAct } from "@/components/wb/ui";
import { api } from "@/lib/api";
import { drawn, peek } from "@/lib/draw/cache";
import { COVERS, layName, styNo } from "@/lib/draw/meta";
import { rowOf, segOf } from "@/lib/factoryPick";
import { LANES, STEPS, type Img, type Kit, type NoteFull } from "@/lib/factoryTypes";
import { askOf, type Look } from "./asks";
import Edit from "./Edit";
import { download, render, safeName, thumbLater } from "./out";
import { Cover, Pic, Shot } from "./Shot";
import { STEP } from "./steps";
import { useNote, type NoteApi } from "./useNote";

export interface StepProps {
  api: NoteApi;
  note: NoteFull;
  kit: Kit;
  /** 现在这一版的图 */
  list: Img[];
  look: (i?: Img) => Look;
  go: (step: number) => void;
  /** 右边大图看第几张，-1 是首图 */
  big: number;
  setBig: (i: number) => void;
  open: (d: Open) => void;
  again: () => void;
}
export type Open = { t: "zoom"; i: number } | { t: "edit"; i: number } | null;

export const nameOf = (kit: Kit, i: Img) => rowOf(kit.rows, i)?.name ?? (i.src ? "资料不在了" : "旧版做的图");
export const segName = (kit: Kit, i: Img) => segOf(kit.rows, i)?.title ?? "";

/** 组装台：一篇笔记从第 1 步做到第 9 步 */
export default function Note({ id }: { id: string }) {
  const router = useRouter();
  const q = useSearchParams();
  const n = useNote(id);
  const [dlg, open] = useState<Open>(null);
  const [act, busy, err] = useAct();
  const steps = useRef<HTMLElement>(null);
  const note = n.s?.note;
  const kit = n.s?.kit;
  const at = Number(q.get("s") ?? NaN);
  const step = at >= 1 && at <= 9 ? at - 1 : note && note.st > 1 ? 8 : 0;
  useBusy(!!n.lost);
  // 右边大图：选样式、内容、排版和写标题时先看第 1 张次图，其他步骤看首图；点过小图就按点的来
  const [seen, setSeen] = useState<{ step: number; i: number } | null>(null);
  const big = seen?.step === step ? seen.i : step > 2 && step !== 8 ? 0 : -1;
  const setBig = useCallback((i: number) => setSeen({ step, i }), [step]);

  const go = useCallback(
    (i: number) => {
      if (i === step) return;
      history.pushState(null, "", `/note/${id}?s=${i + 1}`);
      scrollTo(0, 0);
    },
    [id, step],
  );
  // 窄屏上步骤条是横着滑的，把现在这步露出来
  useEffect(() => {
    const c = steps.current?.querySelector<HTMLElement>("[aria-current]");
    if (c && c.parentElement!.scrollWidth > c.parentElement!.clientWidth) c.parentElement!.scrollLeft = c.offsetLeft - 60;
  }, [step, note?.id]);

  const spec = note?.spec;
  // 旧版做好的笔记只有图，没有排版记录，按存好的图来看
  const list = useMemo(() => {
    const l = spec?.vers[spec.v] ?? NONE;
    const more = note && note.st > 1 ? note.images.length - 1 - l.length : 0;
    return more > 0 ? [...l, ...Array.from({ length: more }, (_, i): Img => ({ id: `old${i}`, src: "", mode: "F", a: 0 }))] : l;
  }, [spec, note]);
  const look = useCallback((i?: Img): Look => ({ sty: spec!.sty, lay: spec!.lay, top: spec!.top, ex: note!.ex, city: note!.city, ed: i && spec!.ed[i.id] }), [spec, note]);

  // 图排好以后，记下每张实际用到第几段；今日里的小图也跟着换
  const { ends, setSpec } = n;
  const can = note?.can_edit;
  useEffect(() => {
    if (!note || !kit || !can) return;
    let on = true;
    const l = note.spec.vers[note.spec.v];
    const asks = l.map((i) => ({ i, a: askOf(kit, i, l, { ...note.spec, ex: note.ex, city: note.city, ed: note.spec.ed[i.id] }) }));
    Promise.all(asks.map(async ({ i, a }) => (a ? ([i, peek(a.key) ?? (await drawn(a.key, a.ask))] as const) : null))).then(
      (r) => {
        if (!on) return;
        let news = false;
        for (const x of r) {
          if (!x || !x[1].used.length) continue;
          const b = Math.max(...x[1].used);
          if (ends.current[x[0].id] !== b) news = true;
          ends.current[x[0].id] = b;
        }
        if (news) setSpec((s) => s);
        thumbLater(note, kit);
      },
      () => {},
    );
    return () => {
      on = false;
    };
  }, [note, kit, can, ends, setSpec]);

  if (n.err && !n.s) return <Err text={n.err} retry={n.load} />;
  if (!note || !kit || !spec) return <Wait />;

  const again = () =>
    act(async () => {
      await n.flush().catch(() => {});
      const { id: next } = await api<{ id: string }>("/api/wb/notes", { json: { again: id } });
      toast("新的一篇开好了：样式、首图和内容都换了");
      router.push(`/note/${next}?s=7`);
    });
  const small = [
    note.kind,
    kit.hits.find((h) => h.id === note.note_id) ? `藏 ${kit.hits.find((h) => h.id === note.note_id)!.collects}` : "还没选",
    spec.cov.own ? "自己传的" : COVERS[spec.cov.i],
    styNo(spec.sty) + (spec.top ? " 换了顶部" : ""),
    `${list.length} 张`,
    layName(spec.lay),
    `第 ${spec.v + 1} 版`,
    `${[...(note.title ?? "")].length} 个字`,
    LANES[note.st],
  ];
  const wide = step === 6;
  const P = STEP[step];
  const props: StepProps = { api: n, note, kit, list, look, go, big: Math.min(big, list.length - 1), setBig, open, again };
  const saved = note.st > 1;

  return (
    <>
      <div className="hd">
        <div>
          <Link href="/" className="lk">
            返回今日
          </Link>
          <h1>{note.exam}</h1>
        </div>
        <div className="row">
          <Tag t={note.st > 2 ? "t4" : note.st > 1 ? "t3" : "t2"}>{LANES[note.st]}</Tag>
          <button className="gh" disabled={busy} onClick={again}>
            再来一篇
          </button>
        </div>
      </div>
      {err && <p className="warn">{err}</p>}
      {n.lost && (
        <div className="warn" role="alert">
          刚才的改动没有存上：{n.lost}。会自动再试，先别关网页。
          <button className="gh sm" onClick={() => n.flush().catch(() => {})}>
            现在再试
          </button>
        </div>
      )}
      <Gate note={note} n={n} step={step} />
      {!kit.rows.length && (
        <p className="warn">
          还没有能用的资料，次图排不出来。到素材库的内容里传一份，核对完就能用。
          <Link href="/content" className="gh sm">
            去内容
          </Link>
        </p>
      )}
      <nav className="steps" aria-label="步骤" ref={steps}>
        {STEPS.map((x, i) => (
          <button key={x} onClick={() => go(i)} className={i < step ? "ok" : ""} aria-current={i === step ? "step" : undefined}>
            <b>
              {i + 1} {x}
            </b>
            <small>{small[i]}</small>
          </button>
        ))}
      </nav>
      <div className={wide ? "" : "work"}>
        <section>
          {/* 第 9 步的按钮按状态来，不跟着锁 */}
          <fieldset disabled={!note.can_edit && step < 8 && step !== 6}>
            <P {...props} />
          </fieldset>
          <div className="next">
            {step > 0 && (
              <button className="gh" onClick={() => go(step - 1)}>
                上一步
              </button>
            )}
            {step < 8 && (
              <button className="btn" onClick={() => go(step + 1)}>
                下一步：{STEPS[step + 1]}
              </button>
            )}
          </div>
        </section>
        {!wide && <Pre {...props} saved={saved} />}
      </div>
      {dlg?.t === "zoom" && <Zoom {...props} i={dlg.i} saved={saved} onClose={() => open(null)} />}
      {dlg?.t === "edit" && list[dlg.i] && <Edit key={dlg.i} {...props} i={dlg.i} />}
    </>
  );
}
const NONE: Img[] = [];

/** 不能改的时候说清楚为什么，给一个能点的办法 */
function Gate({ note, n, step }: { note: NoteFull; n: NoteApi; step: number }) {
  const [act, busy, err] = useAct();
  if (note.can_edit && note.owner_id) return note.back && step < 8 ? <p className="warn">被退回了，要改：{note.back}</p> : null;
  const flow = (action: string, say: string) =>
    act(async () => {
      n.put(await api(`/api/wb/notes/${note.id}/flow`, { json: { action } }));
      toast(say);
      refreshMe();
    });
  if (!note.owner_id && note.status === "making")
    return (
      <div className="warn">
        还没人领这一篇。{err && <span className="bad">{err}</span>}
        <button className="gh sm" disabled={busy} onClick={() => flow("take", "归你做了")}>
          我来做
        </button>
      </div>
    );
  if (step === 8) return null;
  const mine = note.mine || note.can_review;
  return (
    <div className="warn">
      {note.status === "dropped" ? "这篇已经不做了。" : note.status === "published" ? "已经发布了，这里只能看。要做新的，点“再来一篇”。" : !mine ? `这篇是${note.who ?? "别人"}在做的，你能看，不能改。` : note.status === "review" ? "已经提交审核了，要改先撤回来。" : "已经审核通过了，要改先撤回来，改完再提交。"}
      {err && <span className="bad">{err}</span>}
      {mine && (note.status === "review" || note.status === "approved") && (
        <button className="gh sm" disabled={busy} onClick={() => flow("withdraw", "撤回来了，可以改了")}>
          撤回来改
        </button>
      )}
    </div>
  );
}

/** 一张图：提交以后看存好的，之前看现排的。i 为 -1 是首图 */
export function One({ note, kit, list, look, i, saved, label }: Pick<StepProps, "note" | "kit" | "list" | "look"> & { i: number; saved?: boolean; label?: string }) {
  const name = label ?? (i < 0 ? "首图" : `第 ${i + 1} 张，${list[i] ? nameOf(kit, list[i]) : ""}`);
  if (saved && note.images[i + 1]) return <Pic path={note.images[i + 1]} label={name} />;
  if (i < 0) return <Cover c={note.spec.cov} city={note.city} label={name} />;
  return list[i] ? <Shot kit={kit} img={list[i]} list={list} look={look(list[i])} label={name} /> : null;
}

/** 右边：这篇现在的样子 */
function Pre(p: StepProps & { saved: boolean }) {
  const { big, setBig, list, saved, open } = p;
  return (
    <aside className="pre" aria-label="这篇现在的样子">
      <div className="row sp" style={{ marginBottom: 8 }}>
        <h2>这篇现在的样子</h2>
        <span className="mut">{big < 0 ? "首图" : `次图第 ${big + 1} 张`}</span>
      </div>
      <button className="big1" style={{ display: "block", width: "100%" }} aria-label="放大看" onClick={() => open({ t: "zoom", i: big })}>
        <One {...p} i={big} saved={saved} />
      </button>
      <div className="sm8">
        {[-1, ...list.map((_, i) => i)].map((i) => (
          <button key={i} aria-current={i === big || undefined} aria-label={i < 0 ? "首图" : `第 ${i + 1} 张`} onClick={() => setBig(i)}>
            <One {...p} i={i} saved={saved} />
          </button>
        ))}
      </div>
    </aside>
  );
}

function Zoom(p: StepProps & { i: number; saved: boolean; onClose: () => void }) {
  const { note, kit, list, saved, i, open, onClose } = p;
  const [act, busy, err] = useAct();
  return (
    <Dlg
      big
      title={i < 0 ? "首图" : `第 ${i + 1} 张：${nameOf(kit, list[i])}`}
      onClose={onClose}
      head={
        <>
          <button className="gh sm" disabled={i < 0} onClick={() => open({ t: "zoom", i: i - 1 })}>
            上一张
          </button>
          <button className="gh sm" disabled={i >= list.length - 1} onClick={() => open({ t: "zoom", i: i + 1 })}>
            下一张
          </button>
          {!saved && (
            <button
              className="gh sm"
              disabled={busy}
              onClick={() =>
                act(async () => {
                  const o = outOf(kit);
                  download(await render(note, kit, i, o), `${safeName(note.ex)} ${i + 2}.${o.type === "PNG" ? "png" : "jpg"}`);
                })
              }
            >
              {busy ? "正在导出…" : "下载这张"}
            </button>
          )}
          {i >= 0 && note.can_edit && (
            <button className="gh sm" onClick={() => open({ t: "edit", i })}>
              改字
            </button>
          )}
        </>
      }
    >
      {err && <p className="bad">{err}</p>}
      <div style={{ maxWidth: "min(100%, calc((92vh - 90px) * .75))", margin: "auto" }}>
        <One {...p} i={i} saved={saved} />
      </div>
    </Dlg>
  );
}

/* 格式和质量：每个人在自己电脑上记住上次选的，没选过就按设置里的来 */
const OUT = "wb-out";
export function outOf(kit: Kit): { type: "PNG" | "JPG"; quality: "高" | "标准" } {
  try {
    const o = JSON.parse(localStorage.getItem(OUT) ?? "");
    if (/^(PNG|JPG)$/.test(o.type) && /^(高|标准)$/.test(o.quality)) return o;
  } catch {}
  return { type: kit.set.type, quality: kit.set.quality };
}
export const setOut = (o: ReturnType<typeof outOf>) => {
  try {
    localStorage.setItem(OUT, JSON.stringify(o));
  } catch {}
};
