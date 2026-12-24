"use client";
import { useState } from "react";
import { Dlg, Err, Wait, toast, useLoad } from "@/components/wb/ui";
import { api } from "@/lib/api";
import { PAPERS, STY } from "@/lib/draw/meta";
import type { Kit } from "@/lib/factoryTypes";

const GROUPS: { title: string; note: string; list: [string, string][] }[] = [
  ...STY.map((g) => ({ title: g.group, note: g.group === "考试特色" ? "知识点用，顶上放这个考试自己的图片，没传就用它那个城市的地标照片" : "知识点用", list: g.list.map(([k, no, n]): [string, string] => [k, `${no} ${n}`]) })),
  { title: "手写批注", note: "卷子用", list: PAPERS.filter((p) => p[0][0] === "a") },
  { title: "红字答案", note: "卷子用", list: PAPERS.filter((p) => p[0][0] === "b") },
  { title: "正式考场", note: "卷子用，答案在最后一张", list: PAPERS.filter((p) => p[0][0] === "c") },
];
const Img = ({ k, name }: { k: string; name: string }) => (
  <span className="pg sh">
    {/* eslint-disable-next-line @next/next/no-img-element -- 跟着程序走的样图 */}
    <img src={`/flow/i/s-${k}.webp`} alt={name} loading="lazy" />
  </span>
);

/** 样式和版式：知识点 14 种样式，卷子 16 种版式。样图里的字是举例，不是真资料 */
export default function StylesPage() {
  const { d, err, load, put } = useLoad<{ kit: Kit }>("/api/wb/kit");
  const [see, setSee] = useState<[string, string] | null>(null);
  if (!d) return err ? <Err text={err} retry={load} /> : <Wait />;
  const kit = d.kit;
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
  return (
    <>
      <p className="mut" style={{ marginBottom: 16 }}>
        点图放大。样图里的字只是举例。{kit.me.admin ? "点“开着”可以关掉一种，关掉后做图时会标成不建议。" : "哪几种不建议用，由管理员定。"}
      </p>
      {GROUPS.map((g) => (
        <section key={g.title} style={{ marginBottom: 26 }}>
          <div className="row" style={{ marginBottom: 10 }}>
            <h2>{g.title}</h2>
            <span className="mut">{g.note}</span>
          </div>
          <div className="pk w">
            {g.list.map(([k, n]) => {
              const off = kit.off.includes(k + "B");
              return (
                <div key={k} className="st" style={{ gap: 8 }}>
                  <button aria-label={`放大 ${n}`} onClick={() => setSee([k, n])}>
                    <Img k={k} name={n} />
                  </button>
                  <div className="row sp">
                    <b>{n}</b>
                    {(kit.me.admin || off) && (
                      <button className="sw" aria-pressed={!off} disabled={!kit.me.admin} aria-label={`${n}：${off ? "关了" : "开着"}`} onClick={() => flip(k + "B")}>
                        {off ? "关了" : "开着"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
      {see && (
        <Dlg title={see[1]} onClose={() => setSee(null)}>
          <Img k={see[0]} name={see[1]} />
        </Dlg>
      )}
    </>
  );
}
