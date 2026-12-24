import { api } from "@/lib/api";
import type { SourceDetail } from "@/lib/sourceTypes";
import { paperLines, type Kept } from "./again";

export { paperLines };
import { renew } from "./renew";

/**
 * 在素材库里传的真题、押题卷，早先是按普通笔记收的：题目在前、答案在后，出图时各出各的。
 * 这里用存着的文字把它认成一份卷子，题目和答案配到一起，不用再传文件
 */
export type PaperKind = "yt" | "zt";
interface Q {
  skip: string;
}
interface Tools {
  parsePaper(l: string[]): { title: string; qs: Q[] };
  readKind(name: string, l: string[]): { kind: string };
  PIC: string;
}
const flow = <T>(f: string) => import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `/flow/${f}`) as Promise<T>;

export const kindOf = (name: string, lines: string[]): PaperKind => (/真题|回忆/.test(name + lines.slice(0, 6).join("")) ? "zt" : "yt");

/** 是一份带答案的卷子就读出来，不是就给空的 */
export async function asPaper(name: string, pieces: Pick<Kept, "t" | "body" | "off">[]) {
  const [{ parsePaper, readKind, PIC }] = await Promise.all([flow<Tools>("yati/paper.js"), flow("kind.js")]);
  const { Reader } = globalThis as unknown as { Reader: { guess(l: string[]): { k: string; sure: boolean } } };
  const lines = paperLines(pieces, PIC);
  // 看是不是卷子时不看图存在哪
  const bare = lines.map((l) => (l.startsWith(PIC) ? PIC : l));
  const g = Reader.guess(bare);
  if (g.k !== "押题卷" || !g.sure || readKind(name, bare).kind !== "full") return null;
  const { qs } = parsePaper(lines);
  return { kind: kindOf(name, lines), qs, good: qs.filter((q) => !q.skip).length };
}

/** 从文件名认是哪个考试的：重着的字最多的那个，分不出来就不猜 */
export function examIn(name: string, exams: { id: string; name: string }[]) {
  const bare = (s: string) => s.replace(/\d+|[年度第]|公开|招聘|招录|考试|笔试|历年|真题|押题|模拟|回忆|试卷|事业单位|公务员|[^\u4e00-\u9fff]/g, "");
  const at = bare(name);
  const same = (e: string) => {
    let n = 0;
    for (let i = 0; i < e.length; i++) while (at.includes(e.slice(i, i + n + 1)) && i + n < e.length) n++;
    return n;
  };
  const [a, b] = exams.map((e) => ({ id: e.id, n: same(bare(e.name)) })).sort((x, y) => y.n - x.n);
  return a && a.n >= 3 && a.n > (b?.n ?? 0) ? a.id : "";
}

export type Turned = { id: string; kind: PaperKind; all: number; good: number; existed?: boolean } | "no" | "exam";
/** 把一份资料收成卷子。exam 是人选的考试；here 是正在做哪个考试，资料没写归哪个时用它。
    不是卷子给 no，认不出是哪个考试的给 exam */
export async function toPaper(id: string, ask: { exam?: string; here?: string; kind?: PaperKind; exams?: { id: string; name: string }[]; sure?: boolean } = {}): Promise<Turned> {
  const { source: s, pieces } = await api<SourceDetail>(`/api/sources/${id}`);
  // sure：传的时候已经认出是卷子了，不用再粗看一遍像不像
  if (!s.maybe && !ask.sure) return "no";
  const p = await asPaper(s.name, pieces);
  if (!p) {
    await api(`/api/sources/${id}`, { method: "PATCH", json: { paper: false } });
    return "no";
  }
  const exam_id = ask.exam || s.exam_id || ask.here || examIn(s.name, ask.exams ?? []);
  if (!exam_id) return "exam";
  const kind = ask.kind ?? p.kind;
  const r = await api<{ id: string; existed?: boolean }>("/api/wb/papers", { json: { title: s.name, kind, exam_id, qs: p.qs, from: id } });
  return { id: r.id, kind, all: p.qs.length, good: p.good, existed: !!r.existed };
}

/** 以前收进来的卷子照现在的读法重新读一遍（带材料的题以前读不了）。还是原来那份卷子，批注和用过的题都在。回的是现在能用几道 */
export async function reread(from: string, p: { title: string; kind: PaperKind; exam_id: string | null }) {
  const { source: s, pieces } = await api<SourceDetail>(`/api/sources/${from}`);
  const r = await asPaper(s.name, pieces);
  if (!r || !p.exam_id) return null;
  await api("/api/wb/papers", { json: { title: p.title, kind: p.kind, exam_id: p.exam_id, qs: r.qs, from } });
  return r.good;
}

/** 旧读法读的先换成新读法；像卷子的再收成卷子 */
export async function freshen(id: string, say: (s: string) => void, ask?: Parameters<typeof toPaper>[1]): Promise<{ id: string; paper: Turned }> {
  const r = await renew(id, say);
  say("正在看是不是一份卷子");
  return { id: r.id, paper: await toPaper(r.id, ask) };
}
