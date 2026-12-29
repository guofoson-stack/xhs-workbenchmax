import { NextResponse, connection } from "next/server";
import { errorResponse, requireAdmin } from "@/lib/session";
import { WORKBENCH_HOME, isPlaceholderKey, readSettings, searchKey, writeSettings, type Settings } from "@/lib/config";

const SECRET_KEYS = ["aiApiKey", "aiTextApiKey", "xhsCookie", "searchApiKey", "updateToken", "appPassword", "radarToken", "kqToken"] as const;

function mask(v: string) {
  if (!v) return "";
  return v.length <= 8 ? "已填写" : `${v.slice(0, 3)}••••${v.slice(-4)}`;
}

/** 读取设置（密钥类只显示打码后的样子） */
export async function GET() {
  await connection();
  try {
    await requireAdmin();
  } catch (e) {
    return errorResponse(e);
  }
  const s = readSettings();
  const out: Record<string, unknown> = { ...s, home: WORKBENCH_HOME, keyReady: !isPlaceholderKey(s.aiApiKey), searchReady: !!searchKey(s) };
  for (const k of SECRET_KEYS) {
    out[k] = "";
    out[k + "Masked"] = mask(s[k]);
  }
  return NextResponse.json(out);
}

/** 保存设置：密钥类留空 = 不修改 */
export async function POST(req: Request) {
  try {
    await requireAdmin();
  } catch (e) {
    return errorResponse(e);
  }
  const b = (await req.json()) as Partial<Settings> & { clear?: string[] };
  const patch: Partial<Settings> = {};
  for (const k of ["aiBaseUrl", "aiModel", "aiTextModel", "aiTextBaseUrl", "designUrl", "updateRepo", "radarRepo", "kqRepo", "opencliProfile", "opencliPath"] as const) {
    if (typeof b[k] === "string") patch[k] = b[k]!.trim();
  }
  for (const k of ["benchDays", "benchHeat", "recapDays"] as const) {
    if (b[k] !== undefined && Number(b[k]) >= 0) patch[k] = Math.round(Number(b[k]));
  }
  for (const [k, max] of [["perDay", 30], ["gapDays", 60]] as const) {
    if (Number(b[k]) >= 1) patch[k] = Math.min(max, Math.round(Number(b[k])));
  }
  if (b.imgType === "PNG" || b.imgType === "JPG") patch.imgType = b.imgType;
  if (b.imgQuality === "高" || b.imgQuality === "标准") patch.imgQuality = b.imgQuality;
  for (const k of ["mustCheck", "aiMark"] as const) if (typeof b[k] === "boolean") patch[k] = b[k];
  if (Array.isArray(b.offCombos)) patch.offCombos = [...new Set(b.offCombos.map(String))].filter((x) => /^([A-Z]\d[A-D]|[abc]\dB)$/.test(x));
  if (patch.designUrl && !/^https?:\/\//.test(patch.designUrl)) patch.designUrl = "https://" + patch.designUrl;
  if (typeof b.xhsSearch === "boolean") patch.xhsSearch = b.xhsSearch;
  for (const k of SECRET_KEYS) {
    if (typeof b[k] === "string" && b[k]!.trim()) patch[k] = b[k]!.trim();
    if (b.clear?.includes(k)) patch[k] = "";
  }
  for (const k of ["updateRepo", "radarRepo", "kqRepo"] as const) {
    if (patch[k]) patch[k] = patch[k]!.replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, "").replace(/\/$/, "");
  }
  writeSettings(patch);
  return NextResponse.json({ ok: true });
}
