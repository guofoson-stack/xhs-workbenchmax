/** 次图的样式、排版、顶部和首图款式。前后端共用，不能引用服务端模块 */

export type Sty = "M1" | "M2" | "M3" | "M4" | "M5" | "M6" | "H1" | "H2" | "H4" | "H5" | "H6" | "T1" | "T2" | "T3";
export type Lay = "A" | "B" | "C" | "D";
/** 顶部：只有平1、平2、平5、平6 能换 */
export type Top = "" | "A" | "B" | "F";
/** 一张图放什么：F 知识点，S 速记，Q 题目 */
export type Mode = "F" | "S" | "Q";

export const STY: { group: string; list: [Sty, string, string][] }[] = [
  { group: "备忘录", list: [["M1", "备1", "红字标题"], ["M2", "备2", "黄荧光"], ["M3", "备3", "红圈波浪线"], ["M4", "备4", "红底白字"], ["M5", "备5", "深色"], ["M6", "备6", "楷体"]] },
  { group: "平板笔记", list: [["H1", "平1", "横线纸"], ["H2", "平2", "讲义批注"], ["H4", "平4", "白纸"], ["H5", "平5", "方格纸"], ["H6", "平6", "贴截图"]] },
  { group: "地标风景", list: [["T1", "景1", "标题在风景上"], ["T2", "景2", "标题在风景下"], ["T3", "景3", "红色标题带"]] },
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
];
export const layName = (k: string) => LAY.find((l) => l[0] === k)?.[1] ?? "";
export const TOPS: [Top, string][] = [
  ["", "顶1 小笔栏"],
  ["A", "顶2 一行蓝色栏"],
  ["B", "顶3 浅色页签"],
  ["F", "顶4 完整界面"],
];
export const canTop = (s: string) => /^H[1256]$/.test(s);
export const needPhoto = (s: string) => s.startsWith("T");
/** 首图款式，顺序和 public/yati/covers.js 里的一样 */
export const COVERS = ["大字留白", "便利贴", "红笔批卷", "横格本", "夜间备忘录", "撞色对半", "大数字", "日历页", "聊天气泡", "荧光条", "黑板", "文件夹", "头条", "打勾清单", "快乐手帐"];
export const COVER_COLORS: [string, string][] = [["粉", "#FFBFD3"], ["蓝", "#9CCDF5"], ["黄", "#FFE27A"], ["绿", "#A6DBB3"], ["白", "#FFFFFF"], ["黑", "#17181C"]];

export const IMG_W = 1242;
export const IMG_H = 1656;
/** 小红书一篇最多 18 张图，首图占 1 张 */
export const MAX_IMGS = 17;

/** 写什么：公基、行测、时政各几张 */
export const KINDS = {
  重点笔记: { text: "公基和行测为主，带两张时政", plan: { 公基: 2, 行测: 2, S: 1, Q: 1 } },
  时政: { text: "速记和题目各一半", plan: { 公基: 0, 行测: 0, S: 3, Q: 2 } },
  行测: { text: "判断、言语、数量、资料分析", plan: { 公基: 0, 行测: 5, S: 0, Q: 0 } },
} as const;
export type KindName = keyof typeof KINDS;
export const isKind = (v: unknown): v is KindName => typeof v === "string" && Object.hasOwn(KINDS, v);
