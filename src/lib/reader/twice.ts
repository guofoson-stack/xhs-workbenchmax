import { plain, squeeze, type Piece } from "./blocks";
import type { Box, Char, Scan } from "./scan";

/**
 * 同一份 PDF 用两种读法各读一遍，互相对照。
 * 第一种（blocks.ts）看每个字印在纸上哪个位置，从左到右、从上到下拼成句子；第二种照文件里存字的先后顺序直接念。
 * 两种读出来一样，基本不会错；不一样的，多半是括号、公式、分栏的地方拼错了顺序，要人看一眼。
 */

/** 只比字和括号。空格、点、引号这些两种读法本来就常常不一样，不算 */
const core = (s: string) => squeeze(s).normalize("NFKC").replace(/[^\p{L}\p{N}()《》【】%+\-=<>×÷]/gu, "");

const inside = (x: number, y: number, b: Box, m: number) => x > b.x0 - m && x < b.x1 + m && y > b.y0 - m && y < b.y1 + m;

/** b 去掉一些字以后就是 a：先后一样，只是多了字（题里挖空的词、另外存成小图的公式） */
const within = (a: string, b: string) => {
  let i = 0;
  for (let j = 0; j < b.length && i < a.length; j++) if (a[i] === b[j]) i++;
  return i === a.length;
};

/**
 * 同一行里的字，在文件里是不是连着存的。
 * 整行整行存得有先有后没关系，位置那一种读法不会错；一行里的字分在文件的几处（中间隔着这一段别的行），才可能是把两栏拼成了一句
 */
function broken(cs: Char[]) {
  const l = cs.map((c, i) => ({ c, i })).filter((x) => core(x.c.c));
  const rows: (typeof l)[] = [];
  for (const x of [...l].sort((a, b) => a.c.y - b.c.y)) {
    const r = rows.at(-1);
    if (r && Math.abs(r[0].c.y - x.c.y) < x.c.size * 0.5) r.push(x);
    else rows.push([x]);
  }
  const rowOf = new Map(rows.flatMap((r, k) => r.map((x) => [x.i, k] as const)));
  const order = l.map((x) => x.i);
  const seat = new Map(order.map((i, k) => [i, k]));
  return rows.some((r, k) => {
    const runs: number[] = [];
    r.sort((a, b) => a.c.x - b.c.x).forEach((x, n) => {
      const last = n ? seat.get(r[n - 1].i)! : -9;
      const now = seat.get(x.i)!;
      const jump = n > 0 && (now < last || order.slice(last + 1, now).some((i) => rowOf.get(i) !== k));
      if (!n || jump) runs.push(1);
      else runs[runs.length - 1]++;
    });
    return runs.filter((n) => n > 2).length > 1;
  });
}

/** 两种读法对不上的那几段。题目和表格是一句一句、一格一格比，在文件里应该是连着的；跨页的分成两截找 */
export function twice(pages: Scan[], pieces: Piece[]): Piece[] {
  const flow = pages.map((p) => core(p.chars.map((c) => c.c).join("")));
  const has = (x: string, n: number) => {
    const near = [flow[n], flow[n + 1] ?? "", flow[n + 2] ?? ""];
    if (near.some((f) => f.includes(x))) return true;
    for (let k = 1; k < x.length; k++) for (const m of [0, 1]) if (near[m].includes(x.slice(0, k)) && near[m + 1].includes(x.slice(k))) return true;
    return false;
  };
  return pieces.filter((p) => {
    const s = pages[p.page - 1];
    if (p.off || p.t === "img" || !p.box || !s || s.bad || s.seen?.length) return false;
    if (p.q || p.g) {
      const l = p.q ? [p.q.s, ...p.q.o] : p.g!.flat().map((c) => c ?? "");
      return l.some((x) => {
        const t = /\[i\d+\]/.test(x) ? "" : core(plain(x));
        return t.length > 3 && !has(t, p.page - 1);
      });
    }
    const a = core(plain((p.lab ?? "") + p.s));
    if (a.length < 6) return false;
    const cs = s.chars.filter((c) => c.sure == null && inside((c.x + c.x1) / 2, c.y - c.size * 0.35, p.box, 1));
    const b = core(cs.map((c) => c.c).join(""));
    return a !== b && !within(a, b) && !within(b, a) && broken(cs);
  });
}
