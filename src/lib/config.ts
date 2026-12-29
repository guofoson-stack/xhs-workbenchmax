import "server-only";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * 配置和数据放在固定位置（不在程序文件夹里），换版本、自动更新都不会丢：
 *   Windows：C:\Users\你的用户名\爆款工作台数据\
 *     设置.json        —— 在网页「设置」页里改，不用手动编辑
 *     data\            —— 数据库、封面、备份
 *     自定义提示词\     —— 想改提示词时把文件放这里，会优先使用
 */
export const WORKBENCH_HOME =
  process.env.WORKBENCH_HOME || path.join(/*turbopackIgnore: true*/ os.homedir(), "爆款工作台数据");
const SETTINGS_FILE = path.join(/*turbopackIgnore: true*/ WORKBENCH_HOME, "设置.json");

export interface Settings {
  aiBaseUrl: string;
  aiApiKey: string;
  aiModel: string;
  aiTextModel: string;
  aiTextBaseUrl: string; // 写文案单独用一家时填；空 = 和拆解用同一家
  aiTextApiKey: string;
  xhsCookie: string;
  searchApiKey: string; // DeepSeek 搜索接口的 Key；大模型用的就是 DeepSeek 时不用填
  appPassword: string;
  dailyQuota: number; // 每人每天至少采集几篇
  quotaDays: number[]; // 哪几天计入指标：0=周日 1=周一 … 6=周六
  updateRepo: string; // 自动更新：GitHub 仓库，格式 用户名/仓库名
  updateToken: string; // 私有仓库需要的 GitHub token
  radarRepo: string; // 销量雷达：手机上传数据的 GitHub 仓库，格式 用户名/仓库名
  radarToken: string; // 销量雷达：能读这个仓库的 GitHub 令牌
  kqRepo: string; // 考情雷达：存考情档案的 GitHub 私有仓库
  kqToken: string; // 考情雷达：能读这个仓库的 GitHub 令牌
  xhsSearch: boolean; // 搜考情时用本机 OpenCLI 搜小红书真实考生回忆
  opencliProfile: string; // OpenCLI 的浏览器 profile（连了多个 Chrome 时才要填）
  opencliPath: string; // opencli 程序位置（自动找不到时才要填）
  benchDays: number; // 合格对标：多少天以内发布的
  benchHeat: number; // 合格对标：赞 + 藏至少多少
  recapDays: number; // 发布几天后提醒回填数据
  perDay: number; // 每人每天做几篇
  gapDays: number; // 几天内不重复用同一段内容
  imgType: "PNG" | "JPG"; // 出图格式
  imgQuality: "高" | "标准"; // 出图质量
  mustCheck: boolean; // 新资料要有人核对过才能拿来做图。默认不拦：传完就能用，拿不准的地方出图后提醒（旧的 needCheck 默认是拦，换了名字，旧设置不再算数）
  aiMark: boolean; // 代码读不懂的格式允许用 AI 标行
  offCombos: string[]; // 关掉的样式和排版搭配，比如 H2C
  designUrl: string; // 做封面页「打开稿定」的链接，可以换成团队模板的地址
}

const DEFAULTS: Settings = {
  aiBaseUrl: "https://api.deepseek.com",
  aiApiKey: "",
  aiModel: "deepseek-flash",
  aiTextModel: "",
  aiTextBaseUrl: "",
  aiTextApiKey: "",
  xhsCookie: "",
  searchApiKey: "",
  appPassword: "",
  dailyQuota: 1,
  quotaDays: [1, 2, 3, 4, 5],
  updateRepo: "",
  updateToken: "",
  radarRepo: "guofoson-stack/xhs-radar",
  radarToken: "",
  kqRepo: "guofoson-stack/kaoqing-radar",
  kqToken: "",
  xhsSearch: true,
  opencliProfile: "",
  opencliPath: "",
  benchDays: 90,
  benchHeat: 100,
  recapDays: 3,
  perDay: 8,
  gapDays: 7,
  imgType: "PNG",
  imgQuality: "高",
  mustCheck: false,
  aiMark: true,
  offCombos: ["H2C", "H2D", "H6C"],
  designUrl: "https://www.gaoding.com",
};

const count = (v: unknown, fallback: number) => (v !== undefined && v !== null && v !== "" && Number(v) >= 0 ? Math.round(Number(v)) : fallback);

