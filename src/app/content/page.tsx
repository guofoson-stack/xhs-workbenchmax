"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Upload from "@/components/content/Upload";
import { api } from "@/lib/api";
import { STATUS, type Source } from "@/lib/sourceTypes";

/** 素材库的内容：全部资料 */
export default function ContentPage() {
  const router = useRouter();
  const [list, setList] = useState<Source[] | null>(null);
  const [err, setErr] = useState("");
  const [up, setUp] = useState(false);
  const load = useCallback(() => api<{ sources: Source[] }>("/api/sources").then((j) => (setList(j.sources), setErr("")), (e) => setErr(e.message)), []);
  useEffect(() => {
    load();
    // 从别的标签页回来，看到的是最新的
    const back = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [load]);

  return (
    <div>
      <div className="mb-[18px] flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <p className="text-[13.5px] text-muted">一份资料只拆一次，核对过全组都能用。原文不改，发现不对的地方会提醒，改不改由你定。</p>
        <button className="btn min-h-[42px]" onClick={() => setUp(true)}>
          传一份资料
        </button>
      </div>
      {err && (
        <div role="alert" className="card mb-4 text-sm text-brand">
          {err}
        </div>
      )}
      {!list ? (
        !err && <div className="card text-sm text-muted">加载中…</div>
      ) : !list.length ? (
        <div className="card py-10 text-center text-sm text-muted">还没有资料。点右上角“传一份资料”，把 PDF 放进来。</div>
      ) : (
        <table className="table max-sm:block">
          <thead className="max-sm:hidden">
            <tr>
              <th>资料</th>
              <th>格式</th>
              <th>页数</th>
              <th>状态</th>
              <th className="!text-right">大约能出</th>
              <th className="!text-right">已经用了</th>
              <th />
            </tr>
          </thead>
          <tbody className="max-sm:block">
            {list.map((s) => (
              <tr key={s.id} className="max-sm:block max-sm:border-b max-sm:border-line max-sm:py-2">
                <td className={CELL}>
                  <Link href={`/content/${s.id}`} className="text-[15px] font-semibold text-brand hover:underline">
                    {s.name}
                  </Link>
                </td>
                <td className={CELL} data-l="格式">
                  {s.format}
                </td>
                <td className={CELL} data-l="页数">
                  {s.pages}
                </td>
                <td className={CELL} data-l="状态">
                  <span className={`tag ${STATUS[s.status].tone}`}>{STATUS[s.status].text}</span>
                </td>
                <td className={`${CELL} sm:!text-right`} data-l="大约能出">
                  {s.cards} 张
                </td>
                <td className={`${CELL} sm:!text-right`} data-l="已经用了">
                  {s.used} 张
                </td>
                <td className={`${CELL} sm:!text-right`}>
                  <Link href={`/content/${s.id}`} className="btn-ghost">
                    打开
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {up && (
        <Upload
          onClose={() => setUp(false)}
          onDone={(ids, open) => {
            load();
            if (open) router.push(`/content/${ids[0]}`);
          }}
        />
      )}
    </div>
  );
}

const CELL = "max-sm:flex max-sm:justify-between max-sm:gap-3 max-sm:!border-0 max-sm:!py-1 max-sm:before:text-[13px] max-sm:before:text-muted max-sm:before:content-[attr(data-l)]";
