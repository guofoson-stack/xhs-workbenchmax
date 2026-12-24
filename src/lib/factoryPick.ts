import type { Img, Row, Use } from "@/lib/factoryTypes";

/** 前后端共用，只看传进来的数据 */

export const rowOf = (rows: Row[], i: Pick<Img, "src" | "mode">) => rows.find((r) => r.src === i.src && r.mode === i.mode);

/** 这一段谁用过：重叠超过三分之一才算 */
export function usedBy(uses: Use[], src: string, mode: string, a: number, b: number) {
  return uses.filter((u) => u.src === src && (u.mode === mode || (u.mode !== "F" && mode !== "F")) && Math.min(b, u.b) - Math.max(a, u.a) + 1 > (b - a + 1) / 3);
}
