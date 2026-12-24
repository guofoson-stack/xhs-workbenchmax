import "server-only";
import fs from "node:fs";
import path from "node:path";
import { COVER_DIR } from "@/lib/db";

/** 一张 PNG 真正的宽高，只读文件头。排版要按它来，不然图会被裁掉两边 */
const picSizes = new Map<string, [number, number] | null>();
export function picSize(rel: string): [number, number] | null {
  if (!picSizes.has(rel)) {
    let v: [number, number] | null = null;
    try {
      const file = path.resolve(/*turbopackIgnore: true*/ COVER_DIR, rel);
      if (file.startsWith(path.resolve(/*turbopackIgnore: true*/ COVER_DIR) + path.sep)) {
        const fd = fs.openSync(file, "r");
        const b = Buffer.alloc(24);
        fs.readSync(fd, b, 0, 24, 0);
        fs.closeSync(fd);
        if (b.toString("latin1", 1, 4) === "PNG") v = [b.readUInt32BE(16), b.readUInt32BE(20)];
      }
    } catch {
      v = null;
    }
    if (picSizes.size > 5000) picSizes.clear();
    // 读不到的不记：图可能还在传
    if (!v) return null;
    picSizes.set(rel, v);
  }
  return picSizes.get(rel) ?? null;
}
