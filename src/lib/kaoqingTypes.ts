export interface KqDoc {
  id: string;
  name: string;
  region: string;
  type: string;
  /** 笔试日期，没定就空着，说明写在 note 里 */
  date: string;
  note: string;
  what: string;
  form: string;
  /** 题型表，一套卷一张。没查清楚的考试没有 */
  paper: { title: string; rows: string[][] }[];
  change: string;
  /** 第一次录入的日期 */
  added: string;
  updated: string;
  /** 笔试日期改过：原来是哪天（空着是原来没定）、哪天改的 */
  was: { date: string; at: string } | null;
  /** 是哪份档案的补充材料 */
  part: string;
  body: string;
}
export type KqItem = Omit<KqDoc, "body"> & { hit: string };
export interface KqStat {
  total: number;
  /** 今天录入的 */
  added: Ref[];
  /** 以前录入、今天更新的 */
  updated: Ref[];
  month: number;
  week: number;
  next30: number;
  /** 今天没有录入时，最近一次是哪天 */
  last: string;
  /** 最近那天录入的 */
  recent: Ref[];
}
type Ref = { id: string; name: string };
export interface KqState {
  at: string;
  err: string;
  ready: boolean;
  busy: boolean;
}
