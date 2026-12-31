import type { Man, ManBlock, ManQuiz, ManSec, ManSub } from "@/lib/factoryTypes";
import type { PieceImage } from "@/lib/sourceTypes";

/** 前端传来的文字稿：只留认得的字段，长短、个数设个上限 */
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown, n: number) => (Array.isArray(v) ? v.slice(0, n) : []);
const str = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
const int = (v: unknown, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.trunc(Number(v)) || 0));
const TEXT = 20000;
const SRC = /^[\w-]{1,40}$/;

const grid = (v: unknown) => arr(v, 1000).map((r) => arr(r, 30).map((c) => (c === null ? null : str(c, TEXT))));
const pics = (v: unknown): PieceImage[] =>
  arr(v, 60).map((x) => {
    const m = obj(x);
    const n = (k: string) => (Number.isFinite(Number(m[k])) ? Number(m[k]) : 0);
    const path = str(m.path, 300);
    return { x0: n("x0"), y0: n("y0"), x1: n("x1"), y1: n("y1"), page: int(m.page, 0, 1e5), ...(path && !path.includes("..") && { path }), ...(m.pw ? { pw: n("pw"), ph: n("ph") } : {}) };
  });
const parts = (b: Record<string, unknown>) => ({ ...(b.im ? { im: pics(b.im) } : {}), ...(b.g ? { g: grid(b.g), w: arr(b.w, 30).map((x) => Number(x) || 0) } : {}), ...(b.cap ? { cap: 1 as const } : {}) });
const subs = (v: unknown): ManSub[] =>
  arr(v, 40).map((x) => {
    const b = obj(x);
    return { t: b.t === "img" || b.t === "tb" ? b.t : "p", s: str(b.s, TEXT), ...parts(b) };
  });
const quiz = (v: unknown): ManQuiz => {
  const q = obj(v);
  return {
    o: arr(q.o, 8).map((x) => str(x, TEXT)),
    a: str(q.a, 8).replace(/[^A-H]/g, ""),
    e: str(q.e, TEXT),
    x: str(q.x, TEXT),
    ...(q.no ? { no: str(String(q.no), 6) } : {}),
    ...(q.mid ? { mid: subs(q.mid) } : {}),
    ...(q.end ? { end: subs(q.end) } : {}),
    ...(q.eim ? { eim: pics(q.eim) } : {}),
  };
};
const KIND = ["h1", "h2", "h3", "ex", "p", "tip", "tb", "img", "q"];
const block = (v: unknown): ManBlock | null => {
  const b = obj(v);
  if (!KIND.includes(String(b.t))) return null;
  const og = arr(b.og, 2).map((x) => int(x, 0, 1e6));
  return {
    i: int(b.i, 1, 1e7),
    t: b.t as ManBlock["t"],
    s: str(b.s, TEXT),
    ...(b.lab ? { lab: str(b.lab, 20) } : {}),
    ...parts(b),
    ...(b.t === "q" ? { q: quiz(b.q) } : {}),
    ...(og.length === 2 ? { og: og as [number, number] } : {}),
    ...(b.pg ? { pg: int(b.pg, 0, 1e5) } : {}),
    ...(b.gp != null ? { gp: int(b.gp, 0, 1e6) } : {}),
    ...(b.an ? { an: 1 as const } : {}),
    ...(b.ra ? { ra: str(b.ra, 8) } : {}),
    ...(b.cut ? { cut: 1 as const } : {}),
    ...(b.was ? { was: { s: str(obj(b.was).s, TEXT), ...(obj(b.was).g ? { g: grid(obj(b.was).g) } : {}) } } : {}),
    ...(b.warn ? { warn: str(b.warn, 200) } : {}),
    ...(b.ok ? { ok: 1 as const } : {}),
  };
};
const map = <T,>(v: unknown, f: (x: unknown) => T) => Object.fromEntries(Object.entries(obj(v)).slice(0, 200).map(([k, x]) => [k.slice(0, 80), f(x)]));

export function cleanMan(v: unknown): Man | undefined {
  const m = obj(v);
  if (m.v !== 1) return undefined;
  const secs = arr(m.secs, 400).map((x): ManSec => {
    const s = obj(x);
    return { i: str(s.i, 20), src: SRC.test(String(s.src)) ? String(s.src) : "", ty: str(s.ty, 20), nm: str(s.nm, 80), ex: int(s.ex, 0, 3) as ManSec["ex"], bl: arr(s.bl, 3000).map(block).filter((b) => b !== null) };
  });
  return {
    v: 1,
    seq: int(m.seq, 0, 1e7),
    secs,
    den: m.den === "m" || m.den === "c" ? m.den : "",
    num: m.num === "page" || m.num === "keep" ? m.num : "",
    ti: map(m.ti, (x) => str(x, 40)),
    want: map(m.want, (x) => int(x, 0, 17)),
    cfg: map(m.cfg, (x) => str(x, 4000)),
    ...(m.back ? { back: map(m.back, (x) => arr(x, 300).map(block).filter((b) => b !== null)) } : {}),
    ...(m.seen ? { seen: map(m.seen, (x) => arr(x, 3000).map((r): [number, number] => [int(arr(r, 2)[0], 0, 1e6), int(arr(r, 2)[1], 0, 1e6)])) } : {}),
  };
}
