"use client";
import { useEffect, useState } from "react";
import { Del } from "@/components/wb/del";
import { Dlg, Err, Field, More, Tag, Wait, toast, useAct, useLoad } from "@/components/wb/ui";
import { api } from "@/lib/api";
import { IMG_W } from "@/lib/draw/meta";
import type { Kit, Photo } from "@/lib/factoryTypes";
import { fileUrl } from "@/lib/ticketTypes";

/** 考试图片：一个考试自己的标志和实景照片；城市地标照片一个城市传一次，这个城市的考试没有自己的图时用它 */
export default function PhotosPage() {
  const { d, err, load } = useLoad<{ kit: Kit }>("/api/wb/kit");
  const [more, setMore] = useState<string[]>([]);
  const [add, setAdd] = useState(false);
  const [del, setDel] = useState<Photo | null>(null);
  const [move, setMove] = useState<Photo | null>(null);
  const [act, busy, bad] = useAct();
  // 从别的页面点“去传”过来，把那个城市放在最前面
  const [first, setFirst] = useState("");
  // 给哪些考试传图：有图的自动列出来，没图的点“给一个考试传图”加进来
  const [moreX, setMoreX] = useState<string[]>([]);
  const [addX, setAddX] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 网址里带的城市，打开时读一次
    setFirst(new URLSearchParams(location.search).get("city") ?? "");
  }, []);
  if (!d) return err ? <Err text={err} retry={load} /> : <Wait />;
  const { photos, exams, me } = d.kit;
  const has = (c: string) => photos.filter((p) => !p.exam_id && p.city === c);
  const own = (id: string) => photos.filter((p) => p.exam_id === id);
  const xs = exams.filter((e) => moreX.includes(e.id) || own(e.id).length);
  const all = [...new Set([...more, ...exams.map((e) => e.city), ...photos.filter((p) => !p.exam_id).map((p) => p.city)])].filter(Boolean);
  const list = first ? [first, ...all.filter((c) => c !== first)] : all;
  return (
    <>
      <div className="hd">
        <p className="mut">“考试特色”那 3 种样式顶上放的图。先用这个考试自己的（标志、大楼、厂区、产品）；没传的，用它那个城市的地标照片。做图选版式时也能直接传。</p>
        <button className="btn" onClick={() => setAddX(true)}>
          给一个考试传图
        </button>
      </div>
      <h2 style={{ margin: "4px 0 10px" }}>考试自己的图片</h2>
      {!xs.length && <p className="card">还没有。点右上角选一个考试，传它的标志或者实景照片。</p>}
      <div className="ph">
        {xs.map((e) => (
          <section className="card st" key={e.id}>
            <div className="row sp">
              <h2>{e.short || e.name}</h2>
              {own(e.id).length ? <Tag t="t4">{own(e.id).length} 张</Tag> : <Tag t="t2">还没传</Tag>}
            </div>
            {own(e.id).map((p) => (
              <One
                key={p.id + p.kind}
                p={p}
                onDel={() => setDel(p)}
                onKind={() => act(async () => (await api(`/api/wb/photos/${p.id}`, { method: "PATCH", json: { kind: p.kind === "logo" ? "photo" : "logo" } }), await load(), toast("改好了")))}
              />
            ))}
            <Drop exam={e.id} kind="photo" n={own(e.id).length} onDone={load} />
            <Drop exam={e.id} kind="logo" n={own(e.id).length} onDone={load} />
          </section>
        ))}
      </div>
      <div className="hd" style={{ marginTop: 26 }}>
        <div>
          <h2>城市地标照片</h2>
          <p className="mut">一个城市传一次，这个城市的考试没有自己的图时自动用它。要真实照片，宽度至少 {IMG_W} 像素，自己拍的或者能商用的。</p>
        </div>
        <button className="gh" onClick={() => setAdd(true)}>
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
      {addX && (
        <Dlg title="给哪个考试传图？" onClose={() => setAddX(false)}>
          <form
            className="st"
            onSubmit={(e) => {
              e.preventDefault();
              const id = String(new FormData(e.currentTarget).get("x"));
              if (!id) return;
              setMoreX([id, ...moreX]);
              setAddX(false);
            }}
          >
            <Field label="考试">
              <select name="x" autoFocus>
                {exams.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </Field>
            {!exams.length && <p className="mut">还没有考试，先去新建一篇笔记。</p>}
            <button className="btn" disabled={!exams.length}>
              选好了
            </button>
          </form>
        </Dlg>
      )}
      {del && <Del kind="photo" items={[{ id: del.id, name: del.exam_id ? `${exams.find((e) => e.id === del.exam_id)?.short ?? "考试"}的${del.kind === "logo" ? "标志" : "图片"}` : `${del.city}的地标照片` }]} onClose={() => setDel(null)} />}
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

function One({ p, onDel, onMove, onKind }: { p: Photo; onDel: () => void; onMove?: () => void; onKind?: () => void }) {
  const [y, setY] = useState(p.y);
  const save = () => y !== p.y && api(`/api/wb/photos/${p.id}`, { method: "PATCH", json: { y } }).then(() => toast("位置存好了"), (e: Error) => toast(e.message));
  return (
    <div>
      {/* eslint-disable-next-line @next/next/no-img-element -- 本机数据目录里的图，不走图片优化 */}
      <img className="ban3" src={fileUrl(p.path)} alt={p.kind === "logo" ? "标志" : p.exam_id ? "考试的图片" : `${p.city}地标`} style={p.kind === "logo" ? { objectFit: "contain", background: "#fff", border: "1px solid #0000001a" } : { objectPosition: `50% ${y * 100}%` }} />
      <div className="row" style={{ marginTop: 6, flexWrap: "nowrap" }}>
        {p.kind === "logo" && <span className="mut" style={{ flex: 1 }}>标志，完整放着不裁</span>}
        <label className="mut row" style={{ flex: 1, flexWrap: "nowrap", display: p.kind === "logo" ? "none" : undefined }}>
          露出哪一段
          <input type="range" min={0} max={1} step={0.05} value={y} onChange={(e) => setY(Number(e.target.value))} onPointerUp={save} onKeyUp={save} onBlur={save} style={{ flex: 1, minWidth: 0, padding: 0, minHeight: 28 }} />
        </label>
        <More label="这张图的更多操作" items={[...(onMove ? [["换个城市", onMove] as [string, () => void]] : []), ...(onKind ? [[p.kind === "logo" ? "改成实景照片" : "改成标志", onKind] as [string, () => void]] : []), ["删除", onDel]]} />
      </div>
    </div>
  );
}

function Drop({ city, exam, kind, n, onDone }: { city?: string; exam?: string; kind?: "photo" | "logo"; n: number; onDone: () => void }) {
  const least = exam ? (kind === "logo" ? 120 : 800) : IMG_W;
  const [act, busy, err] = useAct();
  return (
    <>
      <label className="drop">
        {busy ? "正在传…" : exam ? (kind === "logo" ? "传标志" : "传实景照片") : n ? "再加一张" : "传一张地标照片"}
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
              if (w < least) throw new Error(`这张图宽 ${w} 像素，太小了，至少要 ${least}`);
              const f = new FormData();
              f.set("file", file);
              if (exam) {
                f.set("exam", exam);
                f.set("kind", kind ?? "photo");
              } else f.set("city", city ?? "");
              f.set("w", String(w));
              f.set("h", String(h));
              await api("/api/wb/photos", { form: f });
              toast(exam ? "传好了，做图时会自动带上" : `${city}的照片传好了，做图时会自动带上`);
              onDone();
            });
          }}
        />
      </label>
      {err && <p className="bad">{err}</p>}
    </>
  );
}
