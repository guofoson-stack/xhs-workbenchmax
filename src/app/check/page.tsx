"use client";
import { useCallback, useEffect, useState } from "react";
import type { CheckBridge } from "@/components/wb/note/bridge";
import { Err, Wait } from "@/components/wb/ui";
import { api } from "@/lib/api";
import { PAPERS, STY } from "@/lib/draw/meta";
import { drawRow } from "@/lib/draw/row";
import type { Kit } from "@/lib/factoryTypes";
import { fileUrl } from "@/lib/ticketTypes";

/** 体检：资料在每种样式里真排一遍，量出毛病；再看这台电脑做图时慢在哪。页面本身在 public/flow/check.html */
export default function CheckPage() {
  const [got, setGot] = useState<{ kit: Kit; query: string } | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(
    () =>
      api<{ kit: Kit }>("/api/wb/kit").then(
        (j) => setGot({ kit: j.kit, query: location.search }),
        (e: Error) => setErr(e.message),
      ),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);
  const kit = got?.kit;
  const hold = useCallback(
    (f: HTMLIFrameElement | null) => {
      if (!f || !kit) return;
      const b: CheckBridge = { kit: () => kit, api, url: fileUrl, draw: drawRow, styles: STY.flatMap((g) => g.list.map(([k, no, n]): [string, string] => [k, `${no} ${n}`])), papers: PAPERS };
      f.__flow = b;
    },
    [kit],
  );
  if (!got) return err ? <Err text={err} retry={load} /> : <Wait />;
  return (
    <div className="flowbox">
      <iframe ref={hold} className="flow" src={`/flow/check.html${got.query}`} title="体检" />
    </div>
  );
}