/** 每次调用都重新读文件：在设置页改完立即生效，不用重启 */
export function readSettings(): Settings {
  let saved: Partial<Settings> = {};
  try {
    saved = JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf8").replace(/^\uFEFF/, ""));
  } catch {}
  const env = process.env;
  return {
    aiBaseUrl: saved.aiBaseUrl || env.AI_BASE_URL || DEFAULTS.aiBaseUrl,
    aiApiKey: saved.aiApiKey || env.AI_API_KEY || "",
    aiModel: saved.aiModel || env.AI_MODEL || DEFAULTS.aiModel,
    aiTextModel: saved.aiTextModel ?? env.AI_TEXT_MODEL ?? "",
    aiTextBaseUrl: saved.aiTextBaseUrl ?? "",
    aiTextApiKey: saved.aiTextApiKey ?? "",
    xhsCookie: saved.xhsCookie || env.XHS_COOKIE || "",
    searchApiKey: saved.searchApiKey || "",
    appPassword: saved.appPassword ?? env.APP_PASSWORD ?? "",
    dailyQuota: Number.isFinite(Number(saved.dailyQuota)) && Number(saved.dailyQuota) >= 0 ? Number(saved.dailyQuota) : DEFAULTS.dailyQuota,
    quotaDays: Array.isArray(saved.quotaDays) ? saved.quotaDays.map(Number).filter((d) => d >= 0 && d <= 6) : DEFAULTS.quotaDays,
    updateRepo: saved.updateRepo ?? "",
    updateToken: saved.updateToken ?? "",
    radarRepo: saved.radarRepo || DEFAULTS.radarRepo,
    radarToken: saved.radarToken ?? "",
    kqRepo: saved.kqRepo || DEFAULTS.kqRepo,
    kqToken: saved.kqToken ?? "",
    xhsSearch: saved.xhsSearch ?? DEFAULTS.xhsSearch,
    opencliProfile: saved.opencliProfile ?? "",
    opencliPath: saved.opencliPath ?? "",
    benchDays: count(saved.benchDays, DEFAULTS.benchDays),
    benchHeat: count(saved.benchHeat, DEFAULTS.benchHeat),
    recapDays: count(saved.recapDays, DEFAULTS.recapDays),
    perDay: Math.max(1, count(saved.perDay, DEFAULTS.perDay)),
    gapDays: Math.max(1, count(saved.gapDays, DEFAULTS.gapDays)),
    imgType: saved.imgType === "JPG" ? "JPG" : "PNG",
    imgQuality: saved.imgQuality === "标准" ? "标准" : "高",
    mustCheck: saved.mustCheck ?? DEFAULTS.mustCheck,
    aiMark: saved.aiMark ?? DEFAULTS.aiMark,
    offCombos: Array.isArray(saved.offCombos) ? saved.offCombos.map(String) : DEFAULTS.offCombos,
    designUrl: saved.designUrl || DEFAULTS.designUrl,
  };
}

export function writeSettings(patch: Partial<Settings>) {
  const next = { ...readSettings(), ...patch };
  fs.mkdirSync(WORKBENCH_HOME, { recursive: true });
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(next, null, 2), "utf8");
  return next;
}

export function isPlaceholderKey(k: string) {
  return !k || /在这里填|your[-_ ]?key/i.test(k);
}

/**
 * 这次调用用哪家模型。写文案可以单独指定一家（接口地址 + Key + 模型名），不填就和拆解共用。
 * 文案换了接口地址时必须单独填 Key，不会把拆解那家的 Key 发给另一家。
 */
export function modelFor(purpose: "main" | "text", s = readSettings()) {
  if (purpose === "text" && s.aiTextBaseUrl && s.aiTextBaseUrl !== s.aiBaseUrl) {
    return { base: s.aiTextBaseUrl, key: s.aiTextApiKey, model: s.aiTextModel };
  }
  return { base: s.aiBaseUrl, key: s.aiApiKey, model: (purpose === "text" && s.aiTextModel) || s.aiModel };
}

/** 联网搜索用的 Key：单独填了就用单独的；否则大模型是 DeepSeek 时直接用同一个 Key */
export function searchKey(s = readSettings()): string {
  if (s.searchApiKey) return s.searchApiKey;
  if (/deepseek\.com/i.test(s.aiBaseUrl) && !isPlaceholderKey(s.aiApiKey)) return s.aiApiKey;
  return "";
}
