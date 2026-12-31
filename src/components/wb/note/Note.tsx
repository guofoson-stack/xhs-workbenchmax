"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useBusy } from "@/components/content/useBusy";
import { refreshMe } from "@/components/useMe";
import { Del } from "@/components/wb/del";
import { Edit, type EditKind } from "@/components/wb/edit";
import { Dlg, Err, More, Tag, Wait, toast, useAct, useChanged } from "@/components/wb/ui";
import { api } from "@/lib/api";
import { guessCat } from "@/lib/cats";
import * as ManDraw from "@/lib/draw/man";
import { drawRow, piecesOf } from "@/lib/draw/row";
import { LANES, type NoteFull } from "@/lib/factoryTypes";
import { fileUrl } from "@/lib/ticketTypes";
import type { Bridge, FlowApi } from "./bridge";
import { download, ext, outOf, render, safeName, saveThumb } from "./out";
import { Pic } from "./Pic";
import Publish from "./Publish";
import { useNote, type Both, type NoteApi } from "./useNote";
import Words from "./Words";

export interface StepProps {
  api: NoteApi;
  note: NoteFull;
  flow: FlowApi | null;
  /** 一共几张次图 */
  count: number;
  go: (step: number) => void;
  again: () => void;
}

/**
 * 一篇笔记从第 1 步做到第 9 步。
 * 前 7 步在框里（public/flow/，和原型同一套），第 8、9 步在下面。id 为空是新建，选好考试才有编号。
 */
