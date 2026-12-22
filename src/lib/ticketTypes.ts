import type { CoverSpec, ElementType } from "@/lib/types";

/** 选题单的类型和步骤规则（前后端共用，不能引用服务端模块） */

export type TicketStatus = "making" | "review" | "approved" | "published" | "dropped";
export type MakeStep = "benchmark" | "cover" | "inner" | "copy";
export type Step = MakeStep | "review" | "publish" | "done" | "dropped";

export const MAKE_STEPS: MakeStep[] = ["benchmark", "cover", "inner", "copy"];
export const STEP_LABELS: Record<Step, string> = {
  benchmark: "找对标",
  cover: "做封面",
  inner: "做次图",
  copy: "写标题和正文",
  review: "待审核",
  publish: "待发布",
  done: "已发布",
  dropped: "已作废",
};

/** 小红书一篇图文最多 18 张图，封面占 1 张 */
export const MAX_INNER = 17;
/** 小红书标题上限 */
export const MAX_TITLE = 20;
export const MAX_FILE_MB = 15;

export const IMAGE_ROLES = ["目录", "押题", "重点页", "题型题量", "时间线", "对比表", "结尾引导", "其他"];

interface StepInput {
  status: TicketStatus;
  back_step: string | null;
  note_id: string | null;
  cover_path: string | null;
  inner_done: number;
}

/** 这张单子现在该做哪一步。被退回时停在退回的那一步，直到重新提交 */
export function stepOf(t: StepInput): Step {
  if (t.status === "review") return "review";
  if (t.status === "approved") return "publish";
  if (t.status === "published") return "done";
  if (t.status === "dropped") return "dropped";
  if (t.back_step && MAKE_STEPS.includes(t.back_step as MakeStep)) return t.back_step as MakeStep;
  if (!t.note_id) return "benchmark";
  if (!t.cover_path) return "cover";
  if (!t.inner_done) return "inner";
  return "copy";
}

export interface TicketRow {
  id: string;
  exam_id: string | null;
  exam_name: string;
  scene: string | null;
  owner_id: string | null;
  owner: string | null;
  account: string | null;
  due_at: string | null;
  status: TicketStatus;
  step: Step;
  back_step: string | null;
  review_note: string | null;
  title: string | null;
  cover_path: string | null;
  published_at: string | null;
  created_at: string;
}

export interface TicketImage {
  id: string;
  path: string;
  role: string | null;
  /** 从素材库挑来的：有没有过期、页面文字里有没有违禁词 */
  stale: boolean;
  hits: string[];
}

/** 共性内容的分类，顺序就是页面上的顺序 */
export const SHARED = {
  公基: "各地事业单位通用",
  行测: "事业单位、国企、银行通用",
  时政: "每月更新，过期自动提醒",
  固定页: "目录页、收藏引导页等版式",
} as const;
export type Shared = keyof typeof SHARED;
/** 时政页默认多少天后提醒更新 */
export const NEWS_DAYS = 45;

export interface MaterialPage {
  id: string;
  pack_id: string | null;
  shared: Shared | null;
  path: string;
  label: string | null;
  expires_at: string | null;
  stale: boolean;
  can_edit: boolean;
}

export interface Pack {
  id: string;
  name: string;
  fits: string | null;
  who: string | null;
  created_at: string;
  pages: number;
  stale: number;
  can_edit: boolean;
}

export interface Check {
  key: string;
  label: string;
  level: "ok" | "warn";
  text: string;
  items?: string[];
}

export interface BenchNote {
  id: string;
  title: string;
  url: string | null;
  body: string | null;
  cover_path: string | null;
  cover_text: string | null;
  likes: number;
  collects: number;
  comments: number;
  scene: string | null;
  exam_category: string | null;
  summary: string | null;
  published_at: string | null;
  created_at: string;
  image_count: number | null;
  attached: boolean;
  /** 够不够合格对标的门槛 */
  fit: boolean;
  /** 最近被哪些选题单用过 */
  used_by: string[];
  elements: Partial<Record<ElementType, { template: string; pattern: string | null; detail: Record<string, unknown> }>>;
}

export interface TicketDetail extends TicketRow {
  topic_id: string | null;
  note_id: string | null;
  cover_options: CoverSpec[];
  cover_spec: CoverSpec | null;
  inner_done: boolean;
  titles: { title: string; how?: string }[];
  body: string | null;
  tags: string[];
  reviewer: string | null;
  reviewed_at: string | null;
  submitted_at: string | null;
  ai_labelled: boolean;
  post_url: string | null;
  likes: number | null;
  collects: number | null;
  comments: number | null;
  recap_at: string | null;
  stage: string;
  exam_linked: boolean;
  bench: BenchNote | null;
  images: TicketImage[];
  checks: Check[];
  logs: { text: string; who: string | null; created_at: string }[];
  /** 当前登录的人能不能改（负责人或管理员） */
  can_edit: boolean;
  can_review: boolean;
  design_url: string;
}

/** 「2026-12-22T18:00」→「今天 18:00」 */
export function fmtDue(d: string | null, today = new Date().toLocaleDateString("sv-SE")) {
  if (!d) return "没定时间";
  const [day, time = ""] = d.split(/[T ]/);
  const diff = Math.round((Date.parse(day) - Date.parse(today)) / 86400000);
  const label = diff === 0 ? "今天" : diff === 1 ? "明天" : diff === -1 ? "昨天" : `${Number(day.slice(5, 7))}月${Number(day.slice(8, 10))}日`;
  return `${label} ${time.slice(0, 5)}`.trim();
}

export function isLate(d: string | null) {
  return !!d && d.replace(" ", "T") < new Date().toLocaleString("sv-SE").replace(" ", "T").slice(0, 16);
}

export const fileUrl = (path: string) => "/api/cover-original?path=" + encodeURIComponent(path);
