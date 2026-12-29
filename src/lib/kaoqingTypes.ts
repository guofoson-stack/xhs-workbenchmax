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
  change: string;
  updated: string;
  /** 是哪份档案的补充材料 */
  part: string;
  body: string;
}
export type KqItem = Omit<KqDoc, "body"> & { hit: string };
export interface KqState {
  at: string;
  err: string;
  ready: boolean;
  busy: boolean;
}
