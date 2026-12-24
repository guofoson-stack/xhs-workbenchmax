import { api } from "@/lib/api";
import type { SourceDetail } from "@/lib/sourceTypes";
import { rowsOf, type Kept } from "./again";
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

/** 存着的一段段还原成卷子的一行行。有图的地方留个记号，那道题就不会缺着图拿去用 */
export const paperLines = (pieces: Pick<Kept, "t" | "body" | "off">[], pic: string) =>
  pieces.flatMap((p) =>
    p.off ? [] : p.t === "img" ? [pic] : rowsOf(p).map((r) => r.replace(/\[i\d+\]/g, pic).replace(/\[(?:\/|[kgaw][du]?|[du])\]/g, ""))
        // 早先会把两道题的答案接成一段
        .flatMap((r) => r.split(/(?<=[。】）])(?=\d{1,3}\s*[.．、]\s*【(?:参考|正确)?答案】)/))
        .map((r) => r.trim()),
  ).filter(Boolean);

export const kindOf = (name: string, lines: string[]): PaperKind => (/真题|回忆/.test(name + lines.slice(0, 6).join("")) ? "zt" : "yt");

/** 是一份带答案的卷子就读出来，不是就给空的 */
export async function asPaper(name: string, pieces: Pick<Kept, "t" | "body" | "off">[]) {
  const [{ parsePaper, readKind, PIC }] = await Promise.all([flow<Tools>("yati/paper.js"), flow("kind.js")]);
  const { Reader } = globalThis as unknown as { Reader: { guess(l: string[]): { k: string; sure: boolean } } };
  const lines = paperLines(pieces, PIC);
  const g = Reader.guess(lines);
  if (g.k !== "押题卷" || !g.sure || readKind(name, lines).kind !== "full") return null;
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

export type Turned = { id: string; kind: PaperKind; all: number; good: number } | "no" | "exam";
/** 把一份资料收成卷子。exam 是人选的考试；here 是正在做哪个考试，资料没写归哪个时用它。
    不是卷子给 no，认不出是哪个考试的给 exam */
export async function toPaper(id: string, ask: { exam?: string; here?: string; kind?: PaperKind; exams?: { id: string; name: string }[] } = {}): Promise<Turned> {
  const { source: s, pieces } = await api<SourceDetail>(`/api/sources/${id}`);
  if (!s.maybe) return "no";
  const p = await asPaper(s.name, pieces);
  if (!p) {
    await api(`/api/sources/${id}`, { method: "PATCH", json: { paper: false } });
    return "no";
  }
  const exam_id = ask.exam || s.exam_id || ask.here || examIn(s.name, ask.exams ?? []);
  if (!exam_id) return "exam";
  const kind = ask.kind ?? p.kind;
  const r = await api<{ id: string }>("/api/wb/papers", { json: { title: s.name, kind, exam_id, qs: p.qs, from: id } });
  return { id: r.id, kind, all: p.qs.length, good: p.good };
}

/** 旧读法读的先换成新读法；像卷子的再收成卷子 */
export async function freshen(id: string, say: (s: string) => void, ask?: Parameters<typeof toPaper>[1]): Promise<{ id: string; paper: Turned }> {
  const r = await renew(id, say);
  say("正在看是不是一份卷子");
  return { id: r.id, paper: await toPaper(r.id, ask) };
}
