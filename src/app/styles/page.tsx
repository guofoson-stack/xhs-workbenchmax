"use client";
import { useState } from "react";
import { Shot } from "@/components/wb/note/Shot";
import type { Look } from "@/components/wb/note/asks";
import { Dlg, Err, Wait, toast, useLoad } from "@/components/wb/ui";
import { api } from "@/lib/api";
import { LAY, STY, TOPS, canTop, type Lay, type Mode, type Sty, type Top } from "@/lib/draw/meta";
import type { Img, Kit } from "@/lib/factoryTypes";

type See = { sty: Sty; lay: Lay | "Z" | "TOP" };
/** 样式和排版：14 种样式配 4 种排版，用你们自己的资料出的样图 */
export default function StylesPage() {
  const { d, err, load, put } = useLoad<{ kit: Kit }>("/api/wb/kit");
  const [see, setSee] = useState<See | null>(null);
  if (!d) return err ? <Err text={err} retry={load} /> : <Wait />;
  const kit = d.kit;
  const img = (m: Mode): Img | null => {
    const r = kit.rows.find((x) => x.mode === m && x.subject === "公基") ?? kit.rows.find((x) => x.mode === m);
    return r ? { id: "sample" + m, src: r.src, mode: m, a: r.segs[0].a } : null;
  };
  const ex = kit.exams.find((e) => kit.photos.some((p) => p.city === e.city)) ?? kit.exams[0];
  const look = (sty: Sty, lay: Lay, top: Top = ""): Look => ({ sty, lay, top, ex: ex?.short || ex?.name || "考试名", city: ex?.city ?? "" });
  const F = img("F");
  const flip = async (k: string) => {
    const on = kit.off.includes(k);
    const off = on ? kit.off.filter((x) => x !== k) : [...kit.off, k];
    put({ kit: { ...kit, off } });
    try {
      await api("/api/settings", { json: { offCombos: off } });
      toast(on ? "开了" : "关了，做图时会标成不建议");
    } catch (e) {
      toast((e as Error).message);
      load();
    }
  };
  const name = (s: Sty) => STY.flatMap((g) => g.list).find((x) => x[0] === s)!;
  const big = see && {
    title: `${name(see.sty)[1]} ${name(see.sty)[2]}`,
    list:
      see.lay === "Z"
        ? (["S", "Q"] as const).map((m) => ({ k: m === "S" ? "时政速记" : "时政题", i: img(m), l: look(see.sty, "A") }))
        : see.lay === "TOP"
          ? TOPS.map(([t, n]) => ({ k: n, i: F, l: look(see.sty, "A", t) }))
          : [{ k: LAY.find((l) => l[0] === see.lay)![1], i: F, l: look(see.sty, see.lay) }],
  };
  return (
    <>
      <div className="hd">
        <p className="mut">
          点图放大。{kit.me.admin ? "点“开着”可以关掉一个搭配，关掉后做图时会标成不建议。" : "关了的搭配，做图时会标成不建议。开关由管理员定。"}
        </p>
      </div>
      {!F && <p className="card">还没有能用的资料，先去“内容”里传一份，这里才能出样图。</p>}
      <div className="scroll">
        <table className="mx">
          <thead>
            <tr>
              <th>样式</th>
              {LAY.map((l) => (
                <th key={l[0]} style={{ textAlign: "center" }}>
                  {l[1]}
                </th>
              ))}
              <th style={{ textAlign: "center" }}>时政两种</th>
              <th style={{ textAlign: "center" }}>顶部四种</th>
            </tr>
          </thead>
          <tbody>
            {STY.flatMap((g) => g.list).map(([s, no, n]) => (
              <tr key={s}>
                <td>
                  <b>
                    {no} {n}
                  </b>
                </td>
                {LAY.map(([l, ln]) => {
                  const off = kit.off.includes(s + l);
                  return (
                    <td key={l}>
                      <span style={{ display: "inline-grid", gap: 6, justifyItems: "center" }}>
                        <button className="th" disabled={!F} aria-label={`放大 ${no} ${ln}`} onClick={() => setSee({ sty: s, lay: l })}>
                          {F ? <Shot kit={kit} img={F} list={[F]} look={look(s, l)} label={`${no} ${n}，${ln}`} /> : <span className="pg sh" />}
                        </button>
                        <button className="sw" aria-pressed={!off} disabled={!kit.me.admin} aria-label={`${no} 配 ${ln}：${off ? "关了" : "开着"}`} onClick={() => flip(s + l)}>
                          {off ? "关了" : "开着"}
                        </button>
                      </span>
                    </td>
                  );
                })}
                <td>
                  <button className="gh sm" disabled={!img("S")} onClick={() => setSee({ sty: s, lay: "Z" })}>
                    看两张
                  </button>
                </td>
                <td>
                  {canTop(s) ? (
                    <button className="gh sm" disabled={!F} onClick={() => setSee({ sty: s, lay: "TOP" })}>
                      看四张
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {big && (
        <Dlg big title={big.title} onClose={() => setSee(null)}>
          <div className={big.list.length > 1 ? "two" : ""} style={big.list.length > 1 ? undefined : { maxWidth: 720, margin: "auto" }}>
            {big.list.map((x) =>
              x.i ? (
                <figure key={x.k} style={{ margin: 0 }}>
                  <Shot kit={kit} img={x.i} list={[x.i]} look={x.l} label={x.k} />
                  <figcaption className="mut" style={{ marginTop: 6 }}>
                    {x.k}
                  </figcaption>
                </figure>
              ) : null,
            )}
          </div>
        </Dlg>
      )}
    </>
  );
}
