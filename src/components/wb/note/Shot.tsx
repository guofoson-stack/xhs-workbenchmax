"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Pg } from "@/components/draw/Pg";
import { useDrawn } from "@/lib/draw/cache";
import { COVER_W, coverHtml, coverKey, coverPeek } from "@/lib/draw/cover";
import { COVERS } from "@/lib/draw/meta";
import type { CoverSpec2, Img, Kit } from "@/lib/factoryTypes";
import { fileUrl } from "@/lib/ticketTypes";
import { askOf, type Look } from "./asks";

/** 存好的一张图 */
export const Pic = ({ path, label }: { path: string; label: string }) => (
  <span className="pg sh">
    {/* eslint-disable-next-line @next/next/no-img-element -- 本机数据目录里的图，不走图片优化 */}
    <img src={fileUrl(path)} alt={label} loading="lazy" />
  </span>
);

/** 一张次图：现排现看 */
export function Shot({ kit, img, list, look, label }: { kit: Pick<Kit, "rows" | "photos">; img: Img; list: Img[]; look: Look; label: string }) {
  const a = askOf(kit, img, list, look);
  const { d, err } = useDrawn(a?.key ?? null, a?.ask ?? never);
  const no: ReactNode = !a ? "这份资料被删掉了，换一段内容" : err;
  return (
    <Pg html={d?.html ?? null} label={label}>
      {no ? <span className="no">{no}</span> : null}
    </Pg>
  );
}
const never = () => Promise.reject(new Error(""));

/** 首图 */
export function Cover({ c, city, label }: { c: CoverSpec2; city: string; label?: string }) {
  const k = coverKey(c, city);
  const [got, set] = useState<{ k: string; html: string | null; err: string }>({ k: "", html: null, err: "" });
  const old = coverPeek(k);
  useEffect(() => {
    if (c.own || coverPeek(k)) return;
    let on = true;
    // 打字时等停下来再画
    const t = setTimeout(
      () =>
        coverHtml(c, city).then(
          (html) => on && set({ k, html, err: "" }),
          (e: Error) => on && set({ k, html: null, err: e.message || "首图没有画出来，刷新一下" }),
        ),
      60,
    );
    return () => {
      on = false;
      clearTimeout(t);
    };
    // c 的内容都在 k 里
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, c.own]);
  if (c.own) return <Pic path={c.own} label={label ?? "首图"} />;
  const now = old ?? (got.k === k ? got.html : null) ?? got.html;
  return (
    <Pg html={now} label={label ?? `首图，${COVERS[c.i]}`} w={COVER_W}>
      {got.k === k && got.err && !now ? <span className="no">{got.err}</span> : null}
    </Pg>
  );
}
