/** 读题库用的几条通用规则，不针对哪一份资料：答案放在哪、题里夹的广告、写着几道题 */

/** 答案的几种写法：【答案】、【参考答案】、参考答案：、正确答案：、答案： */
export const ANS = "(?:【(?:参考|正确)?答案】|(?:参考|正确)?答案\\s*[:：])";
const VALUE = "[A-E]{1,5}(?![A-Za-z])|正确|错误|√|×";

/** 题里夹的广告：叫人加微信、关注公众号的那一句 */
const AD = [
  /(?:更多|获取|领取|后续|关注|添加|欢迎|扫码|搜索|请加|咨询)[^。！？!?①-⑳]{0,40}?(?:微信|公众号|QQ群?|qq群?|VX|vx|V信)[^。！？!?①-⑳\u4e00-\u9fa5A-Za-z0-9]{0,4}(?:[A-Za-z0-9_-]{4,24}|[\u4e00-\u9fa5]{2,10}(?=$|[。！!]))?[。！!]?/g,
  /(?:微信)?公众号\s*[:：]\s*[\u4e00-\u9fa5A-Za-z0-9_-]{2,14}(?=$|[\s。！!])[。！!]?/g,
];
export function noAds(s: string): { s: string; cut: string } {
  let cut = "";
  for (const re of AD)
    s = s.replace(re, (m) => {
      cut += m;
      return "";
    });
  return { s, cut };
}

/** 引号里两句话中间空开的地方留着：“携手参与慈善 共创美好生活”。一个字一个空的是排版撑开的，不留 */
export const GAP = "\u2002";
export const keepGap = (s: string) =>
  s.replace(/“[^“”]{5,60}”/g, (m) => {
    const parts = m.slice(1, -1).split(/[ \t\u00A0\u3000]+/);
    const gaps = parts.slice(1).filter((p, i) => /[\u4e00-\u9fff]$/.test(parts[i]) && /^[\u4e00-\u9fff]/.test(p)).length;
    return gaps && gaps === parts.length - 1 && parts.every((p) => (p.match(/[\u4e00-\u9fff]/g) ?? []).length >= 3) ? `“${parts.join(GAP)}”` : m;
  });

export interface Key {
  a: string;
  e: string;
}
/** 答案全放在后面的：一行几个“1.B 2.AC”“1-5 BADCB”，或者一题一行带解析。返回每一组答案（题号从 1 重新开始算一组）和用掉的行 */
export function keysOf(lines: string[]): { sets: Map<number, Key>[]; used: Set<number> } {
  const sets: Map<number, Key>[] = [];
  const used = new Set<number>();
  let cur: Map<number, Key> | null = null;
  let last: Key | null = null;
  const put = (n: number, k: Key) => {
    if (!cur || (n === 1 && cur.size)) sets.push((cur = new Map()));
    if (!cur.has(n)) cur.set(n, k);
    last = k;
  };
  const cell = new RegExp(`(\\d{1,3})\\s*[-—~～至]\\s*(\\d{1,3})\\s*[.．、:：]?\\s*([A-E](?:\\s*[A-E])+)(?![A-Za-z])|(\\d{1,3})\\s*[.．、:：]?\\s*(${VALUE})`, "g");
  const single = new RegExp(`^(\\d{1,3})\\s*[.．、:：]?\\s*${ANS}?\\s*(${VALUE})\\s*[。．.，,；;]?\\s*(?:【?解析】?\\s*[:：]?)?\\s*(.*)$`);
  lines.forEach((raw, i) => {
    const t = raw.trim();
    if (!t) return;
    const all = [...t.matchAll(cell)];
    const table = all.length && !t.replace(cell, "").replace(/[\s.．、,，;；。|]/g, "");
    if (table) {
      for (const m of all) {
        if (!m[1]) put(+m[4], { a: m[5], e: "" });
        else {
          const a = m[3].replace(/\s/g, "");
          if (a.length === +m[2] - +m[1] + 1) [...a].forEach((c, k) => put(+m[1] + k, { a: c, e: "" }));
        }
      }
      last = null;
      used.add(i);
      return;
    }
    const m = single.exec(t);
    if (m) {
      put(+m[1], { a: m[2], e: m[3] });
      used.add(i);
    } else if (/^[\s一二三四五六七八九十、第部分附：:]*(参考)?答案(\s*(与|及|和)?\s*(详细)?(解析|详解))?\s*[:：]?$/.test(t)) {
      used.add(i);
      last = null;
    } else if (last && used.has(i - 1) && !/^\d{1,3}\s*[.．、]/.test(t) && !/^[A-E]\s*[.．、]/.test(t)) {
      last.e += t; // 解析折到下一行的
      used.add(i);
    }
  });
  return { sets, used };
}

/** 标题里写的题数：（31题）、共 31 道 */
export const saidOf = (s: string) => +(/[（(]\s*共?\s*(\d{1,3})\s*[道个]?题\s*[）)]|共\s*(\d{1,3})\s*[道个]?题/.exec(s)?.slice(1).find(Boolean) ?? 0);

/** 没有单独字号的小节标题：2026年9月时政试题、一、单选题 */
export const isSection = (s: string) => s.length <= 32 && !/[。？?；;]$/.test(s) && (/^(【|\[)?\s*(20\d\d\s*年)?.{0,14}(\d{1,2}\s*月|[上下]半年|[一二三四]季度).{0,12}(时政|时事|试题|题库|热点)/.test(s) || /^[一二三四五六七八九十]{1,3}\s*、\s*.{0,10}题/.test(s) || /^第[一二三四五六七八九十]+(部分|章|节)/.test(s));

/** 正确、错误的判断题，按两个选项放 */
export const JUDGE = ["正确", "错误"];
export const judgeOf = (a: string) => (/^(正确|√)$/.test(a) ? "A" : /^(错误|×)$/.test(a) ? "B" : "");
export { VALUE as ANSWER };
