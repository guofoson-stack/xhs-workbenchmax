import { examIn } from "./paper";

/** 在素材库里传资料时，猜这份叫什么、给谁用。和做笔记时传是同一个思路：先看文件名，再看内容；认不准就照实说，让人选 */
export interface Guess {
  /** 叫什么：公基、行测、企业文化……没认出来是空的 */
  label: string;
  /** 只给哪个考试用，空着是所有考试通用 */
  exam_id: string;
  /** 两样都有把握 */
  sure: boolean;
}
/** 哪个考试都能用的三类 */
const COMMON = ["公基", "行测", "时政"];
/** 文件名里常见的叫法 */
const NAMES: [RegExp, string][] = [
  [/企业文化/, "企业文化"],
  [/本地时政/, "本地时政"],
  [/省情/, "省情"],
  [/市情/, "市情"],
  [/区情|县情/, "区情"],
  [/公共基础|公基|法律|常识/, "公基"],
  [/行测|言语|判断推理|数量关系|资料分析/, "行测"],
  [/时政/, "时政"],
];
const flow = (f: string) => import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `/flow/${f}`) as Promise<unknown>;

export async function guessSource(name: string, lines: string[], exams: { id: string; name: string }[], labels: string[]): Promise<Guess> {
  await flow("kind.js");
  const { Reader } = globalThis as unknown as { Reader: { guess(l: string[]): { k: string; sure: boolean } } };
  // 库里已经有的叫法优先（长的先认），再看常见的
  const had = [...new Set(labels)].filter((l) => l && l !== "其他").sort((a, b) => b.length - a.length).find((l) => name.includes(l));
  const g = Reader.guess(lines);
  const head = lines.slice(0, 6).join("");
  const byText = !g.sure ? "" : g.k === "省情市情" ? (/省情/.test(name + head) ? "省情" : "市情") : COMMON.includes(g.k) ? g.k : "";
  const label = had ?? NAMES.find(([re]) => re.test(name))?.[1] ?? byText;
  // 公基、行测、时政默认所有考试通用；别的（企业文化、省情这类）只给一个考试，看文件名和开头几行像哪个
  const exam_id = COMMON.includes(label) ? "" : examIn(name, exams) || examIn(head, exams);
  return { label, exam_id, sure: !!label && (COMMON.includes(label) || !!exam_id) };
}
