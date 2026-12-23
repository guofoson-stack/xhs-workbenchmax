export type ElementType = "title" | "cover" | "structure" | "hook" | "cta" | "tags";

/** 爆款笔记的「场景」：这篇是在考试哪个阶段、讲什么话题。生成时按考情阶段优先挑同场景的爆款模仿。 */
export const SCENES = ["公告解读", "报名指导", "备考方法", "资料推荐", "考前冲刺", "考后估分", "面试", "企业文化时政", "上岸经验", "其他"];

export interface ElementDraft {
  type: ElementType;
  template: string;
  pattern?: string;
  detail?: Record<string, unknown>;
  rating?: number;
}

export interface DecomposeResult {
  exam_name: string;
  exam_category: string;
  account_type: string;
  scene: string;
  cover_text: string;
  summary: string;
  elements: ElementDraft[];
}

export interface Exam {
  id: string;
  name: string;
  short_name: string | null;
  category: string;
  subjects: string | null;
  exam_time: string | null;
  features: string | null;
  product: string | null;
  stage?: string | null;
  sources?: string | null;
  researched_at?: string | null;
  updated_at?: string | null;
  info?: string | null;
}
