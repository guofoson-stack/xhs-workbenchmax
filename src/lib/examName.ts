/** 公告上的考试名太长，去掉年份后缀、招聘这类字，剩下的写在图上。前后端共用 */
export function shortExam(name: string): string {
  const s = name
    .replace(/\s+/g, "")
    .replace(/(?:20)?(\d\d)年度?|20(\d\d)(?!\d)/g, "$1$2")
    .replace(/(公开|校园)?(招聘|招录|招考|考试录用|选聘).*$/, "")
    .replace(/(应届)?(高校)?毕业生|工作人员|直属联系单位|所属(事业)?单位|直属(事业)?单位|[上下]半年/g, "")
    .trim();
  // 年份放在最前面：四川省26事业单位 写成 26四川省事业单位
  const m = /^(.*?[^\d])(\d\d)(?!\d)(.*)$/.exec(s);
  const t = m ? m[2] + m[1] + m[3] : s;
  return t.replace(/^\d\d$/, "") || name;
}

/** 城市都存成不带“市”的写法，照片和考试才对得上 */
export const cityOf = (v: unknown) => String(v ?? "").trim().replace(/市$/, "").slice(0, 12);
/** 按名字猜是哪一类考试 */
export const examKind = (n: string) => (["事业单位", "银行", "公务员", "教师", "军队文职"].find((c) => n.includes(c)) ?? (/国企|集团|公司|烟草|电网/.test(n) ? "国企" : /卫|医/.test(n) ? "医疗卫生" : /国考|省考|选调/.test(n) ? "公务员" : /事业|联考/.test(n) ? "事业单位" : "其他"));
