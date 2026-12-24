import type { KindName } from "@/lib/draw/meta";

/** 不用 AI 也能出的标题和正文初稿：只说图里有什么，不写成绩、不写押中 */

const T: Record<KindName, ((e: string) => string)[]> = {
  重点笔记: [
    (e) => `${e}，考前背这些`,
    (e) => `${e}重点笔记整理好了`,
    (e) => `考${e}，先背这几页`,
    (e) => `${e}公基行测都在这`,
    (e) => `${e}笔记，红字先背`,
    (e) => `备考${e}看这一篇`,
    (e) => `${e}考前翻这几页`,
    (e) => `${e}公基行测时政`,
    (e) => `${e}高频考点整理`,
  ],
  时政: [
    (e) => `${e}时政速记`,
    (e) => `${e}时政，按月背`,
    (e) => `考${e}，时政看这里`,
    (e) => `${e}时政整理好了`,
    (e) => `${e}考前时政速记`,
    (e) => `${e}时政，红字先背`,
  ],
  行测: [
    (e) => `${e}行测考点整理`,
    (e) => `考${e}，行测先看这些`,
    (e) => `${e}行测，按考点背`,
    (e) => `${e}行测笔记来了`,
    (e) => `${e}行测方法都在这`,
    (e) => `${e}行测重点几页纸`,
  ],
  押题卷: [
    (e) => `${e}卷子，带批注`,
    (e) => `${e}练习题整理好了`,
    (e) => `考${e}，先做这几页`,
    (e) => `${e}刷题，附答案`,
    (e) => `${e}考前练这几页`,
    (e) => `${e}题目和解析都在`,
  ],
};
const fits = (t: string) => [...t].length <= 20;
/** 一批三个，换一批就往后取。考试名太长的，只留放得下的 */
export function draftTitles(ex: string, kind: KindName, set: number): string[] {
  const l = T[kind].map((f) => f(ex)).filter(fits);
  const all = l.length ? l : [ex.slice(0, 20)];
  const s = (set * 3) % all.length;
  return [...new Set([0, 1, 2].map((i) => all[(s + i) % all.length]))];
}
export function draftBody(ex: string, kind: KindName, imgs: number, set = 0): string {
  const head = {
    重点笔记: `整理了${ex}的重点笔记，公基、行测、时政都有。`,
    时政: `整理了${ex}会用到的时政，按月份倒着排。`,
    行测: `整理了${ex}行测的考点和做题方法。`,
    押题卷: `整理了${ex}的练习题，答案写在图里。`,
  }[kind];
  const mid = {
    重点笔记: ["公基先看红字和提示，都是容易混的地方。", "行测按考点排，例题下面有解析。", "时政按月份倒着排，先背最近的。"],
    时政: ["红字是要记的词，先背最近两个月。", "后面几张是选择题，背完可以自己测一遍。"],
    行测: ["一个考点一块，先看方法再看例题。", "例题下面有解析，做错的多看两遍。"],
    押题卷: ["先遮住答案自己做一遍，再对答案。", "做错的圈出来，考前再看一次。"],
  }[kind];
  const end = [`一共 ${imgs} 张，建议先收藏，考前再过一遍。`, `一共 ${imgs} 张，存下来，有空就翻一翻。`, `一共 ${imgs} 张，可以打印出来背。`][set % 3];
  return `${head}\n\n${mid.join("\n")}\n\n${end}`;
}
export const draftTags = (ex: string, kind: KindName) => [ex.replace(/^\d{2,4}年?/, ""), "事业单位考试", ...(kind === "时政" ? ["时政", "时政热点"] : kind === "行测" ? ["行测", "行测技巧"] : kind === "押题卷" ? ["刷题", "备考练习"] : ["公基", "行测", "时政"])].filter((x, i, l) => x && l.indexOf(x) === i);
/** 正文里“一共几张”跟着图数走 */
export const fixCount = (body: string, imgs: number) => body.replace(/一共 ?\d+ ?张/, `一共 ${imgs} 张`);
