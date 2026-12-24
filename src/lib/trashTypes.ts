export type TrashKind = "note" | "exam" | "src" | "paper" | "photo" | "hit";
export const KINDS: Record<TrashKind, string> = { note: "笔记", exam: "考试", src: "资料", paper: "卷子", photo: "地标照片", hit: "对标" };
export interface TrashRow {
  id: string;
  kind: TrashKind;
  name: string;
  who: string;
  at: string;
  /** 还能留几天 */
  left: number;
}
