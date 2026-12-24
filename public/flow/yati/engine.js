/* 排卷子的公共部分：量字、等字体。导出走 src/lib/draw/stage.ts 的 snap，只有那一条路 */
export const SERIF = "'WB Serif'",
  SANS = "'WB Sans'",
  KAI = "'WB Kai'";
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
/* 量文字用的看不见的盒子 */
const box = document.createElement("div"),
  clip = document.createElement("div");
clip.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden";
clip.append(box);
document.body.append(clip);
/** 一段网页内容画出来有多大 */
export const size = (html) => {
  box.innerHTML = html;
  const r = box.firstChild.getBoundingClientRect();
  return { w: r.width, h: r.height };
};
/** 一行字放进 max 宽里能用的最大字号，不小于 min */
export const fit = (t, css, max, s, min) => {
  const w = (s) => size(`<div style="display:inline-block;white-space:nowrap;${css};font-size:${s}px">${esc(t)}</div>`).w;
  while (s > min && w(s) > max) s -= 1;
  return s;
};

/* ---------- 字体 ---------- */
const got = new Set();
/** 字体要先到，量出来的宽高才准。等太久就先排，字体到了页面会自己换 */
export async function fonts(text, fam) {
  const jobs = [];
  for (const f of fam)
    for (const w of /Hand|Kuaile|Huangyou/.test(f) ? [400] : [400, 700]) {
      const need = [...new Set(text + "0123456789（）、.一二三")].filter((c) => !got.has(f + w + c));
      if (!need.length) continue;
      jobs.push(
        document.fonts.load(`${w} 40px ${f}`, need.join("")).then(
          () => need.forEach((c) => got.add(f + w + c)),
          () => {},
        ),
      );
    }
  await Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, 60000))]);
}
