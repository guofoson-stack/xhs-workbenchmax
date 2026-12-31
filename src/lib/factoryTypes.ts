import type { KindName, Mode } from "@/lib/draw/meta";
import type { ExamInfo } from "@/lib/examInfo";
import type { PieceImage } from "@/lib/sourceTypes";
import type { Check, TicketStatus } from "@/lib/ticketTypes";

/** 组装台前后端共用的类型 */

export const LANES = ["待做", "制作中", "待审核", "待发布", "已发布"] as const;
export const STEPS = ["选考试", "写文案，挑一版", "图上修改", "选内容", "选版式", "出图", "修改定稿", "标题正文", "审核发布"] as const;
export type Subject = "公基" | "行测" | "时政" | "省情" | "市情" | "其他";
export const SUBJECTS: Subject[] = ["公基", "行测", "时政", "省情", "市情", "其他"];

/** 一段内容：从哪份资料的第几段开始排 */
export interface Img {
  id: string;
  src: string;
  mode: Mode;
  a: number;
}
/** 内容类型：通用的 c:名字，考试自己的 o:名字，押题卷 yt，历年真题 zt。名字是传资料的人起的 */
/**
 * 一篇笔记的做图记录，前端 public/flow 在用。
 * 图的编号：知识点是“F~资料~从第几段”，卷子是“Y~卷子~从哪道题起”，答案页是“Y~卷子~A0”。
 * 画面（sc、pgx、phx、cov）的格式见 public/flow/scene.js，主机只管存。
 */
