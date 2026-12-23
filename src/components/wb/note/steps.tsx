"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { refreshMe } from "@/components/useMe";
import { Ask, Dlg, Field, Tag, md, toast, useAct } from "@/components/wb/ui";
import { api } from "@/lib/api";
import { fixCount, draftBody, draftTags, draftTitles } from "@/lib/draftCopy";
import { COVERS, COVER_COLORS, KINDS, LAY, MAX_IMGS, STY, TOPS, canTop, layName, needPhoto, styName, type KindName } from "@/lib/draw/meta";
import { coverWords, newKey, pickAll, planOf, segOf, sortRows, takeSegs, usedBy } from "@/lib/factoryPick";
import type { Img, NoteFull, Row, Spec } from "@/lib/factoryTypes";
import { MAX_TITLE, fileUrl } from "@/lib/ticketTypes";
import { nameOf, outOf, segName, setOut, One, type StepProps } from "./Note";
import { copyBody, copyText, pack, saveFinal } from "./out";
import Pick, { usedTag } from "./Pick";
import { Cover, Shot } from "./Shot";

/** 9 步，每一步左边的面板 */

/* ---------- 1 新建笔记 ---------- */
function Begin({ api: n, note, kit, list }: StepProps) {
  const router = useRouter();
  const [act, busy, err] = useAct();
  const [ask, setAsk] = useState(false);
  const patch = (json: Record<string, unknown>) =>
    act(async () => {
      await n.flush();
      const j = await api<{ note?: NoteFull }>(`/api/wb/notes/${note.id}`, { method: "PATCH", json });
      if (j.note) n.put(j as never);
      else await n.load();
    });
  const kind = (k: KindName) => {
    if (k === note.kind) return;
    const vers = pickAll(kit.rows, planOf(kit.rows, k), kit.uses);
    const s: Spec = { ...note.spec, vers, v: 0, ed: {} };
    const w = coverWords(note.ex, note.kind, note.city);
    // 首图、标题和正文还是初稿的，跟着换；自己写过的不动
    if (s.cov.big === w.big) s.cov = { ...s.cov, ...coverWords(note.ex, k, note.city) };
    const old = { ...note, spec: note.spec, titles: note.titles, title: note.title ?? "", body: note.body, tags: note.tags, kind: note.kind };
    const draft = (b: string) => [0, 1, 2].some((i) => fixCount(draftBody(note.ex, note.kind, 1, i), 1) === fixCount(b, 1));
    const titles = draftTitles(note.ex, k, s.tset);
    n.save({
      kind: k,
      spec: s,
      ...(note.titles.includes(note.title ?? "") || !note.title ? { titles, title: titles[0] } : {}),
      ...(draft(note.body) || !note.body ? { body: draftBody(note.ex, k, vers[0].length + 1, s.tset), tags: draftTags(note.ex, k) } : { body: fixCount(note.body, vers[0].length + 1) }),
    });
    toast(`换成${k}，内容重新抽了`, () => n.save({ kind: old.kind, spec: old.spec, titles: old.titles, title: old.title, body: old.body, tags: old.tags }));
  };
  return (
    <div className="card st">
      <h2>这一篇做什么</h2>
      <div className="fm">
        <Field label="考试">
          <select value={note.exam_id ?? ""} disabled={busy} onChange={(e) => patch({ exam_id: e.target.value })}>
            {!kit.exams.some((e) => e.id === note.exam_id) && <option value={note.exam_id ?? ""}>{note.exam}</option>}
            {kit.exams.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="用哪个号发">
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
        <Field label="谁做">
          {kit.me.admin ? (
            <select value={note.owner_id ?? ""} disabled={busy} onChange={(e) => patch({ owner_id: e.target.value })}>
              <option value="">先不定，谁有空谁领</option>
              {kit.people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id === kit.me.id ? `${p.name}（你）` : p.name}
                </option>
              ))}
            </select>
          ) : (
            <input value={note.who ?? "没人领"} disabled />
          )}
        </Field>
      </div>
      {err && <p className="bad">{err}</p>}
      <h3>写什么</h3>
      <div className="row">
        {(Object.keys(KINDS) as KindName[]).map((k) => (
          <button key={k} className="gh" aria-pressed={k === note.kind} onClick={() => kind(k)}>
            {k}
          </button>
        ))}
      </div>
      <p className="mut">
        {KINDS[note.kind].text}，现在 {list.length} 张次图，后面还能改。
      </p>
      <p>
        <button className="lk" onClick={() => setAsk(true)}>
          这篇不做了
        </button>
      </p>
      {ask && (
        <Ask
          title="这篇不做了？"
          text="会从今日里拿掉，用到的内容让出来给别人用。"
          yes="不做了"
          onClose={() => setAsk(false)}
          onYes={async () => {
            await n.flush().catch(() => {});
            await api(`/api/wb/notes/${note.id}`, { method: "DELETE" });
            toast("拿掉了");
            router.replace("/");
          }}
        />
      )}
    </div>
  );
}

