import type { Box, Fill } from "@/lib/reader/scan";
import type { Kind, Piece, Quiz, Shot } from "@/lib/reader/blocks";

/** 内容库的类型（前后端共用，不能引用服务端模块） */

/** 读法改好一次就加 1。以前读的资料会提示重新读，同一个文件再传一次也会自动换成新的 */
export const READER = 4;

export type SourceStatus = "check" | "ok";
export const STATUS = { check: { text: "要核对", tone: "t2" }, ok: { text: "可以用", tone: "t4" } } as const;
/** pw、ph 是截下来那张图真正的宽高（像素）。截图会去掉四周的白边，所以和 x0 到 x1 那个框的比例不一定一样 */
export type PieceImage = Shot & { path?: string; pw?: number; ph?: number };
export type PieceBody = Pick<Piece, "s" | "lab" | "g" | "w" | "q" | "box" | "cap"> & { im?: PieceImage[] };

export interface Source {
  id: string;
  name: string;
  format: string;
  kind: "note" | "quiz";
  pages: number;
  status: SourceStatus;
  total: number;
  /** 没放进内容里的字，正常是空的 */
  missing: string;
  /** 一个字都读不到的页 */
  blank: number[];
  /** 整页看图认出来的页 */
  ocr: number[];
  who: string | null;
  created_at: string;
  checker: string | null;
  checked_at: string | null;
  /** 大约能出几张图 */
  cards: number;
  /** 已经做进笔记几张 */
  used: number;
  /** 要留意的有几段 */
  warns: number;
  can_delete: boolean;
  /** 叫什么：公基、行测、企业文化…… */
  label: string;
  /** 只给哪个考试用，空着是类目通用 */
  exam_id: string;
  exam: string;
  /** 类目通用的资料给哪几个类目用。空的是所有类目通用 */
  cats: string[];
  /** 旧读法读的，换成新读法会更准 */
  stale: boolean;
  /** 像一份真题或押题卷，但是按普通资料收的 */
  maybe: boolean;
  /** 留着的原文件，能直接重新读 */
  file: string;
}

export interface PieceRow {
  n: number;
  page: number;
  t: Kind;
  body: PieceBody;
  edited: boolean;
  off: boolean;
  warn: string | null;
}
export interface SourcePage {
  page: number;
  path: string;
  w: number;
  h: number;
}
export interface SourceDetail {
  source: Source;
  pages: SourcePage[];
  pieces: PieceRow[];
}

/** 能互相换的几种：标题和正文 */
export const TEXT_KINDS = { h0: "总标题", h1: "大标题", h2: "中标题", h3: "小标题", p: "正文" } as const;
export const KIND_LABEL: Record<Kind, string> = { ...TEXT_KINDS, ex: "练习", tip: "提示", tb: "表格", img: "图", q: "题" };

export type { Box, Fill, Kind, Piece, Quiz };
