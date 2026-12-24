/* 看内容认出是哪类资料。都在这台电脑的浏览器里做，不用 AI */
const Reader = (() => {
  const n = (s, re) => (s.match(re) || []).length;
  /* 每类资料常见的词。[词, 分量] */
  const WORDS = {
    省情市情: [[/下辖|代管|市辖区|县级市|行政区划/g, 4], [/常住人口|户籍人口|陆地面积|总面积|平方(千米|公里)/g, 4], [/省情|市情|区情|县情/g, 6], [/简称|别称|省会|海岸线|地形|气候|河流|地理位置|最高峰/g, 2], [/非物质文化遗产|特产|名人|古城|风景名胜|戏曲/g, 2], [/地级市|建市|设立地级/g, 3]],
    写作: [[/分论点|总论点|中心论点/g, 6], [/范文|立意|审题|申论|议论文|作文/g, 5], [/^.{0,6}(开头|结尾|过渡句)/gm, 4], [/论证|素材|金句|名言警句/g, 3]],
    公基: [[/宪法|刑法|民法典?|行政法|法理|犯罪|公民|诉讼|人民代表大会|法律关系/g, 2], [/马克思主义|唯物|辩证法|毛泽东思想|邓小平理论|矛盾的/g, 2], [/公文|事业单位.{0,4}(制度|改革)|管理学|市场经济|货币政策/g, 2], [/公基|公共基础知识/g, 6]],
    行测: [[/图形推理|对称|笔画|一笔画|封闭区域|折纸盒|类比推理|定义判断|逻辑判断/g, 3], [/增长率|增长量|基期|现期|比重|倍数|同比|环比/g, 2], [/行程问题|工程问题|利润问题|排列组合|概率|等差数列|最值问题|方程法|数字特性/g, 3], [/转折|因果关系|主旨|逻辑填空|语句排序|行文脉络|选词填空/g, 2], [/行测|行政职业能力/g, 6]],
    时政: [[/20\d\d年\d{1,2}月\d{1,2}日/g, 2], [/时政|时事/g, 6], [/习近平|国务院|中共中央|峰会|发射|开幕|闭幕|首次|印发/g, 1]],
  };
  const MOD = ["常识判断", "言语理解", "数量关系", "判断推理", "资料分析", "公共基础", "职业能力"];

  /** 返回 {k 类型, why 依据, q 题数, sure 有没有把握} */
  function guess(raw) {
    const lines = raw.map((l) => l.replace(/(?<=[^\x00-\x7f]) +| +(?=[^\x00-\x7f])/g, ""));
    const s = lines.join("\n"), len = s.replace(/\s/g, "").length;
    if (len < 40) return { k: "", why: "没有读到文字，多半是扫描的图", q: 0, sure: false, scan: true };
    // 题号要从 1 连着往下排，才算一份卷子；笔记里零散的例题不算
    let q = 0;
    for (const l of lines) if (+(/^\s*(\d{1,3})\s*[.．、]/.exec(l)?.[1] || 0) === q + 1) q++;
    const opt = n(s, /(^|\s)A\s*[.．、]/gm), ans = n(s, /【(参考|正确)?答案】|答案\s*[:：]/g) || n(s, /^\s*\d{1,3}\s*[.．、]\s*[A-D](?![\w.．、])/gm);
    const mods = MOD.filter((m) => lines.some((l) => l.length < 40 && l.replace(/\s/g, "").includes(m)));
    const score = Object.fromEntries(Object.entries(WORDS).map(([k, w]) => [k, w.reduce((t, [re, p]) => t + Math.min(n(s, re), 60) * p, 0) * (1000 / Math.max(1000, len))]));
    /* 题干一开头就是日期的也算，不写年份的也算 */ const days = Math.max(n(s, /20\d\d年\d{1,2}月\d{1,2}日/g), n(s, /^\s*\d{1,3}\s*[.．、]\s*(?:[（(][^）)]{1,6}[）)])?\s*(?:20\d\d\s*年)?\s*\d{1,2}\s*月\s*\d{1,2}\s*日/gm));
    // 大半是题：题干开头就是日期的是时政；几个模块都有的是整套卷子
    if (q >= 15 && opt >= q * 0.6) {
      if (days > q * 0.5) return { k: "时政", why: `${q} 道题，题干大多带日期`, q, sure: true };
      return { k: "押题卷", why: `${q} 道选择题，${ans > q * 0.5 ? "有答案" : "没找到答案"}${mods.length > 1 ? `，分 ${mods.length} 个模块` : ""}`, q, sure: true, ans: ans > q * 0.5 };
    }
    if (q >= 15 && ans >= q * 0.7) return { k: "押题卷", why: `是答案和解析，共 ${q} 题`, q, sure: true, key: true };
    const [a, b] = Object.entries(score).sort((x, y) => y[1] - x[1]);
    const seen = WORDS[a[0]].flatMap(([re]) => s.match(re) || []).map((x) => x.replace(/^\s+|\s+$/g, "")).filter((x) => x.length < 9), top = [...new Set(seen)].sort((x, y) => seen.filter((z) => z === y).length - seen.filter((z) => z === x).length).slice(0, 3);
    if (a[1] < 3 || a[1] < b[1] * 1.25) return { k: "其他", why: a[1] < 3 ? "没看出是哪一类" : `像${a[0]}，也像${b[0]}`, q, sure: false };
    return { k: a[0], why: `多次出现${top.map((x) => `“${x}”`).join("")}`, q, sure: true };
  }
  /** 读出来是乱码：一大半不是最常用的 3755 个字 */
  let usual = null;
  function odd(raw) {
    if (!usual) { const b = []; for (let i = 0xb0; i < 0xd8; i++) for (let k = 0xa1; k < 0xff; k++) b.push(i, k); usual = new Set(new TextDecoder("gbk").decode(new Uint8Array(b))); }
    const s = raw.join(""), han = s.match(/[\u3400-\u9fff]/g) || [], lost = n(s, /[\uFFFD\uE000-\uF8FF]/g);
    return (han.length >= 20 && han.filter((c) => !usual.has(c)).length > han.length * 0.3) || (lost > 20 && lost > s.length * 0.3);
  }
  return { guess, odd };
})();
/* 素材库里也用它认，那边是当模块读的 */
globalThis.Reader = Reader;