export default function Note({ id }: { id: string | null }) {
  const router = useRouter();
  const q = useSearchParams();
  const n = useNote(id);
  const { save, flush, load, put, cur, asking } = n;
  const [flow, setFlow] = useState<FlowApi | null>(null);
  const [ask, setAsk] = useState(false);
  const [reading, setReading] = useState(false);
  /** 从做图那个框里点的修改和删除 */
  const [pop, setPop] = useState<{ t: "edit"; kind: EditKind; id: string } | { t: "del"; kind: EditKind; id: string; name: string; done?: () => void } | null>(null);
  const [gone, setGone] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const bridge = useRef<Bridge>(undefined);
  const thumb = useRef<ReturnType<typeof setTimeout>>(undefined);
  const live = useRef<FlowApi | null>(null);
  useBusy(!!n.lost || reading);

  const note = n.s?.note ?? null;
  const can = !!note?.can_edit;
  const at = Number(q.get("s") ?? NaN);
  const [first, setFirst] = useState(0);
  if (note && !first) setFirst(note.spec?.vers ? Math.min(9, Math.max(7, note.spec.far ?? 7)) : 1); // 没写第几步：出过图的接着改图或往后，没出过的回到资料配置
  // 交上去的只看第 9 步；别人在做的只看图
  const step = !note ? 1 : note.st > 1 ? 9 : !can ? 7 : at >= 1 && at <= 9 ? at : first;

  const go = useCallback((s: number) => history.pushState(null, "", `/note/${id}?s=${s}`), [id]);
  /** 换步骤、切到别的窗口、要回今日的时候，马上把小图画了 */
  const thumbNow = useCallback(() => {
    clearTimeout(thumb.current);
    if (id && live.current) void saveThumb(id, live.current);
  }, [id]);
  const size = useCallback(() => {
    const f = frame.current;
    const nav = f?.contentDocument?.getElementById("steps");
    if (f && nav) f.style.setProperty("--nav", `${Math.ceil(nav.getBoundingClientRect().height)}px`);
  }, []);
  const hold = useCallback((f: HTMLIFrameElement | null) => {
    frame.current = f;
    if (f) f.__flow = bridge.current;
  }, []);
  /** 框里只能是做图那一页，跑到别处去了就拉回来 */
  const loaded = useCallback(() => {
    const f = frame.current;
    if (f?.contentWindow && !f.contentWindow.location.pathname.startsWith("/flow/")) f.src = "/flow/index.html";
    else size();
  }, [size]);

  // 框里的页面靠它拿数据、存数据。要在框打开之前放好，离开页面也不拿掉（框可能还在加载）
  const from = q.get("again");
  const hit = q.get("hit");
  useLayoutEffect(() => {
    const B: Bridge = {
      note: () => cur.current?.note ?? null,
      kit: () => cur.current!.kit,
      lane: () => LANES[cur.current?.note?.st ?? 0],
      cat: (name) => guessCat(name, cur.current?.kit.cats ?? []),
      api,
      url: fileUrl,
      draw: drawRow,
      man: { ...ManDraw, pieces: piecesOf },
      save: (spec, uses) => {
        save({ spec, uses });
        // 今日里的小图：手停了一阵再画。画一次要占住页面零点几秒，改图的时候画会一顿一顿的
        clearTimeout(thumb.current);
        thumb.current = setTimeout(thumbNow, 15000);
      },
      reload: load,
      go,
      size,
      create: async (exam) => {
        const j = await api<{ id: string }>("/api/wb/notes", { json: { exam_id: exam, ...(from ? { again: from } : {}), ...(hit ? { note_id: hit } : {}) } });
        router.replace(`/note/${j.id}?s=1`);
      },
      exam: async (exam) => {
        await flush();
        put(await api<Both>(`/api/wb/notes/${id}`, { method: "PATCH", json: { exam_id: exam } }));
      },
      putImage: async (data) => {
        const f = new FormData();
        f.set("kind", "own");
        f.set("file", new File([await (await fetch(data)).blob()], "p"));
        return (await api<{ path: string }>(`/api/wb/notes/${id}/images`, { form: f })).path;
      },
      readWord: async (f) => (await import("@/lib/reader/word")).readWord(f),
      saveWord: async (w, name, more) => (await import("@/lib/reader/word")).uploadWord(w, name, more),
      savePdf: async (f, name, say, more) => (await import("@/lib/reader/upload")).uploadPdf(f, name, say, () => false, more),
      savePaper: async (f, name, say, kind) => {
        const exam = cur.current?.note?.exam_id ?? "";
        // 文件是里面那一页（iframe）给的，用 instanceof File 认不出来，看它有没有读好的字
        const r = "lines" in f ? await (await import("@/lib/reader/word")).uploadWord(f, name, { exam_id: exam }) : await (await import("@/lib/reader/upload")).uploadPdf(f, name, say, () => false, { exam_id: exam });
        say("正在把题目和答案配到一起");
        return { src: r.id, fresh: !r.existed, paper: await (await import("@/lib/reader/paper")).toPaper(r.id, { exam, kind, sure: true }) };
      },
      renew: async (src, say) => (await import("@/lib/reader/paper")).freshen(src, say, { here: cur.current?.note?.exam_id ?? "" }),
      pdfLines: async (f, say) => (await import("@/lib/reader/upload")).pdfLines(f, say),
      download: async (i) => {
        const c = cur.current!;
        const o = outOf(c.kit);
        await flush().catch(() => {});
        download(await render(live.current!, i, o), `${safeName(c.note!.ex)} ${i + 2}.${ext(o)}`);
      },
      busy: setReading,
      edit: (kind, of) => setPop({ t: "edit", kind, id: of }),
      del: (kind, of, name, done) => setPop({ t: "del", kind, id: of, name, done }),
      ready: (f) => {
        live.current = f;
        setFlow(f);
      },
    };
    bridge.current = B;
    if (frame.current) frame.current.__flow = B;
    asking(() => live.current?.saveNow());
    return () => {
      // 离开这一页前，框里还没存的先交出来
      live.current?.saveNow();
      live.current = null;
    };
  }, [cur, asking, save, load, flush, put, go, size, id, router, from, hit, thumbNow]);

  // 换步骤。到不了的（前面还没做），框里会退回到能到的那一步
  useEffect(() => {
    if (!flow) return;
    // 去过别的页面再回来，页面是留着的，要重新接上
    live.current = flow;
    const now = flow.show(step);
    size();
    if (now !== step && note && can) history.replaceState(null, "", `/note/${id}?s=${now}`);
    if (now > 7) load(); // 标题正文的初稿是主机按图写的，拿最新的
    thumbNow();
    scrollTo(0, 0);
    // 只在换步骤时叫一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow, step]);
  useEffect(() => {
    const hide = () => document.hidden && thumbNow();
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [thumbNow]);
  // 资料、考试、照片有变化，框里跟着换
  const kit = n.s?.kit;
  const had = useRef(kit);
  useEffect(() => {
    if (flow && kit && had.current && kit !== had.current) flow.refresh();
    had.current = kit;
  }, [flow, kit]);
  useEffect(() => {
    addEventListener("resize", size);
    return () => removeEventListener("resize", size);
  }, [size]);
  useChanged(load);
  if (n.err && !n.s) return <Err text={n.err} retry={load} />;
  if (!n.s) return <Wait />;

  const count = note?.spec?.vers?.[note.spec.v]?.length ?? 0;
  const props: StepProps | null = note && { api: n, note, flow, count, go, again: () => setAsk(true) };
  return (
    <div className={`flowbox ${step > 7 ? "mini" : ""}`}>
      <div className="fh">
        <div className="row">
          <Link href="/" className="lk" onPointerEnter={thumbNow} onFocus={thumbNow}>
            返回今日
          </Link>
          <h1>{note ? note.exam : from ? "再来一篇" : "新建笔记"}</h1>
          {note?.status === "dropped" ? <Tag>已删除</Tag> : note && <Tag t={note.st > 2 ? "t4" : note.st > 1 ? "t3" : "t2"}>{LANES[note.st]}</Tag>}
        </div>
        {note && (
          <div className="row">
            <button className="gh sm" onClick={() => setAsk(true)}>
              再来一篇
            </button>
            {note.can_delete && (
              <More
                label="这篇的更多操作"
                items={[
                  can && ["换一个考试", () => go(1)],
                  can && !!note.exam_id && ["改考试名、地区", () => setPop({ t: "edit", kind: "exam", id: note.exam_id! })],
                  ["删除这篇", () => setGone(true)],
                ]}
              />
            )}
          </div>
        )}
      </div>
      {n.lost && (
        <div className="warn" role="alert">
          刚才的改动没有存上：{n.lost}。会自动再试，先别关网页。
          <button className="gh sm" onClick={() => flush().catch(() => {})}>
            现在再试
          </button>
        </div>
      )}
      {note && <Gate note={note} n={n} step={step} />}
      {/* 能不能改变了，框里要重新打开 */}
      <iframe key={String(can)} ref={hold} className="flow" src="/flow/index.html" title="做图" onLoad={loaded} />
      {props && step > 7 && (
        <div className={`after ${step === 8 ? "two2" : ""}`}>
          <div>
            {step === 8 ? <Words {...props} /> : <Publish {...props} />}
            {can && (
              <div className="next">
                <button className="gh" onClick={() => go(step - 1)}>
                  上一步
                </button>
                {step === 8 && (
                  <button className="btn" onClick={() => go(9)}>
                    下一步，审核发布
                  </button>
                )}
              </div>
            )}
          </div>
          <Whole note={note!} flow={flow} />
        </div>
      )}
      {pop?.t === "edit" && <Edit kind={pop.kind} id={pop.id} kit={n.s.kit} onClose={() => setPop(null)} />}
      {pop?.t === "del" && <Del kind={pop.kind} items={[{ id: pop.id, name: pop.name }]} onClose={() => setPop(null)} onDone={pop.done} />}
      {gone && note && <Del kind="note" items={[{ id: note.id, name: note.title || note.exam }]} before={() => (flow?.saveNow(), flush().catch(() => {}))} onClose={() => setGone(false)} onDone={() => router.replace("/")} />}
      {ask && note && <Again note={note} n={n} flow={flow} onClose={() => setAsk(false)} />}
    </div>
  );
}

/** 这一篇的全部图：交上去以后看存好的，之前现画小图 */
function Whole({ note, flow }: { note: NoteFull; flow: FlowApi | null }) {
  const [l, set] = useState<string[]>([]);
  const [bad, setBad] = useState("");
  const [big, setBig] = useState(-1);
  const saved = note.st > 1;
  useEffect(() => {
    if (saved || !flow) return;
    let on = true;
    const made: string[] = [];
    (async () => {
      for (let i = -1; on && i < flow.count(); i++) {
        const u = URL.createObjectURL(await render(flow, i, { type: "JPG", quality: "高", w: 720 }));
        made.push(u);
        if (on) set([...made]);
      }
    })().catch((e: Error) => on && setBad(e.message));
    return () => {
      on = false;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [saved, flow]);
  const all = saved ? note.images : l;
  const pic = (i: number, label: string) =>
    saved ? (
      <Pic path={note.images[i]} label={label} />
    ) : (
      <span className="pg sh">
        {/* eslint-disable-next-line @next/next/no-img-element -- 刚画好的图 */}
        <img src={l[i]} alt={label} />
      </span>
    );
  const name = (i: number) => (i ? `第 ${i} 张次图` : "首图");
  return (
    <aside aria-label="这篇的图">
      <div className="row sp" style={{ marginBottom: 10 }}>
        <h2>这篇的图</h2>
        <span className="mut">{all.length ? `${all.length} 张，点开放大` : ""}</span>
      </div>
      {bad && <p className="bad">{bad}</p>}
      {!all.length && !bad && <p className="mut">{saved ? "没有存下图片" : "正在出图…"}</p>}
      <div className="all">
        {all.map((_, i) => (
          <button key={i} aria-label={`放大${name(i)}`} onClick={() => setBig(i)}>
            {pic(i, name(i))}
          </button>
        ))}
      </div>
      {all[big] && (
        <Dlg
          big
          title={name(big)}
          onClose={() => setBig(-1)}
          head={
            <>
              <button className="gh sm" disabled={big < 1} onClick={() => setBig(big - 1)}>
                上一张
              </button>
              <button className="gh sm" disabled={big >= all.length - 1} onClick={() => setBig(big + 1)}>
                下一张
              </button>
            </>
          }
        >
          <div style={{ maxWidth: "min(100%, calc((92vh - 90px) * .75))", margin: "auto" }}>{pic(big, name(big))}</div>
        </Dlg>
      )}
    </aside>
  );
}

/** 再来一篇：考试照旧，或者换一个 */
function Again({ note, n, flow, onClose }: { note: NoteFull; n: NoteApi; flow: FlowApi | null; onClose: () => void }) {
  const router = useRouter();
  const [act, busy, err] = useAct();
  const start = (same: boolean) =>
    act(async () => {
      flow?.saveNow();
      await n.flush().catch(() => {});
      if (!same) return router.push(`/note/new?again=${note.id}`);
      const { id } = await api<{ id: string }>("/api/wb/notes", { json: { again: note.id } });
      router.push(`/note/${id}?s=1`);
    });
  return (
    <Dlg title="再来一篇" onClose={onClose}>
      <div className="st">
        <p>首图类型和内容清单照旧，首图换一版，次图换没用过的内容和样式。</p>
        {err && <p className="bad">{err}</p>}
        <div className="row">
          <button className="btn" disabled={busy} onClick={() => start(true)}>
            还是{note.ex}
          </button>
          <button className="gh" disabled={busy} onClick={() => start(false)}>
            换一个考试
          </button>
        </div>
      </div>
    </Dlg>
  );
}

/** 不能改的时候说清楚为什么，给一个能点的办法 */
function Gate({ note, n, step }: { note: NoteFull; n: NoteApi; step: number }) {
  const [act, busy, err] = useAct();
  if (note.status === "making" && !note.owner_id)
    return (
      <div className="warn">
        还没人领这一篇。{err && <span className="bad">{err}</span>}
        <button
          className="gh sm"
          disabled={busy}
          onClick={() =>
            act(async () => {
              n.put(await api(`/api/wb/notes/${note.id}/flow`, { json: { action: "take" } }));
              toast("归你做了");
              refreshMe();
            })
          }
        >
          我来做
        </button>
      </div>
    );
  if (note.can_edit) return note.back && step < 8 ? <p className="warn">被退回了，要改：{note.back}</p> : null;
  if (note.status === "making") return <div className="warn">这篇是{note.who ?? "别人"}在做的，你能看，不能改。</div>;
  return null;
}
