"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { NoteMore } from "@/components/wb/NoteMore";
import NoteTabs from "@/components/wb/NoteTabs";
import { Pic } from "@/components/wb/note/Pic";
import { Reject } from "@/components/wb/note/Reject";
import { Dlg, Err, Tag, Wait, atText, toast, useAct, useLoad } from "@/components/wb/ui";
import { refreshMe } from "@/components/useMe";
import { api } from "@/lib/api";
import { layName, styName } from "@/lib/draw/meta";
import { LANES, type NoteCard, type NoteFull } from "@/lib/factoryTypes";

interface Today {
  cards: NoteCard[];
  people: { id: string; name: string; n: number }[];
  per: number;
  fill: number;
  me: { id: string; name: string; admin: boolean };
}

/** 今日：每个人的进度，和从待做到已发布的五列 */
export default function TodayPage() {
  const router = useRouter();
  const { d, err, load } = useLoad<Today>("/api/wb/today");
  const [see, setSee] = useState<NoteCard | null>(null);
  if (!d) return err ? <Err text={err} retry={load} /> : <Wait />;
  const day = new Date().toLocaleDateString("zh-CN", { month: "long", day: "numeric" }) + " " + new Date().toLocaleDateString("zh-CN", { weekday: "short" });
  return (
    <>
      <div className="hd">
        <div>
          <h1>今日</h1>
          <p className="mut">
            {day}，每人目标 {d.per} 篇
          </p>
        </div>
        <button className="btn" onClick={() => router.push("/note/new")}>
          新建笔记
        </button>
      </div>
      <NoteTabs />
      {err && <p className="warn">{err}</p>}
      {!!d.fill && (
        <p className="warn">
          你有 {d.fill} 篇发布满几天了，该填赞、藏、评了。
          <Link href="/recap" className="gh sm">
            去填
          </Link>
        </p>
      )}
      <section className="days" aria-label="每个人的进度">
        {d.people.map((p) => (
          <div key={p.id}>
            <div className="row sp">
              <b>{p.id === d.me.id ? "你" : p.name}</b>
              <span className="mut">
                {p.n} / {d.per}
              </span>
            </div>
            <div className="bar">
              <i style={{ width: `${Math.min(100, (p.n / d.per) * 100)}%` }} />
            </div>
          </div>
        ))}
      </section>
      <section className="lanes">
        {LANES.map((l, i) => {
          const c = d.cards.filter((x) => x.st === i);
          return (
            <div className="lane" key={l}>
              <h2>
                {l}
                <span>{c.length}</span>
              </h2>
              {c.map((x) => (
                <div className="tkw" key={x.id}>
                <button className={`tk ${x.mine ? "mine" : ""}`} onClick={() => (x.mine ? router.push(`/note/${x.id}`) : setSee(x))}>
                  {(x.cover || x.thumb) && (
                    <span className="im">
                      {x.cover && <Pic path={x.cover} label="首图" />}
                      {x.thumb && <Pic path={x.thumb} label="第一张次图" />}
                    </span>
                  )}
                  <b>{x.exam}</b>
                  <span className="mut">
                    {x.mine ? "你" : (x.who ?? "没人领")}，{atText(x.at)}
                    {!!x.count && `，次图 ${x.count} 张`}
                  </span>
                  {x.back && (
                    <span style={{ display: "block", marginTop: 4 }}>
                      <Tag t="t1">
                        <span style={{ whiteSpace: "normal" }}>被退回：{x.back}</span>
                      </Tag>
                    </span>
                  )}
                  {x.st === 2 && d.me.admin && (
                    <span style={{ display: "block", marginTop: 4 }}>
                      <Tag t="t2">等你审</Tag>
                    </span>
                  )}
                  {x.lack && (
                    <span style={{ display: "block", marginTop: 4 }}>
                      <Tag t="t2">等{x.lack}的地标照片</Tag>
                    </span>
                  )}
                  {x.late && !x.back && (
                    <span style={{ display: "block", marginTop: 4 }}>
                      <Tag t="t2">过了发布时间</Tag>
                    </span>
                  )}
                </button>
                <NoteMore id={x.id} exam={x.exam} title={x.title} making={x.st < 2} can={x.mine || d.me.admin} />
                </div>
              ))}
              {!c.length && <p className="no">还没有</p>}
            </div>
          );
        })}
      </section>
      {see && <See c={see} admin={d.me.admin} onClose={() => setSee(null)} reload={load} />}
    </>
  );
}

