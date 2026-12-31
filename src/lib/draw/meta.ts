/** 次图的样式、排版、顶部和首图款式。前后端共用，不能引用服务端模块 */

export type Sty = "M1" | "M2" | "M3" | "M4" | "M5" | "M6" | "H1" | "H2" | "H4" | "H5" | "H6" | "H7" | "T1" | "T2" | "T3";
export type Lay = "A" | "B" | "C" | "D" | "E";
/** 顶部：只有平1、平2、平5、平6 能换，平4、平7 是固定的 */
export type Top = "" | "A" | "B" | "F";
/** 一张图放什么：F 知识点，S 速记，Q 题目 */
export type Mode = "F" | "S" | "Q";

export const STY: { group: string; list: [Sty, string, string][] }[] = [
  { group: "备忘录", list: [["M1", "备1", "红字标题"], ["M2", "备2", "黄荧光"], ["M3", "备3", "红圈波浪线"], ["M4", "备4", "红底白字"], ["M5", "备5", "深色"], ["M6", "备6", "楷体"]] },
  { group: "平板笔记", list: [["H1", "平1", "横线纸"], ["H2", "平2", "讲义批注"], ["H4", "平4", "白纸"], ["H5", "平5", "方格纸"], ["H6", "平6", "贴截图"], ["H7", "平7", "彩色侧边标签"]] },
  { group: "考试特色", list: [["T1", "特1", "标题在图上"], ["T2", "特2", "标题在图下"], ["T3", "特3", "红色标题带"]] },
];
export const STYS = STY.flatMap((g) => g.list.map((s) => s[0]));
export const styNo = (k: string) => STY.flatMap((g) => g.list).find((s) => s[0] === k)?.[1] ?? "";
export const styName = (k: string) => {
  const s = STY.flatMap((g) => g.list).find((x) => x[0] === k);
  return s ? `${s[1]} ${s[2]}` : "";
};
export const LAY: [Lay, string, string][] = [
  ["A", "排1 讲义", "表格带框、提示带底色，最像原 PDF"],
  ["B", "排2 紧凑", "短句接着排，一页放得最多"],
  ["C", "排3 双栏", "左右两栏，大表格通栏"],
  ["D", "排4 左标题右正文", "左边是小标题，方便找"],
  ["E", "排5 宽松", "一栏大字，行距宽，整页的字在一个文本框里"],
];
/** 知识点的排版，或者卷子的版式 */
export const layName = (k: string) => LAY.find((l) => l[0] === k)?.[1] ?? PAPERS.find((l) => l[0] === k)?.[1] ?? "";
export const TOPS: [Top, string][] = [
  ["", "顶1 小笔栏"],
  ["A", "顶2 一行蓝色栏"],
  ["B", "顶3 浅色页签"],
  ["F", "顶4 完整界面"],
];
export const canTop = (s: string) => /^H[1256]$/.test(s);
export const needPhoto = (s: string) => s.startsWith("T");
/** 卷子的 16 种版式 */
export const PAPERS: [string, string][] = [
  ["a1", "批1 左边大字母"], ["a2", "批2 右边大字母"], ["a3", "批3 写在括号里"], ["a4", "批4 圈选项字母"], ["a5", "批5 页脚答案条"], ["a6", "批6 右侧批注栏"], ["a7", "批7 右边圈字母"], ["a8", "批8 左边打勾"],
  ["b1", "红1 题下红字解析"], ["b2", "红2 括号里写答案"], ["b3", "红3 左题右解析"], ["b4", "红4 答案集中在下面"],
  ["c1", "考1 密封线试卷"], ["c2", "考2 双栏试卷"], ["c3", "考3 右侧涂卡"], ["c4", "考4 姓名考号栏"],
];

export const IMG_W = 1242;
export const IMG_H = 1656;
/** 小红书一篇最多 18 张图，首图占 1 张 */
export const MAX_IMGS = 17;

/** 这篇主要是什么，标题和正文的初稿按它写 */
export const KINDS = ["重点笔记", "时政", "行测", "押题卷"] as const;
export type KindName = (typeof KINDS)[number];
export const isKind = (v: unknown): v is KindName => KINDS.includes(v as KindName);
/** 按各类放了几张来定 */
export function kindOf(pick: Record<string, number>): KindName {
  const sum = (ok: (k: string) => boolean) => Object.entries(pick).reduce((a, [k, v]) => a + (ok(k) ? v || 0 : 0), 0);
  const all = sum(() => true);
  const paper = sum((k) => k === "yt" || k === "zt");
  if (!all) return "重点笔记";
  if (paper * 2 > all) return "押题卷";
  if (sum((k) => k.includes("时政")) * 2 > all) return "时政";
  if (sum((k) => /行测|职测/.test(k)) * 2 > all) return "行测";
  return "重点笔记";
}

/** 文字稿的松紧三档（Guo 2026-12-30 定的数值）：fs 字号，u 行距，图按 1242 宽算 */
export type Den = "" | "m" | "c";
export const DEN: Record<Den, { name: string; fs: number; u: number }> = { "": { name: "宽松", fs: 39, u: 62 }, m: { name: "标准", fs: 34, u: 54 }, c: { name: "紧凑", fs: 29, u: 46 } };