export interface Spec {
  f: 3;
  /** 文字稿：先核对文字再出图的笔记才有。有它的时候，图的编号是“D~资料~第几段连着的 × 100 + 第几张” */
  man?: Man;
  /** 图上写的考试名，换了考试要跟着换 */
  ex: string;
  /** 做到过第几步 */
  far: number;
  /** 每一类放几张。通用资料是“c:名字”，这个考试自己的是“o:名字”，卷子是 yt、zt */
  pick: Record<string, number>;
  /** 这篇不用的那几份资料 */
  offs?: Record<string, 1>;
  /** 只要其中几章的资料：资料编号 → 第几章。没写的整份都抽 */
  chs?: Record<string, number[]>;
  /** 每份资料从哪里开始取：没写是接着上一篇，0 是从头，1 起是第几章 */
  st?: Record<string, number>;
  /** 知识点的排版，这一篇里单独给哪份资料定过：资料编号 → A 讲义、B 紧凑、C 双栏、D 左标题右正文 */
  lays?: Record<string, "A" | "B" | "C" | "D" | "E">;
  /** 没单独定过的用哪种：空是照内容挑的那种（Row.lay），B 是紧凑（有这个功能以前做的笔记，免得画面变样） */
  lay0?: string;
  /** 题目的序号：空是每张图从 1 重新编号，keep 是沿用资料里原来的序号（有这个功能以前做的笔记是 keep，免得画面变样） */
  num?: string;
  /** 每份资料用哪一种内容：q 只要选择题，k 只要考点，a 原文。没定过的看 kind0：空是自己看（题库只出选择题），a 是原文（旧笔记） */
  kinds?: Record<string, "q" | "k" | "a">;
  kind0?: string;
  /** 整篇一起改的：ts 标题里资料名后面跟的字（不写是“重点”，空的是不加），k 重点字的颜色（不写跟样式走） */
  tune?: { ts?: string; k?: string };
  sty: string;
  /** 平板样式的顶部：空是小笔栏，A 一行蓝色栏，B 浅色页签，F 完整界面。只有平1、平2、平5、平6 能换 */
  top?: string;
  pap: string;
  vers: string[][] | null;
  v: number;
  at: number;
  cov: Record<string, unknown> | null;
  sc: Record<string, unknown>;
  ed: Record<string, unknown>;
  pgx?: unknown;
  phx?: Record<string, unknown>;
  /** 图上用的图片：编号 → 存在主机上的路径 */
  pics: Record<string, string>;
  /** 批注看过了的卷子 */
  seen: Record<string, 1>;
  /** 首图上写了什么，查违禁词和写文案用 */
  words: string;
  /** 每张次图是什么，给写文案的 AI 看 */
  names: string[];
  /** 标题换到第几批 */
  tset: number;
}
/** 题目里夹着的材料、图、表 */
export interface ManSub {
  t: "p" | "img" | "tb";
  s: string;
  im?: PieceImage[];
  g?: (string | null)[][];
  w?: number[];
  cap?: 1;
}
/** 一道选择题：o 选项，a 正确答案，e 解析，x 拓展，no 原来的题号。mid 是题干和选项之间的材料，end 是解析后面的图表 */
export interface ManQuiz {
  o: string[];
  a: string;
  e: string;
  x: string;
  no?: string;
  mid?: ManSub[];
  end?: ManSub[];
  /** 解析里夹着的小图 */
  eim?: PieceImage[];
}
/** 文字稿里的一块。s 里的记号和内容库一样：[k]红[/] [a]黄底[/]…… */
export interface ManBlock {
  /** 这篇里的编号，不会变 */
  i: number;
  t: "h1" | "h2" | "h3" | "ex" | "p" | "tip" | "tb" | "img" | "q";
  s: string;
  lab?: string;
  cap?: 1;
  g?: (string | null)[][];
  w?: number[];
  im?: PieceImage[];
  q?: ManQuiz;
  /** 是资料里的第几段到第几段，自己写的没有 */
  og?: [number, number];
  /** 在原文件第几页 */
  pg?: number;
  /** 拆不清楚的题占的几段：同一道题记同一个数。an 是答案和解析，ra 是正确选项 */
  gp?: number;
  an?: 1;
  ra?: string;
  /** 只取了前一截 */
  cut?: 1;
  /** 截短以前的全文。只在编辑时用，不存 */
  was?: { s: string; g?: (string | null)[][] };
  /** 程序拿不准的地方 */
  warn?: string;
  /** 人看过了，没问题 */
  ok?: 1;
}
/** 一节：一份资料里的一章，或者自己粘贴的一段 */
export interface ManSec {
  i: string;
  /** 哪份资料，自己写的是空的 */
  src: string;
  /** 归在哪一类（Spec.pick 里的） */
  ty: string;
  nm: string;
  ex: 0 | 1 | 2 | 3;
  bl: ManBlock[];
}
export interface Man {
  v: 1;
  /** 编号用到几了 */
  seq: number;
  secs: ManSec[];
  /** 松紧：空是宽松，m 标准，c 紧凑 */
  den: "" | "m" | "c";
  /** 题目序号：空是整篇连着编，page 每张图从 1 编，keep 沿用原来的 */
  num: "" | "page" | "keep";
  /** 图上的标题自己改过的：资料 → 标题 */
  ti: Record<string, string>;
  /** 每一类定的张数，和取内容时的设置（变了要重新取） */
  want: Record<string, number>;
  cfg: Record<string, string>;
  /** 资料 → 因为张数放不下、先收起来的段落（改过的字都在），要多取时先还它们 */
  back?: Record<string, ManBlock[]>;
  /** 资料 → 这篇取过的段落。用户删掉的不会自己再回来 */
  seen?: Record<string, [number, number][]>;
}
/** 一份资料最近一篇用到了哪几段：下一篇接着往后取 */
export interface End {
  day: string;
  who: string;
  ex: string;
  r: [number, number][];
}
/** 传给主机：这一版实际用到了哪些内容 */
export interface UseSet {
  segs: { img: string; src: string; mode: Mode; a: number; b: number }[];
  papers: { id: string; srcs: number[] }[];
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
  /** 在第几章里（Row.chs 里的第几个）。第一章前面的那几段没有 */
  ch?: number;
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
  /** 叫什么：公基、行测、企业文化……同名的排在同一行 */
  label: string;
  /** 只给哪个考试用，空着是类目通用 */
  exam_id: string;
  /** 类目通用的资料给哪几个类目用。空的是所有类目通用 */
  cats: string[];
  /** 资料改过就会变，用来判断要不要重排 */
  rev: string;
  segs: Seg[];
  /** 这份资料分成哪几章，选内容时能只要其中几章。不到两章的没有 */
  chs?: string[];
  /** 知识点照内容挑的排版（A 讲义、C 双栏、D 左标题右正文）。紧凑的不写 */
  lay?: "A" | "C" | "D" | "E";
  /** 这份资料里什么多：q 例题，f 公式，t 表格，i 图。都不多的不写 */
  fit?: string;
  /** 已经换成新读法那一份了，只给还在用它的老笔记看，不再抽 */
  past?: boolean;
  /** 旧读法读的 */
  stale?: boolean;
  /** 像一份卷子，但是按普通资料收的 */
  maybe?: boolean;
  /** 已经收成了这份卷子 */
  paper?: string;
}
export interface Photo {
  id: string;
  city: string;
  path: string;
  y: number;
  /** 只给这个考试用；空的是城市的地标照片 */
  exam_id: string | null;
  /** photo 实景照片，铺满横幅；logo 标志，完整放着不裁 */
  kind: "photo" | "logo";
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
  /** 归在哪个类目，没归的是空的 */
  cat: string;
  photos: number;
  facts: string[];
  /** 联网查过没有 */
  checked: boolean;
  can_delete: boolean;
}
/** 一份押题卷或者真题 */
export interface PaperInfo {
  id: string;
  title: string;
  kind: "yt" | "zt";
  exam_id: string | null;
  exam: string;
  /** 能用的题：第几道、哪个模块、谁用过 */
  order: { src: number; sec: string; who: string }[];
  /** 一共几道，读不全的有几道 */
  total: number;
  /** 有几道带材料、带图的题是以前读的，那时材料和图读不了。from 是这份卷子原来的那份资料，拿它重新读一遍就能用了 */
  redo?: { from: string; n: number };
  can_delete: boolean;
}
/** 做一篇要用到的零件 */
export interface Kit {
  rows: Row[];
  uses: Use[];
  /** 每份资料最近一篇用到哪了 */
  ends: Record<string, End>;
  /** 今天谁用过哪种样式、哪种搭配、哪款首图 */
  today: { sty: string | null; lay: string | null; cov: string | null; exam_id: string | null; who: string; mine: boolean; id: string }[];
  papers: PaperInfo[];
  photos: Photo[];
  exams: { id: string; name: string; short: string; city: string; cat: string; at: string; who: string; by: string[] }[];
  /** 类目，按素材库里的先后 */
  cats: { id: string; name: string }[];
  /** 还没核对、或者没分类的资料 */
  wait: { id: string; name: string; label: string; exam_id: string; cats: string[]; ok: boolean }[];
  /** 别的考试的资料、卷子，哪个考试拿去用了 */
  lends: { exam_id: string; ref: string }[];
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
  /** 这个考试上一篇放了哪些内容，新的一篇照着来 */
  last: Pick<Spec, "pick" | "offs"> | null;
  /** 印在图上的考试名 */
  ex: string;
  city: string;
  owner_id: string | null;
  account: string;
  due: string;
  kind: KindName;
  note_id: string | null;
  /** 还没开始做的是空的 */
  spec: Spec | null;
  /** 考情里查到的，填首图用 */
  facts: ExamInfo | null;
  titles: string[];
  body: string;
  tags: string[];
  link: string;
  status: TicketStatus;
  /** 提交时存下来的图：第一张是首图 */
  images: string[];
  can_edit: boolean;
  can_delete: boolean;
  can_review: boolean;
  checks: Check[];
}