/** 点开别人的笔记：能看；管理员能审；没人领的可以领 */
function See({ c, admin, onClose, reload }: { c: NoteCard; admin: boolean; onClose: () => void; reload: () => void }) {
  const router = useRouter();
  const [act, busy, err] = useAct();
  const [back, setBack] = useState(false);
  const { d, err: bad } = useLoad<{ note: NoteFull }>(`/api/wb/notes/${c.id}`);
  const n = d?.note;
  if (c.st === 0)
    return (
      <Dlg title={c.exam} onClose={onClose}>
        <div className="st">
          <p>还没人领，{atText(c.at)}。</p>
          {err && <p className="bad">{err}</p>}
          <div className="row">
            <button className="btn" disabled={busy} onClick={() => act(async () => (await api(`/api/wb/notes/${c.id}/flow`, { json: { action: "take" } }), router.push(`/note/${c.id}`)))}>
              我来做
            </button>
            {admin && (
              <button className="gh" onClick={() => router.push(`/note/${c.id}`)}>
                打开看看
              </button>
            )}
          </div>
        </div>
      </Dlg>
    );
  if (back) return <Reject id={c.id} onDone={() => (reload(), onClose())} onClose={() => setBack(false)} />;
  return (
    <Dlg big title={`${c.exam}，${c.who}做的`} onClose={onClose}>
      <div className="st">
        {bad && <p className="bad">{bad}</p>}
        {n && c.st > 1 && n.images.length ? (
          <div className="out" style={{ marginTop: 0 }}>
            {n.images.map((p, i) => (
              <Pic key={p} path={p} label={i ? `第 ${i} 张次图` : "首图"} />
            ))}
          </div>
        ) : c.cover ? (
          <div className="two" style={{ maxWidth: 560 }}>
            <Pic path={c.cover} label="首图" />
            {c.thumb && <Pic path={c.thumb} label="第一张次图" />}
          </div>
        ) : null}
        {n && (
          <>
            <h3>{n.title}</h3>
            {c.st > 1 && <p style={{ whiteSpace: "pre-wrap" }}>{n.body}</p>}
            {(c.sty || c.lay) && (
              <p className="mut">
                {[c.sty && styName(c.sty), c.lay && layName(c.lay)].filter(Boolean).join("，")}
              </p>
            )}
          </>
        )}
        {err && <p className="bad">{err}</p>}
        <div className="row">
          {c.st === 2 && admin ? (
            <>
              <button
                className="btn"
                disabled={busy || !n}
                onClick={() =>
                  act(async () => {
                    await api(`/api/wb/notes/${c.id}/flow`, { json: { action: "approve" } });
                    toast("通过了，挪到待发布");
                    refreshMe();
                    reload();
                    onClose();
                  })
                }
              >
                通过
              </button>
              <button className="gh" disabled={busy || !n} onClick={() => setBack(true)}>
                退回，要改
              </button>
            </>
          ) : (
            <span className="mut">{LANES[c.st]}。{admin ? "" : "别人的笔记你能看，不能改。"}</span>
          )}
          {(admin || c.st > 1) && (
            <button className="gh" onClick={() => router.push(`/note/${c.id}`)}>
              打开整篇
            </button>
          )}
        </div>
      </div>
    </Dlg>
  );
}
