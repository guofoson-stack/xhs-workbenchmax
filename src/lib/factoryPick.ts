import { COVERS, COVER_COLORS, KINDS, LAY, MAX_IMGS, STYS, canTop, needPhoto, type KindName, type Lay, type Sty } from "@/lib/draw/meta";
import type { Img, Kit, Row, Spec, Use } from "@/lib/factoryTypes";

/** 组装：挑样式、挑内容。前后端共用，只看传进来的数据 */

export const newKey = () => Math.random().toString(36).slice(2, 10);
const pickOne = <T>(l: T[]): T | undefined => l[Math.floor(Math.random() * l.length)];
const shuffle = <T>(l: T[]) => {
  const a = [...l];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const ORDER = ["公基", "行测", "时政", "其他"];
export const rowOf = (rows: Row[], i: Pick<Img, "src" | "mode">) => rows.find((r) => r.src === i.src && r.mode === i.mode);
export const segOf = (rows: Row[], i: Pick<Img, "src" | "mode" | "a">) => rowOf(rows, i)?.segs.find((s) => s.a === i.a);

/** 这一段谁用过：重叠超过三分之一才算 */
export function usedBy(uses: Use[], src: string, mode: string, a: number, b: number) {
  return uses.filter((u) => u.src === src && (u.mode === mode || (u.mode !== "F" && mode !== "F")) && Math.min(b, u.b) - Math.max(a, u.a) + 1 > (b - a + 1) / 3);
}

/** 从一行里抽几段：先抽没人用过的，尽量不挨着，已经在这篇里的不抽 */
export function takeSegs(row: Row, n: number, uses: Use[], have: Img[]): number[] {
  const inNote = have.filter((h) => h.src === row.src);
  const all = row.segs.map((s, i) => ({ ...s, i }));
  const got: typeof all = [];
  const clash = (s: { a: number; b: number }) =>
    inNote.some((h) => {
      const b = h.mode === row.mode ? (row.segs.find((x) => x.a === h.a)?.b ?? h.a) : h.a + (row.mode === "F" ? 0 : 60);
      return Math.min(b, s.b) >= Math.max(h.a, s.a);
    });
  const taken = new Set(inNote.filter((h) => h.mode === row.mode).map((h) => row.segs.findIndex((x) => x.a === h.a)));
  const near = (i: number) => got.some((g) => Math.abs(g.i - i) === 1) || taken.has(i - 1) || taken.has(i + 1);
  const free = shuffle(all.filter((s) => !taken.has(s.i))).map((s) => ({ s, used: usedBy(uses, row.src, row.mode, s.a, s.b).length }));
  // 越往后要求越松
  const rules: ((x: (typeof free)[number]) => boolean)[] = [(x) => !x.used && !clash(x.s) && !near(x.s.i), (x) => !x.used && !clash(x.s), (x) => !clash(x.s), () => true];
  for (const ok of rules)
    for (const x of free) {
      if (got.length >= n) break;
      if (!got.includes(x.s) && ok(x)) got.push(x.s);
    }
  return got.sort((a, b) => a.i - b.i).map((s) => s.a);
}

/** 每一行放几张：同一科有几份资料就轮着来；哪一科没有资料，名额让给别的科 */
export function planOf(rows: Row[], kind: KindName): Record<string, number> {
  const out: Record<string, number> = {};
  const plan = KINDS[kind].plan;
  const live = rows.filter((r) => r.segs.length);
  let left = 0;
  const give = (list: Row[], n: number) => {
    const l = shuffle(list);
    if (!l.length) return (left += n);
    for (let i = 0; i < n; i++) out[l[i % l.length].key] = (out[l[i % l.length].key] ?? 0) + 1;
  };
  give(live.filter((r) => r.subject === "公基" && r.mode === "F"), plan.公基);
  give(live.filter((r) => r.subject === "行测" && r.mode === "F"), plan.行测);
  give(live.filter((r) => r.mode === "S"), plan.S);
  give(live.filter((r) => r.mode === "Q"), plan.Q);
  const rest = live.filter((r) => (kind === "时政" ? r.mode !== "F" : kind === "行测" ? r.subject === "行测" : true));
  if (left) {
    const l = shuffle(rest.length ? rest : live);
    for (let i = 0; i < left && l.length; i++) out[l[i % l.length].key] = (out[l[i % l.length].key] ?? 0) + 1;
  }
  return out;
}

export const sortRows = (rows: Row[]) => [...rows].sort((a, b) => ORDER.indexOf(a.subject) - ORDER.indexOf(b.subject) || (a.src === b.src ? (a.mode === "S" ? -1 : 1) : 0));

/** 按数量抽一版。avoid 是另外几版已经抽到的，尽量抽不一样的 */
export function pickVersion(rows: Row[], plan: Record<string, number>, uses: Use[], avoid: Img[] = []): Img[] {
  const old: Use[] = avoid.map((i) => ({ src: i.src, mode: i.mode, a: i.a, b: segOf(rows, i)?.b ?? i.a, who: "", mine: true, day: "" }));
  const out: Img[] = [];
  for (const r of sortRows(rows)) for (const a of plan[r.key] ? takeSegs(r, Math.min(plan[r.key], r.segs.length), [...uses, ...old], out) : []) out.push({ id: newKey(), src: r.src, mode: r.mode, a });
  return out.slice(0, MAX_IMGS);
}
export const countsOf = (l: Img[]) => {
  const c: Record<string, number> = {};
  for (const i of l) c[i.src + i.mode] = (c[i.src + i.mode] ?? 0) + 1;
  return c;
};
/** 三版：科目一样，内容不同，后两版换个先后 */
export function pickAll(rows: Row[], plan: Record<string, number>, uses: Use[]): Img[][] {
  const one = pickVersion(rows, plan, uses);
  const two = pickVersion(rows, plan, uses, one);
  const three = pickVersion(rows, plan, uses, [...one, ...two]);
  const byMode = (m: (i: Img) => number) => (l: Img[]) => [...l].sort((a, b) => m(a) - m(b));
  const subj = (i: Img) => rowOf(rows, i)?.subject;
  return [one, byMode((i) => (subj(i) === "行测" ? 0 : subj(i) === "公基" ? 1 : 2))(two), byMode((i) => (i.mode !== "F" ? 0 : subj(i) === "公基" ? 1 : 2))(three)];
}

/** 样式：避开同事今天用过的、自己刚用过的；没有这个城市的照片就不选风景 */
function pickStyle(kit: Kit, city: string, last?: Sty): Sty {
  const day = new Set(kit.today.map((t) => t.sty));
  const have = kit.photos.some((p) => p.city === city);
  const l = STYS.filter((s) => s !== last && (have || !needPhoto(s)));
  const fresh = l.filter((s) => !day.has(s));
  // 收藏高的样式多抽到一点
  const good = (fresh.length ? fresh : l).flatMap((s) => (kit.avg[s] >= 100 ? [s, s] : [s]));
  return pickOne(good) ?? "M2";
}
const pickLay = (kit: Kit, sty: Sty, last?: Lay): Lay => pickOne(LAY.map((l) => l[0]).filter((l) => l !== last && !kit.off.includes(sty + l) && !kit.today.some((t) => t.sty === sty && t.lay === l))) ?? "B";
const pickCover = (kit: Kit, last?: number) => {
  const day = new Set(kit.today.map((t) => t.cov));
  const l = COVERS.map((_, i) => i).filter((i) => i !== last);
  return pickOne(l.filter((i) => !day.has(i))) ?? pickOne(l) ?? 0;
};

/** 首图大字：考试名拆成两行，第三行写这篇是什么 */
export function coverWords(ex: string, kind: KindName, city = ""): { big: string; small: string } {
  const at = city && ex.includes(city) ? ex.indexOf(city) + city.length : 0;
  const lines = at && at < ex.length && ex.length > 5 ? [ex.slice(0, at), ex.slice(at)] : ex.length > 8 ? [ex.slice(0, Math.ceil(ex.length / 2)), ex.slice(Math.ceil(ex.length / 2))] : [ex];
  return { big: [...lines, kind === "时政" ? "时政速记" : kind === "行测" ? "行测考点" : "考前背这些"].join("\n"), small: kind === "时政" ? "按月份整理，后面有题" : kind === "行测" ? "判断 言语 数量 资料分析" : "公基 行测 时政" };
}

/** 新的一篇 */
export function newSpec(kit: Kit, kind: KindName, ex: string, city: string): Spec {
  const sty = pickStyle(kit, city);
  return {
    sty,
    lay: pickLay(kit, sty),
    top: "",
    cov: { i: pickCover(kit), pal: Math.floor(Math.random() * COVER_COLORS.length), ...coverWords(ex, kind, city) },
    vers: pickAll(kit.rows, planOf(kit.rows, kind), kit.uses),
    v: 0,
    ed: {},
    tset: 0,
  };
}
/** 再来一篇：考试和张数不变，样式、首图、排版、内容都换 */
export function againSpec(kit: Kit, old: Spec, kind: KindName, ex: string, city: string): Spec {
  const sty = pickStyle(kit, city, old.sty);
  const cur = old.vers[old.v] ?? [];
  const plan = cur.length ? Object.fromEntries(Object.entries(countsOf(cur)).filter(([k]) => kit.rows.some((r) => r.key === k))) : {};
  const now: Use[] = cur.map((i) => ({ src: i.src, mode: i.mode, a: i.a, b: segOf(kit.rows, i)?.b ?? i.a, who: "", mine: true, day: "" }));
  return {
    sty,
    lay: pickLay(kit, sty, old.lay),
    top: canTop(sty) ? (pickOne(["", "A", "B", "F"] as const) ?? "") : "",
    cov: { i: pickCover(kit, old.cov.i), pal: (old.cov.pal + 1 + Math.floor(Math.random() * (COVER_COLORS.length - 1))) % COVER_COLORS.length, ...coverWords(ex, kind, city) },
    vers: pickAll(kit.rows, Object.keys(plan).length ? plan : planOf(kit.rows, kind), [...kit.uses, ...now]),
    v: 0,
    ed: {},
    tset: old.tset + 1,
  };
}
