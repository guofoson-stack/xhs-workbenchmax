"use client";
import { useEffect, useState } from "react";
import { Del } from "@/components/wb/del";
import { Dlg, Err, Field, More, Tag, Wait, toast, useAct, useLoad } from "@/components/wb/ui";
import { api } from "@/lib/api";
import { IMG_W } from "@/lib/draw/meta";
import type { Kit, Photo } from "@/lib/factoryTypes";
import { fileUrl } from "@/lib/ticketTypes";

/** 地标照片：一个城市传一次，这个城市的考试都带上 */
export default function PhotosPage() {
  const { d, err, load } = useLoad<{ kit: Kit }>("/api/wb/kit");
  const [more, setMore] = useState<string[]>([]);
  const [add, setAdd] = useState(false);
  const [del, setDel] = useState<Photo | null>(null);
  const [move, setMove] = useState<Photo | null>(null);
  const [act, busy, bad] = useAct();
  // 从别的页面点“去传”过来，把那个城市放在最前面
  const [first, setFirst] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 网址里带的城市，打开时读一次
    setFirst(new URLSearchParams(location.search).get("city") ?? "");
  }, []);
  if (!d) return err ? <Err text={err} retry={load} /> : <Wait />;
  const { photos, exams, me } = d.kit;
  const has = (c: string) => photos.filter((p) => p.city === c);
  const all = [...new Set([...more, ...exams.map((e) => e.city), ...photos.map((p) => p.city)])].filter(Boolean);
  const list = first ? [first, ...all.filter((c) => c !== first)] : all;
  return (
    <>
      <div className="hd">
        <p className="mut">一个城市传一次，以后这个城市的考试自动带上。要真实照片，宽度至少 {IMG_W} 像素，自己拍的或者能商用的。</p>
        <button className="btn" onClick={() => setAdd(true)}>
          加一个城市
        </button>
      </div>
      {!list.length && <p className="card">还没有城市。录一个考试，这里就会有它的城市；也可以点右上角先加。</p>}
      <div className="ph">
        {list.map((c) => (
          <section className="card st" key={c}>
            <div className="row sp">
              <h2>{c}</h2>
              {has(c).length ? <Tag t="t4">{has(c).length} 张</Tag> : <Tag t="t2">缺照片</Tag>}
            </div>
            {has(c).map((p) => (
              <One key={p.id} p={p} onDel={() => setDel(p)} onMove={() => setMove(p)} />
            ))}
            <Drop city={c} n={has(c).length} onDone={load} />
          </section>
        ))}
      </div>
      {!me.admin && !!photos.length && <p className="mut" style={{ marginTop: 14 }}>照片只有传的人和管理员能删。</p>}
      {add && (
        <Dlg title="加一个城市" onClose={() => setAdd(false)}>
          <form
            className="st"
            onSubmit={(e) => {
              e.preventDefault();
              const c = String(new FormData(e.currentTarget).get("c")).trim();
              if (!c) return;
              setMore([c, ...more]);
              setAdd(false);
            }}
          >
            <Field label="城市">
              <input name="c" maxLength={12} placeholder="武汉" autoFocus />
            </Field>
            <button className="btn">加上</button>
          </form>
        </Dlg>
      )}
      {del && <Del kind="photo" items={[{ id: del.id, name: `${del.city}的地标照片` }]} onClose={() => setDel(null)} />}
      {move && (
        <Dlg title="这张照片是哪个城市的？" onClose={() => setMove(null)}>
          <form
            className="st"
            onSubmit={(e) => {
              e.preventDefault();
              const city = String(new FormData(e.currentTarget).get("c")).trim();
              if (city) act(async () => (await api(`/api/wb/photos/${move.id}`, { method: "PATCH", json: { city } }), setMove(null), await load(), toast("换好了")));
            }}
          >
            <Field label="城市">
              <input name="c" maxLength={12} defaultValue={move.city} list="wb-city" autoFocus />
            </Field>
            <datalist id="wb-city">
              {all.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            {bad && <p className="bad">{bad}</p>}
            <button className="btn" disabled={busy}>
              改好了
            </button>
          </form>
        </Dlg>
      )}
    </>
  );
}

function One({ p, onDel, onMove }: { p: Photo; onDel: () => void; onMove: () => void }) {
  const [y, setY] = useState(p.y);
  const save = () => y !== p.y && api(`/api/wb/photos/${p.id}`, { method: "PATCH", json: { y } }).then(() => toast("位置存好了"), (e: Error) => toast(e.message));
  return (
    <div>
      {/* eslint-disable-next-line @next/next/no-img-element -- 本机数据目录里的图，不走图片优化 */}
      <img className="ban3" src={fileUrl(p.path)} alt={`${p.city}地标`} style={{ objectPosition: `50% ${y * 100}%` }} />
      <div className="row" style={{ marginTop: 6, flexWrap: "nowrap" }}>
        <label className="mut row" style={{ flex: 1, flexWrap: "nowrap" }}>
          露出哪一段
          <input type="range" min={0} max={1} step={0.05} value={y} onChange={(e) => setY(Number(e.target.value))} onPointerUp={save} onKeyUp={save} onBlur={save} style={{ flex: 1, minWidth: 0, padding: 0, minHeight: 28 }} />
        </label>
        <More label="这张照片的更多操作" items={[["换个城市", onMove], ["删除", onDel]]} />
      </div>
    </div>
  );
}

function Drop({ city, n, onDone }: { city: string; n: number; onDone: () => void }) {
  const [act, busy, err] = useAct();
  return (
    <>
      <label className="drop">
        {busy ? "正在传…" : n ? "再加一张" : "传一张地标照片"}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            act(async () => {
              const im = await createImageBitmap(file).catch(() => {
                throw new Error("这个文件不是图片，换一张");
              });
              const { width: w, height: h } = im;
              im.close();
              if (w < IMG_W) throw new Error(`照片宽 ${w} 像素，太小了，至少要 ${IMG_W}`);
              const f = new FormData();
              f.set("file", file);
              f.set("city", city);
              f.set("w", String(w));
              f.set("h", String(h));
              await api("/api/wb/photos", { form: f });
              toast(`${city}的照片传好了，做图时会自动带上`);
              onDone();
            });
          }}
        />
      </label>
      {err && <p className="bad">{err}</p>}
    </>
  );
}