/* ---------- 2 找对标 ---------- */
function Bench({ api: n, note, kit }: StepProps) {
  const [act, busy, err] = useAct();
  const [all, setAll] = useState(false);
  const now = kit.hits.find((h) => h.id === note.note_id);
  const good = kit.hits.filter((h) => h.fit || h.id === note.note_id);
  const l = all ? kit.hits : (good.length ? good : kit.hits).slice(0, 8);
  const pick = (id: string) =>
    act(async () => {
      await n.flush();
      n.put(await api(`/api/wb/notes/${note.id}`, { method: "PATCH", json: { note_id: id === note.note_id ? null : id } }));
    });
  return (
    <>
      <div className="card">
        <h2>选一篇当参考</h2>
        {err && <p className="bad">{err}</p>}
        <div style={{ marginTop: 8 }}>
          {l.map((h) => (
            <button key={h.id} className="hit" aria-pressed={h.id === note.note_id} disabled={busy} onClick={() => pick(h.id)}>
              <span className="dot" />
              <span>
                <b>{h.title}</b>
                <br />
                <Tag t="t3">{h.kind}</Tag> <span className="mut">{md(h.day)}</span> {!h.fit && <Tag t="t2">热度不够或者太久了</Tag>}
              </span>
              <span className="nb">
                收藏
                <br />
                <b>{h.collects}</b>
              </span>
            </button>
          ))}
          {!kit.hits.length && (
            <p className="mut">
              还没有对标。可以先跳过这一步，也可以去素材库的爆款对标里加一篇。{" "}
              <Link href="/hits" className="lk">
                去加一篇
              </Link>
            </p>
          )}
        </div>
        {kit.hits.length > l.length && (
          <button className="gh sm" onClick={() => setAll(true)}>
            看全部 {kit.hits.length} 篇
          </button>
        )}
      </div>
      {now && (
        <div className="card" style={{ marginTop: 14 }}>
          <h2>它是怎么写的</h2>
          <ol className="dl">
            {now.how.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ol>
          {now.url && (
            <a className="lk" href={now.url} target="_blank" rel="noreferrer">
              打开原笔记
            </a>
          )}
        </div>
      )}
    </>
  );
}

/* ---------- 3 定首图 ---------- */
function CoverStep({ api: n, note, kit, setBig }: StepProps) {
  const c = note.spec.cov;
  const [act, busy, err] = useAct();
  const set = (p: Partial<Spec["cov"]>) => {
    n.setSpec((s) => ({ ...s, cov: { ...s.cov, ...p } }));
    setBig(-1);
  };
  const up = (f: File | undefined) =>
    f &&
    act(async () => {
      const im = await createImageBitmap(f).catch(() => {
        throw new Error("这个文件不是图片，换一张");
      });
      if (im.width < 900) toast(`这张图宽 ${im.width} 像素，有点小，发出去可能会糊`);
      im.close();
      const d = new FormData();
      d.set("kind", "own");
      d.set("file", f);
      const j = await api<{ path: string }>(`/api/wb/notes/${note.id}/images`, { form: d });
      set({ own: j.path });
      toast("传好了，首图用这一张");
    });
  return (
    <>
      <div className="row sp">
        <h2>选一款首图</h2>
        <label className="gh sm" style={{ lineHeight: "34px" }}>
          {busy ? "正在传…" : "传稿定做好的图"}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={busy || !note.can_edit}
            className="hid"
            onChange={(e) => {
              up(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <p className="mut">首图款式先用之前画的占位，等你定首图时再细做。</p>
      {err && <p className="bad">{err}</p>}
      {c.own ? (
        <div className="card st" style={{ marginTop: 12 }}>
          <p>现在用的是自己传的图。</p>
          <div>
            <button className="gh sm" onClick={() => set({ own: undefined })}>
              不用它了，改用下面的款式
            </button>
          </div>
        </div>
      ) : (
        <div className="card cw" style={{ marginTop: 12 }}>
          <Field label="大字，一行一行写">
            <textarea rows={3} maxLength={80} value={c.big} onChange={(e) => set({ big: e.target.value })} />
          </Field>
          <div className="st">
            <Field label="小字">
              <input maxLength={40} value={c.small} onChange={(e) => set({ small: e.target.value })} />
            </Field>
            <div className="sws" role="group" aria-label="颜色">
              {COVER_COLORS.map(([name, v], i) => (
                <button key={name} style={{ background: v }} aria-label={name} title={name} aria-pressed={i === c.pal} onClick={() => set({ pal: i })} />
              ))}
            </div>
          </div>
        </div>
      )}
      <div className="pk">
        {COVERS.map((name, i) => {
          const u = kit.today.find((t) => t.cov === i);
          return (
            <button key={name} aria-pressed={!c.own && i === c.i} onClick={() => set({ i, own: undefined })}>
              <Cover c={{ ...c, own: undefined, i }} city={note.city} label={name} />
              <b>{name}</b>
              {u && <Tag t="t2">{u.mine ? "你今天用过" : `${u.who}今天用过`}</Tag>}
            </button>
          );
        })}
      </div>
    </>
  );
}

/* ---------- 4 选样式 ---------- */
const sampleOf = (list: Img[], big: number) => list[big]?.mode === "F" ? list[big] : (list.find((i) => i.mode === "F") ?? list[0]);
function StyleStep({ api: n, note, kit, list, look, big, setBig }: StepProps) {
  const s = note.spec;
  const img = sampleOf(list, big);
  const photos = kit.photos.filter((p) => p.city === note.city);
  const set = (p: Partial<Spec>) => {
    n.setSpec((o) => ({ ...o, ...p }));
    if (big < 0) setBig(0);
  };
  return (
    <>
      <h2>选次图的样式</h2>
      <p className="mut">选一种，整篇的抬头、字体和颜色都跟着它。</p>
      {STY.map((g) => (
        <div key={g.group}>
          <h3 style={{ marginTop: 18 }}>{g.group}</h3>
          <div className="pk">
            {[...g.list].sort((a, b) => (kit.avg[b[0]] ?? 0) - (kit.avg[a[0]] ?? 0)).map(([k, no, name]) => {
              const u = kit.today.find((t) => t.sty === k);
              return (
                <button key={k} aria-pressed={k === s.sty} onClick={() => set({ sty: k, top: k === s.sty ? s.top : "" })}>
                  {img ? <Shot kit={kit} img={img} list={list} look={{ ...look(img), sty: k, top: k === s.sty ? s.top : "" }} label={`${no} ${name}`} /> : <span className="pg sh" />}
                  <b>
                    {no} {name}
                  </b>
                  {u && <Tag t="t2">{u.mine ? "你今天用过" : `${u.who}今天用过`}</Tag>}
                  {kit.avg[k] > 0 && <Tag t="t4">平均收藏 {kit.avg[k]}</Tag>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {canTop(s.sty) && (
        <div className="card st" style={{ marginTop: 18 }}>
          <h3>顶部换一种</h3>
          <div className="pk w" style={{ margin: 0 }}>
            {TOPS.map(([t, name]) => (
              <button key={t} aria-pressed={t === s.top} onClick={() => set({ top: t })}>
                {img ? <Shot kit={kit} img={img} list={list} look={{ ...look(img), top: t }} label={name} /> : <span className="pg sh" />}
                <b>{name}</b>
              </button>
            ))}
          </div>
        </div>
      )}
      {needPhoto(s.sty) && (
        <div className="card st" style={{ marginTop: 18 }}>
          <h3>用到的照片</h3>
          {photos.map((p) => (
            // eslint-disable-next-line @next/next/no-img-element -- 本机数据目录里的图，不走图片优化
            <img key={p.id} className="ban3" src={fileUrl(p.path)} alt={`${p.city}地标`} style={{ objectPosition: `50% ${p.y * 100}%` }} />
          ))}
          <p className="mut">
            {photos.length ? `${note.city}，照片库里有 ${photos.length} 张，一张图换一张。` : `${note.city ? `${note.city}还没有地标照片` : "还不知道这个考试在哪个城市"}，图上先空着。传一张，或者换别的样式。`}{" "}
            <Link href={`/photos${note.city ? `?city=${encodeURIComponent(note.city)}` : ""}`} className="lk">
              去地标照片
            </Link>
          </p>
        </div>
      )}
    </>
  );
}

/* ---------- 5 选内容 ---------- */
const sameRow = (r: Row) => (i: Img) => i.src === r.src && i.mode === r.mode;
/** 图加进来时放在同一科后面，新的一科按顺序放 */
const insert = (l: Img[], i: Img, rows: Row[]) => {
  const at = l.findLastIndex((x) => x.src === i.src && x.mode === i.mode);
  if (at >= 0) return [...l.slice(0, at + 1), i, ...l.slice(at + 1)];
  const order = sortRows(rows).map((r) => r.key);
  const k = l.findIndex((x) => order.indexOf(x.src + x.mode) > order.indexOf(i.src + i.mode));
  return k < 0 ? [...l, i] : [...l.slice(0, k), i, ...l.slice(k)];
};
/** 三版的张数保持一样：这一版加减，另外两版跟着加减 */
const each = (s: Spec, f: (l: Img[], v: number) => Img[]): Spec => ({ ...s, vers: s.vers.map(f) });
function Content({ api: n, note, kit, list, setBig }: StepProps) {
  const [more, setMore] = useState<Record<string, boolean>>({});
  const rows = sortRows(kit.rows);
  const full = list.length >= MAX_IMGS;
  const change = (f: (s: Spec) => Spec) => {
    n.setSpec((s) => {
      const x = f(s);
      const cnt = x.vers[x.v].length + 1;
      // 正文里写的张数跟着变
      if (/一共 ?\d+ ?张/.test(note.body)) queueMicrotask(() => n.save({ body: fixCount(note.body, cnt) }));
      return x;
    });
    setBig(0);
  };
  const plus = (r: Row) =>
    change((s) =>
      each(s, (l) => {
        const a = takeSegs(r, 1, kit.uses, l)[0];
        return a === undefined || l.length >= MAX_IMGS ? l : insert(l, { id: newKey(), src: r.src, mode: r.mode, a }, kit.rows);
      }),
    );
  const drop = (l: Img[], r: Row) => {
    const k = l.findLastIndex(sameRow(r));
    return k < 0 ? l : l.filter((_, i) => i !== k);
  };
  const toggle = (r: Row, a: number, on: boolean) =>
    change((s) =>
      each(s, (l, v) => {
        if (v !== s.v) {
          if (!on) return drop(l, r);
          const b = takeSegs(r, 1, kit.uses, l)[0];
          return b === undefined || l.length >= MAX_IMGS ? l : insert(l, { id: newKey(), src: r.src, mode: r.mode, a: b }, kit.rows);
        }
        return on ? insert(l, { id: newKey(), src: r.src, mode: r.mode, a }, kit.rows) : l.filter((i) => !(sameRow(r)(i) && i.a === a));
      }),
    );
  const shuf = () => {
    const old = note.spec;
    const plan: Record<string, number> = {};
    for (const i of list) plan[i.src + i.mode] = (plan[i.src + i.mode] ?? 0) + 1;
    const now = list.map((i) => ({ src: i.src, mode: i.mode, a: i.a, b: segOf(kit.rows, i)?.b ?? i.a, who: "", mine: true, day: "" }));
    change((s) => ({ ...s, vers: pickAll(kit.rows, Object.keys(plan).length ? plan : planOf(kit.rows, note.kind), [...kit.uses, ...now]), v: 0, ed: {} }));
    toast("内容换了一批", () => n.save({ spec: old, body: fixCount(note.body, old.vers[old.v].length + 1) }));
  };
  return (
    <>
      <div className="row sp">
        <h2>每一科要几张</h2>
        <button className="gh sm" onClick={shuf} disabled={!rows.length}>
          换一批内容
        </button>
      </div>
      <p className="mut">优先抽没人用过的段落。也可以自己勾。</p>
      <div className="card" style={{ marginTop: 12 }}>
        {rows.map((r) => {
          const mine = list.filter(sameRow(r));
          const on = (a: number) => mine.some((i) => i.a === a);
          const free = r.segs.filter((s) => !on(s.a));
          // 先列勾上的，再列几段没人用过的
          const show = more[r.key] ? r.segs : r.segs.filter((s) => on(s.a) || [...free].sort((a, b) => usedBy(kit.uses, r.src, r.mode, a.a, a.b).length - usedBy(kit.uses, r.src, r.mode, b.a, b.b).length).slice(0, 5).includes(s));
          return (
            <div className="ct" key={r.key}>
              <div>
                <b>{r.name}</b>
                <br />
                <span className="mut">来自 {r.from}</span>
              </div>
              <div className="num">
                <button aria-label={`${r.name}少一张`} disabled={!mine.length} onClick={() => change((s) => each(s, (l) => drop(l, r)))}>
                  −
                </button>
                <output>{mine.length}</output>
                <button aria-label={`${r.name}多一张`} disabled={full || !free.length} onClick={() => plus(r)}>
                  +
                </button>
              </div>
              <div className="ps">
                {show.map((s) => (
                  <label key={s.a}>
                    <input type="checkbox" checked={on(s.a)} disabled={full && !on(s.a)} onChange={(e) => toggle(r, s.a, e.target.checked)} />
                    <span>
                      {s.title} {usedTag(kit, r, s)}
                    </span>
                  </label>
                ))}
                {show.length < r.segs.length && (
                  <button className="lk" onClick={() => setMore({ ...more, [r.key]: true })}>
                    看全部 {r.segs.length} 段
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {!rows.length && <p className="mut">还没有能用的资料。</p>}
      </div>
      {full && <p className="mut">次图最多 {MAX_IMGS} 张，小红书一篇最多 18 张图。</p>}
    </>
  );
}

/* ---------- 6 选排版 ---------- */
function LayStep({ api: n, note, kit, list, look, big, setBig }: StepProps) {
  const s = note.spec;
  const img = sampleOf(list, big);
  const news = (m: "S" | "Q") => {
    const i = list.find((x) => x.mode === m);
    if (i) return { i, list };
    const r = kit.rows.find((x) => x.mode === m);
    const o: Img | null = r ? { id: "zz" + m, src: r.src, mode: m, a: r.segs[0].a } : null;
    return o && { i: o, list: [o] };
  };
  const nw = (["S", "Q"] as const).map((m) => [m, news(m)] as const).filter((x) => x[1]);
  return (
    <>
      <h2>选文字排版</h2>
      <p className="mut">四种排法用的是同一段原文，字不变，只换摆法。</p>
      <div className="pk w">
        {LAY.map(([l, name, text]) => {
          const u = kit.today.find((t) => t.sty === s.sty && t.lay === l);
          return (
            <button
              key={l}
              aria-pressed={l === s.lay}
              onClick={() => {
                n.setSpec((o) => ({ ...o, lay: l }));
                if (big < 0) setBig(0);
              }}
            >
              {img ? <Shot kit={kit} img={img} list={list} look={{ ...look(img), lay: l }} label={name} /> : <span className="pg sh" />}
              <b>{name}</b>
              <span className="mut">{text}</span>
              {kit.off.includes(s.sty + l) ? <Tag t="t2">这个样式不建议配</Tag> : u ? <Tag t="t2">{u.mine ? "你今天用过" : `${u.who}今天用过`}</Tag> : null}
            </button>
          );
        })}
      </div>
      {!!nw.length && (
        <div className="card st" style={{ marginTop: 18 }}>
          <h3>时政有自己的排法，不用选</h3>
          <div className="pk w" style={{ margin: 0 }}>
            {nw.map(([m, x]) => (
              <div key={m}>
                <Shot kit={kit} img={x!.i} list={x!.list} look={look(x!.i)} label={m === "S" ? "时政速记" : "时政题"} />
                <b style={{ display: "block", marginTop: 8, fontSize: 14 }}>{m === "S" ? "时政速记" : "时政题"}</b>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

/* ---------- 7 看成品 ---------- */
function Final(p: StepProps) {
  const { api: n, note, kit, list, look, go, open } = p;
  const s = note.spec;
  const [out, put] = useState(() => outOf(kit));
  const [pick, setPick] = useState<number | null>(null);
  const [cmp, setCmp] = useState(false);
  const can = note.can_edit;
  const saved = note.st > 1;
  const setO = (o: typeof out) => {
    put(o);
    setOut(o);
  };
  const setList = (f: (l: Img[]) => Img[]) =>
    n.setSpec((o) => {
      const vers = o.vers.map((l, v) => (v === o.v ? f(l) : l));
      const cnt = vers[o.v].length + 1;
      if (/一共 ?\d+ ?张/.test(note.body)) queueMicrotask(() => n.save({ body: fixCount(note.body, cnt) }));
      return { ...o, vers };
    });
  const ver = (v: number) => {
    if (v === s.v) return;
    n.setSpec((o) => ({ ...o, v }));
    if (/一共 ?\d+ ?张/.test(note.body)) n.save({ body: fixCount(note.body, s.vers[v].length + 1) });
  };
  const del = (i: number) => {
    const old = list[i];
    setList((l) => l.filter((x) => x.id !== old.id));
    toast(`删掉了第 ${i + 1} 张`, () => setList((l) => (l.some((x) => x.id === old.id) ? l : [...l.slice(0, i), old, ...l.slice(i)])));
  };
  const move = (i: number, d: number) =>
    setList((l) => {
      const a = [...l];
      const j = i + d;
      if (!a[i] || !a[j]) return l;
      [a[i], a[j]] = [a[j], a[i]];
      return a;
    });
  return (
    <>
      <div className="row sp">
        <div className="row" role="tablist" aria-label="三版">
          {[0, 1, 2].map((v) => (
            <button key={v} role="tab" className="gh" aria-selected={v === s.v} disabled={!can && v !== s.v} onClick={() => ver(v)}>
              第 {v + 1} 版
            </button>
          ))}
          {!saved && (
            <button className="gh" onClick={() => setCmp(true)}>
              三版并排看
            </button>
          )}
        </div>
        <div className="row">
          <span className="mut">1242 × 1656</span>
          <label className="f" style={{ width: 96 }}>
            格式
            <select value={out.type} disabled={!can} onChange={(e) => setO({ ...out, type: e.target.value as "PNG" })}>
              <option>PNG</option>
              <option>JPG</option>
            </select>
          </label>
          <label className="f" style={{ width: 96 }}>
            质量
            <select value={out.type === "PNG" ? "高" : out.quality} disabled={!can || out.type === "PNG"} title={out.type === "PNG" ? "PNG 不压缩，本来就是最高质量" : undefined} onChange={(e) => setO({ ...out, quality: e.target.value as "高" })}>
              <option>高</option>
              <option>标准</option>
            </select>
          </label>
        </div>
      </div>
      <div className="out">
        <figure>
          <button style={{ display: "block", width: "100%" }} aria-label="放大首图" onClick={() => open({ t: "zoom", i: -1 })}>
            <One {...p} i={-1} saved={saved} />
          </button>
          <figcaption>首图</figcaption>
          <div className="row">
            <button className="gh sm" disabled={!can} onClick={() => go(2)}>
              换首图
            </button>
          </div>
        </figure>
        {list.map((img, i) => (
          <figure key={img.id}>
            <button style={{ display: "block", width: "100%" }} aria-label={`放大第 ${i + 1} 张`} onClick={() => open({ t: "zoom", i })}>
              <One {...p} i={i} saved={saved} />
            </button>
            <figcaption>
              {i + 1}. {nameOf(kit, img)} <span>{segName(kit, img)}</span>
            </figcaption>
            <div className="row">
              <button className="gh sm" disabled={!can} onClick={() => open({ t: "edit", i })}>
                改字
              </button>
              <button className="gh sm" disabled={!can} onClick={() => setPick(i)}>
                换内容
              </button>
              <button className="gh sm" aria-label={`第 ${i + 1} 张往前移`} disabled={!can || !i} onClick={() => move(i, -1)}>
                ←
              </button>
              <button className="gh sm" aria-label={`第 ${i + 1} 张往后移`} disabled={!can || i === list.length - 1} onClick={() => move(i, 1)}>
                →
              </button>
              <button className="gh sm" disabled={!can} onClick={() => del(i)}>
                删掉
              </button>
            </div>
          </figure>
        ))}
        {can && list.length < MAX_IMGS && !!kit.rows.length && (
          <figure>
            <button className="add" onClick={() => setPick(-1)}>
              <b>加一张</b>
              <span>选科目和段落</span>
            </button>
          </figure>
        )}
      </div>
      {pick !== null && <Pick kit={kit} list={list} old={list[pick]} onClose={() => setPick(null)} onPick={(x) => setList((l) => (pick < 0 ? [...l, x] : l.map((o, i) => (i === pick ? x : o))))} />}
      {cmp && (
        <Dlg big title="三版并排看" onClose={() => setCmp(false)}>
          <div className="st">
            {s.vers.map((l, v) => (
              <div key={v}>
                <div className="row sp" style={{ marginBottom: 8 }}>
                  <h3>第 {v + 1} 版</h3>
                  <button className="gh sm" aria-pressed={v === s.v} disabled={!can} onClick={() => (ver(v), setCmp(false))}>
                    {v === s.v ? "现在用的" : "用这一版"}
                  </button>
                </div>
                <div className="cmp">
                  {l.map((img, i) => (
                    <Shot key={img.id} kit={kit} img={img} list={l} look={{ ...look(), ed: s.ed[img.id] }} label={`第 ${v + 1} 版第 ${i + 1} 张`} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Dlg>
      )}
    </>
  );
}

/* ---------- 8 标题正文 ---------- */
function Words({ api: n, note, list }: StepProps) {
  const [act, busy, err] = useAct();
  const [tag, setTag] = useState("");
  const title = note.title ?? "";
  const len = [...title].length;
  const cnt = Number(/一共 ?(\d+) ?张/.exec(note.body)?.[1] ?? 0);
  const next = () => {
    const tset = note.spec.tset + 1;
    n.setSpec((s) => ({ ...s, tset }));
    n.save({ titles: draftTitles(note.ex, note.kind, tset) });
  };
  const ai = (scope: "titles" | "body") =>
    act(async () => {
      await n.flush();
      const j = await api<{ titles: string[]; body: string; tags: string[] }>(`/api/wb/notes/${note.id}/copy`, { json: { scope } });
      const old = { title, body: note.body, tags: note.tags };
      if (scope === "titles") n.save({ titles: j.titles });
      else {
        n.save({ body: j.body, ...(j.tags.length && { tags: j.tags.map((t) => t.replace(/^#/, "")) }) });
        toast("正文写好了，记得看一遍", () => n.save({ body: old.body, tags: old.tags }));
      }
    });
  const addTag = () => {
    const l = tag.split(/[\s#，,、]+/).filter(Boolean);
    if (l.length) n.save({ tags: [...new Set([...note.tags, ...l])].slice(0, 15) });
    setTag("");
  };
  const checks = note.checks.filter((c) => c.key !== "title" && c.key !== "images");
  return (
    <>
      <div className="card st">
        <div className="row sp">
          <h2>标题</h2>
          <div className="row">
            <button className="gh sm" disabled={busy} onClick={next}>
              换一批
            </button>
            <button className="gh sm" disabled={busy} onClick={() => ai("titles")}>
              {busy ? "正在写…" : "让 AI 写一批"}
            </button>
          </div>
        </div>
        <div className="row">
          {note.titles.map((t) => (
            <button key={t} className="gh" aria-pressed={t === title} style={{ whiteSpace: "normal", textAlign: "left" }} onClick={() => n.save({ title: t })}>
              {t}
            </button>
          ))}
        </div>
        <Field label="可以直接改">
          <input value={title} maxLength={60} onChange={(e) => n.save({ title: e.target.value })} />
        </Field>
        <p className={len > MAX_TITLE ? "bad" : "mut"}>
          {len} / {MAX_TITLE} 个字
        </p>
        {err && <p className="bad">{err}</p>}
      </div>
      <div className="card st" style={{ marginTop: 14 }}>
        <div className="row sp">
          <h2>正文</h2>
          <button className="gh sm" disabled={busy} onClick={() => ai("body")}>
            {busy ? "正在写…" : "让 AI 重写"}
          </button>
        </div>
        <textarea rows={11} aria-label="正文" value={note.body} maxLength={3000} onChange={(e) => n.save({ body: e.target.value })} />
        <div className="row">
          {note.tags.map((t) => (
            <button key={t} className="tag t3" aria-label={`去掉标签 ${t}`} title="点一下去掉" onClick={() => n.save({ tags: note.tags.filter((x) => x !== t) })}>
              #{t} ×
            </button>
          ))}
          <input
            aria-label="加标签"
            placeholder="加标签，回车"
            style={{ width: 150, minHeight: 34, padding: "4px 10px", fontSize: 14 }}
            maxLength={40}
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            onBlur={addTag}
            onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && (e.preventDefault(), addTag())}
          />
        </div>
      </div>
      <div className="card" style={{ marginTop: 14 }}>
        <h2>发之前查一遍</h2>
        <ul className="chk">
          <li className={len > MAX_TITLE || !len ? "w" : ""}>{!len ? "标题还没写" : len > MAX_TITLE ? `标题超了 ${len - MAX_TITLE} 个字` : `标题没有超过 ${MAX_TITLE} 个字`}</li>
          <li className={cnt && cnt !== list.length + 1 ? "w" : ""}>{cnt && cnt !== list.length + 1 ? `正文写了 ${cnt} 张，实际是 ${list.length + 1} 张` : "正文里的张数和图对得上"}</li>
          {checks.map((c) => (
            <li key={c.key} className={c.level === "warn" ? "w" : ""}>
              {c.label}：{c.text}
              {c.level === "warn" && c.items?.slice(0, 4).map((x) => (
                <span key={x} className="mut" style={{ display: "block" }}>
                  {x}
                </span>
              ))}
            </li>
          ))}
        </ul>
        <p className="mut">标题和正文的初稿不用 AI，按这篇的内容拼出来的。</p>
      </div>
    </>
  );
}

/* ---------- 9 审核发布 ---------- */
export function Reject({ id, onDone, onClose }: { id: string; onDone: (j: never) => void; onClose: () => void }) {
  const [t, setT] = useState("");
  const [act, busy, err] = useAct();
  return (
    <Dlg title="退回哪里要改" onClose={onClose}>
      <div className="st">
        <div className="row">
          {["首图字太小", "换一个样式", "标题太平", "次图内容重复"].map((x) => (
            <button key={x} className="gh sm" onClick={() => setT(x)}>
              {x}
            </button>
          ))}
        </div>
        <Field label="说清楚要改什么">
          <input value={t} maxLength={80} onChange={(e) => setT(e.target.value)} />
        </Field>
        {err && <p className="bad">{err}</p>}
        <button
          className="btn"
          disabled={busy || !t.trim()}
          onClick={() =>
            act(async () => {
              onDone((await api(`/api/wb/notes/${id}/flow`, { json: { action: "reject", note: t } })) as never);
              toast("退回到制作中了");
              refreshMe();
              onClose();
            })
          }
        >
          退回
        </button>
      </div>
    </Dlg>
  );
}
function Publish({ api: n, note, kit, list, again, go }: StepProps) {
  const [act, busy, err] = useAct();
  const [say, setSay] = useState("");
  const [back, setBack] = useState(false);
  const len = [...(note.title ?? "")].length;
  const mine = note.mine || kit.me.admin;
  const flow = (json: Record<string, unknown>, t: string) =>
    act(async () => {
      n.put(await api(`/api/wb/notes/${note.id}/flow`, { json }));
      toast(t);
      refreshMe();
    });
  const lack: [string, number][] = [];
  if (!list.length) lack.push(["还没有次图", 4]);
  if (!len) lack.push(["标题还没写", 7]);
  if (len > MAX_TITLE) lack.push([`标题 ${len} 个字，超过 ${MAX_TITLE} 个要改短`, 7]);
  if (!note.body.trim()) lack.push(["正文还没写", 7]);
  const o = outOf(kit);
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
        <p>管理员会看到首图、{list.length} 张次图、标题和正文。</p>
        {note.back && (
          <p>
            <Tag t="t1">上次被退回</Tag> {note.back}
          </p>
        )}
        <ul className="chk">
          <li className={list.length ? "" : "w"}>{list.length ? `首图和次图齐了，共 ${list.length + 1} 张 ${o.type}` : "还没有次图"}</li>
          <li>次图样式统一：{styName(note.spec.sty)}，{layName(note.spec.lay)}</li>
          <li className={!len || len > MAX_TITLE ? "w" : ""}>{!len ? "标题还没写" : `标题 ${len} 个字${len > MAX_TITLE ? "，超过 20 个要改短" : ""}`}</li>
          {!note.account && <li className="w">还没写用哪个号发，可以发的时候再定</li>}
        </ul>
        {lack.map(([t, s]) => (
          <p key={t}>
            {t}。
            <button className="lk" onClick={() => go(s)}>
              去第 {s + 1} 步
            </button>
          </p>
        ))}
        <div className="row">
          <button
            className="btn"
            disabled={busy || !!lack.length || !note.can_edit || !note.owner_id}
            onClick={() =>
              act(async () => {
                try {
                  setSay("正在存…");
                  await n.flush();
                  await saveFinal(note, kit, o, (i, all) => setSay(`正在存第 ${i} / ${all} 张图`));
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
              <button className="btn" disabled={busy} onClick={() => flow({ action: "approve" }, "通过了，可以发布")}>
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
            <button className="lk" disabled={busy} onClick={() => flow({ action: "withdraw" }, "撤回来了，可以改了")}>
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
              <button className="lk" disabled={busy} onClick={() => flow({ action: "withdraw" }, "撤回来了，可以改了")}>
                还要改，撤回来
              </button>
            </div>
          </>
        )}
      </>,
    );
  if (note.status === "dropped") return box(<h2>这篇已经不做了</h2>);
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
      </div>
      <p className="mut">再来一篇会换样式、换首图、换内容，考试和对标不变。</p>
    </>,
  );
}

export const STEP = [Begin, Bench, CoverStep, StyleStep, Content, LayStep, Final, Words, Publish];
