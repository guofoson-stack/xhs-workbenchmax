"use client";
import type { Turned } from "@/lib/reader/paper";
import type { DrawnRow, RowAsk } from "@/lib/draw/row";
import type * as ManDraw from "@/lib/draw/man";
import type { Extra } from "@/lib/draw/stage";
import type { Kit, NoteFull, Row, Spec, UseSet } from "@/lib/factoryTypes";
import type { EditKind } from "@/components/wb/edit";
import type { PieceRow } from "@/lib/sourceTypes";
import type { Word } from "@/lib/reader/word";

/** 前 7 步在 public/flow/ 里（和原型是同一套代码），放在一个框里跑。这里是两边说话的约定 */

/** 框里能叫的 */
export interface Bridge {
  note(): NoteFull | null;
  kit(): Kit;
  lane(): string;
  /** 照考试名认类目，认不出是空 */
  cat(name: string): string;
  api(url: string, opts?: { method?: string; json?: unknown; form?: FormData }): Promise<unknown>;
  url(path: string): string;
  /** 排一张知识点 */
  draw(row: Row, o: RowAsk): Promise<DrawnRow>;
  /** 文字稿：资料整理成一块一块的文字，再照着排图 */
  man: typeof ManDraw & { pieces(row: Pick<Row, "src" | "rev">): Promise<PieceRow[]> };
  save(spec: Spec, uses?: UseSet): void;
  /** 重新拿一遍资料、考试、照片 */
  reload(): Promise<void>;
  go(step: number): void;
  create(exam: string): Promise<void>;
  exam(id: string): Promise<void>;
  putImage(data: string): Promise<string>;
  readWord(f: File): Promise<Word>;
  saveWord(w: Word, name: string, more: Record<string, unknown>): Promise<{ id: string; existed: boolean; again?: boolean; kept?: boolean }>;
  savePdf(f: File, name: string, say: (t: string) => void, more: Record<string, unknown>): Promise<{ id: string; existed: boolean; again?: boolean; kept?: boolean }>;
  /** 一份带答案的卷子：先和知识点一样存进内容库（题里的图才留得住），再收成这个考试的卷子。fresh 是这次新存的 */
  savePaper(f: File | Word, name: string, say: (t: string) => void, kind: "yt" | "zt"): Promise<{ src: string; fresh: boolean; paper: Turned }>;
  /** 以前传的资料换成新读法，像卷子的收成卷子，不用再传文件 */
  renew(id: string, say: (t: string) => void): Promise<{ id: string; paper: Turned }>;
  /** 一份 PDF 读成一行行的文字，看是哪类资料、认卷子用。读法和收进内容库是同一套 */
  pdfLines(f: File, say: (t: string) => void): Promise<string[]>;
  download(i: number): Promise<void>;
  /** 改名字、删除：弹窗由外面的页面出 */
  edit(kind: EditKind, id: string): void;
  del(kind: "exam" | "src" | "paper", id: string, name: string, done?: () => void): void;
  /** 正在读文件，关网页要拦一下 */
  busy(on: boolean): void;
  size(): void;
  ready(f: FlowApi): void;
}
/** 体检页（public/flow/check.html）的框：只排图、不存东西，所以只给这几样 */
export type CheckBridge = Pick<Bridge, "kit" | "api" | "url" | "draw"> & { styles: [string, string][]; papers: [string, string][] };
/** 外面能叫的 */
export interface FlowApi {
  show(step: number): number;
  /** 还差什么：[说明, 第几步, 第几张] */
  problems(): [string, number, number][];
  /** 下载前自己查出来的毛病，只提醒、不拦着：[说明, 第几张] */
  warns(): Promise<[string, number][]>;
  saveNow(): void;
  settled(): Promise<void>;
  refresh(): void;
  count(): number;
  html(i: number): Promise<string>;
  extra(): Promise<Extra>;
  sig(): string;
  busy(): number;
}
declare global {
  interface HTMLIFrameElement {
    /** 挂在框自己身上，不放在 window 上：离开的页面还留着，几篇会同时在，放一起会接错 */
    __flow?: Bridge | CheckBridge;
  }
}
