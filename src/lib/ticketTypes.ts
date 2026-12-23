import type { ElementType } from "@/lib/types";

/** 笔记（tickets 表）的类型，前后端共用，不能引用服务端模块 */

export type TicketStatus = "making" | "review" | "approved" | "published" | "dropped";
/** 小红书标题上限 */
export const MAX_TITLE = 20;
export const MAX_FILE_MB = 15;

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
  /** 最近被哪些笔记用过 */
  used_by: string[];
  elements: Partial<Record<ElementType, { template: string; pattern: string | null; detail: Record<string, unknown> }>>;
}

export const fileUrl = (path: string) => "/api/cover-original?path=" + encodeURIComponent(path);
