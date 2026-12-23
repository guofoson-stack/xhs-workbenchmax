import type { KindName, Lay, Mode, Sty, Top } from "@/lib/draw/meta";
import type { Check, TicketStatus } from "@/lib/ticketTypes";

/** 组装台前后端共用的类型 */

export const LANES = ["待做", "制作中", "待审核", "待发布", "已发布"] as const;
export const STEPS = ["新建笔记", "找对标", "定首图", "选样式", "选内容", "选排版", "看成品", "标题正文", "审核发布"] as const;
export type Subject = "公基" | "行测" | "时政" | "其他";
export const SUBJECTS: Subject[] = ["公基", "行测", "时政", "其他"];

/** 一张次图：从哪份资料的第几段开始排 */
export interface Img {
  id: string;
  src: string;
  mode: Mode;
  a: number;
}
export interface CoverSpec2 {
  /** 第几款、第几种颜色 */
  i: number;
  pal: number;
  big: string;
  small: string;
  /** 自己传的图 */
  own?: string;
}
export interface Spec {
  sty: Sty;
  lay: Lay;
  top: Top;
  cov: CoverSpec2;
  vers: Img[][];
  v: number;
  /** 改过的字：图的编号 → 段落 → 新的文字 */
  ed: Record<string, Record<string, string>>;
  /** 标题换到第几批 */
  tset: number;
}
/** 哪几段被用过：a 到 b */
export interface Use {
  src: string;
  mode: Mode;
  a: number;
  b: number;
  who: string;
  mine: boolean;
  day: string;
}
export interface Seg {
  a: number;
  b: number;
  title: string;
}
/** 资料里能放进图的一类：一份笔记是一行，一份题有速记和题目两行 */
export interface Row {
  key: string;
  src: string;
  mode: Mode;
  name: string;
  from: string;
  /** 印在图上的标题 */
  short: string;
  subject: Subject;
  /** 资料改过就会变，用来判断要不要重排 */
  rev: string;
  segs: Seg[];
}
export interface Photo {
  id: string;
  city: string;
  path: string;
  y: number;
}
export interface Hit {
  id: string;
  title: string;
  kind: string;
  likes: number;
  collects: number;
  comments: number;
  day: string;
  url: string | null;
  cover: string | null;
  how: string[];
  /** 够不够当对标 */
  fit: boolean;
  /** 等管理员看 */
  wait: boolean;
  can_delete: boolean;
}
export interface ExamRow {
  id: string;
  name: string;
  short: string;
  city: string;
  /** 笔试哪天，没录是空的 */
  date: string;
  photos: number;
  facts: string[];
  /** 联网查过没有 */
  checked: boolean;
  can_delete: boolean;
}
/** 做一篇要用到的零件 */
export interface Kit {
  rows: Row[];
  uses: Use[];
  /** 今天谁用过哪种样式、哪种搭配、哪款首图 */
  today: { sty: string | null; lay: string | null; cov: number | null; who: string; mine: boolean; id: string }[];
  photos: Photo[];
  exams: { id: string; name: string; short: string; city: string }[];
  hits: Hit[];
  people: { id: string; name: string }[];
  accounts: string[];
  off: string[];
  /** 样式平均收藏 */
  avg: Record<string, number>;
  set: { type: "PNG" | "JPG"; quality: "高" | "标准"; day: number; ai: boolean; gap: number };
  me: { id: string; name: string; admin: boolean };
}
export interface NoteCard {
  id: string;
  exam: string;
  who: string | null;
  mine: boolean;
  st: number;
  at: string;
  sty: string | null;
  lay: string | null;
  cover: string | null;
  thumb: string | null;
  count: number;
  back: string | null;
  title: string | null;
  late: boolean;
  /** 缺哪个城市的地标照片 */
  lack: string | null;
}
export interface NoteFull extends NoteCard {
  exam_id: string | null;
  /** 印在图上的考试名 */
  ex: string;
  city: string;
  owner_id: string | null;
  account: string;
  due: string;
  kind: KindName;
  note_id: string | null;
  spec: Spec;
  titles: string[];
  body: string;
  tags: string[];
  link: string;
  status: TicketStatus;
  /** 提交时存下来的图：第一张是首图 */
  images: string[];
  can_edit: boolean;
  can_review: boolean;
  checks: Check[];
}
