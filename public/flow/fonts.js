/* 字体名单。大字体拆成常用字和生僻字两份，用到才下载；列表里看样子用的是只含名字的小文件（Zn）。
   这里只放授权写明能免费商用、能放进网页的字体，来源和授权见 flow-fonts 分支里的 字体授权.md */
const Zt = (() => {
  /** 工作台本来就有的几款，不用另外下载 */
  const HAND = {"qs8": "WB Hand J8", "qiaoli": "WB Hand BQ", "bangbang": "WB Hand BB", "pinru": "WB Hand PR", "jiayou": "WB Hand JN", "suixin": "WB Hand MY", "hetang": "WB Hand HT", "xiaolai": "WB Xiaolai", "yozai": "WB Yozai"};
  /** 作者授权还没问到的 */
  const ASK = /^(qiaoli|bangbang|pinru|jiayou|suixin|hetang)$/;
  const G = ["黑体", "宋体", "圆体", "楷体", "手写毛笔", "英文数字"];
  /** 名字、哪一组、几种粗细 */
  const NEW = [["douyin", "抖音美好体", "黑体", 1], ["glow", "未来荧黑", "黑体", 2], ["din", "寒蝉德黑体", "黑体", 2], ["smiley", "得意黑", "黑体", 1], ["wujie", "标小智无界黑", "黑体", 1], ["huayou", "滑油字", "黑体", 1], ["shijin", "猫啃什锦黑", "黑体", 1], ["jinshu", "寒蝉锦书宋", "宋体", 1], ["huosong", "寒蝉活宋体", "宋体", 2], ["yingsong", "司源赢宋", "宋体", 1], ["fengya", "猫啃风雅宋", "宋体", 1], ["mingxin", "霞鹜铭心宋", "宋体", 1], ["huiwen", "汇文明朝体", "宋体", 1], ["yisong", "又又意宋", "宋体", 1], ["zhuque", "朱雀仿宋", "宋体", 1], ["jcyuan", "江城圆体", "圆体", 2], ["quanyuan", "寒蝉全圆体", "圆体", 1], ["zhuyuan", "猫啃珠圆体", "圆体", 1], ["wangxing", "猫啃忘形圆", "圆体", 1], ["manhei", "霞鹜漫黑", "圆体", 1], ["xiaolai", "小赖字体", "手写毛笔", 1], ["kose", "小濑字体", "手写毛笔", 1], ["yozai", "悠哉字体", "手写毛笔", 1], ["zhenkai", "霞鹜臻楷", "楷体", 1], ["zhengkai", "寒蝉正楷体", "楷体", 1], ["huiji", "汇迹正楷", "楷体", 1], ["qs8", "清松手写体 8", "手写毛笔", 0], ["qiaoli", "白路俏丽", "手写毛笔", 0], ["bangbang", "白路棒棒", "手写毛笔", 0], ["pinru", "品如手写", "手写毛笔", 0], ["jiayou", "今年也要加油鸭", "手写毛笔", 0], ["suixin", "沐瑶随心", "手写毛笔", 0], ["hetang", "荷塘月色", "手写毛笔", 0]];
  const OLD = { 黑体: ["思源黑体", "黑体"], 标题黑: ["站酷庆科黄油体", "黑体"], 宋体: ["思源宋体", "宋体"], 小薇: ["站酷小薇体", "宋体"], 快乐体: ["站酷快乐体", "圆体"], 楷体: ["霞鹜文楷", "楷体"], 钢笔: ["清松手写体", "手写毛笔"], 手写: ["马善政楷书", "手写毛笔"], 行楷: ["龙藏体", "手写毛笔"], 行书: ["志莽行书", "手写毛笔"], 草书: ["刘建毛草", "手写毛笔"] };
  const EN = [["Montserrat", "Montserrat", "sans"], ["Poppins", "Poppins", "sans"], ["Bebas Neue", "Bebas Neue", "sans"], ["Oswald", "Oswald", "sans"], ["Barlow Condensed", "Barlow Condensed", "sans"], ["Playfair Display", "Playfair Display", "serif"], ["Caveat", "Caveat", "sans"]];
  /** key: [名字, 组, 粗细几种（0 不管）, 列表里显示用的字体] */
  const M = {}; for (const [k, v] of Object.entries(OLD)) M[k] = [v[0], v[1], 0, null];
  for (const [k, l, g, w] of NEW) M[k] = [l, g, w, ASK.test(k) ? `'${HAND[k]}'` : `'Zn ${k}'`]; for (const [k, l] of EN) M["en " + k] = [l, "英文数字", 0, `'${k}'`];
  /* 次图版式自带的两款：排版时用的就是这两个名字，画布上要用同一个名字、同一串备用字体，换行才和排版时一样。
     WB Wenkai 的粗体是 500，WB Hand8 的标点用悠哉体。不列在选字体的面板里，正在用的时候显示名字 */
  const OWN = { wenkai: '"WB Wenkai","WB Yozai","WB Sans",sans-serif', qs8p: '"WB Hand8","WB Yozai","WB Sans",sans-serif' };
  M.wenkai = ["霞鹜文楷", "版式自带", 2, "'WB Wenkai'"]; M.qs8p = ["清松手写体 8", "版式自带", 0, "'WB Hand8','WB Yozai'"];
  const ff = () => { const o = {}, S = '"WB Sans",sans-serif', R = '"WB Serif",serif'; for (const [k, , g, w] of NEW) o[k] = `${HAND[k] ? `"${HAND[k]}"` : `"Zk ${k}","Zk ${k} 2"`},${g === "宋体" ? R : w === 0 ? `"WB Kai",KaiTi,${S}` : S}`; for (const [k, , t] of EN) o["en " + k] = `"${k}",${t === "serif" ? R : S}`; return o; };
  /** 自己传的字体：存在这个浏览器里，刷新还能用 */
  const db = (m, f) => new Promise((ok, no) => { const r = indexedDB.open("zkfonts", 1); r.onupgradeneeded = () => r.result.createObjectStore("f", { keyPath: "k" }); r.onerror = no; r.onsuccess = () => { const t = r.result.transaction("f", m), q = f(t.objectStore("f")); t.oncomplete = () => ok(q?.result); t.onerror = no; }; });
  const RAW = {}, raw = () => Promise.all(Object.entries(RAW).map(([k, b]) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(`@font-face{font-family:'My ${k}';src:url(${r.result});font-weight:100 900}`); r.readAsDataURL(new Blob([b])); })));
  const reg = async ({ k, l, b }) => { const f = new FontFace("My " + k, b); await f.load(); document.fonts.add(f); RAW[k] = b; M[k] = [l, "我传的", 0, `'My ${k}'`]; Cover.FF[k] = `"My ${k}","WB Sans",sans-serif`; };
  const add = async (file) => { const k = "my" + Date.now().toString(36), l = file.name.replace(/\.[^.]+$/, "").slice(0, 20), b = await file.arrayBuffer(); await reg({ k, l, b }); await db("readwrite", (s) => s.put({ k, l, b })).catch(() => {}); return k; };
  const mine = async () => { try { for (const x of (await db("readonly", (s) => s.getAll())) || []) await reg(x).catch(() => {}); } catch {} };
  const del = async (k) => { delete M[k]; delete RAW[k]; delete Cover.FF[k]; last = last.filter((x) => x !== k); await db("readwrite", (s) => s.delete(k)).catch(() => {}); };
  const pv = (k) => M[k]?.[3] || (Cover.FF[k] || Cover.FF.黑体).replace(/"/g, "'"), name = (k) => M[k]?.[0] || "字体没找到";
  let last = [];
  /** 选字体的面板。now 正在用的，g 看哪一组 */
  const panel = (now, open, g, all) => {
    const it = (k) => `<button data-a="ff" data-v="${k}" role="option" aria-selected="${k === now}"><b style="font-family:${pv(k)}">${Zi.H(name(k))}</b><small style="font-family:${pv(k)}">${ASK.test(k) ? "授权待确认" : /^en /.test(k) ? "Aa 2026" : M[k][3] && !/^my/.test(k) ? "必背考点26" : "必背考点"}</small></button>${M[k][1] === "我传的" ? `<button class="lk fd" data-a="fdel" data-v="${k}" aria-label="删除字体${Zi.H(name(k))}">删除这个字体</button>` : ""}`, ks = Object.keys(M), own = ks.some((k) => M[k][1] === "我传的"), gs = ["全部", ...G, ...(own ? ["我传的"] : [])], cur = gs.includes(g) ? g : "全部";
    const box = (t, l) => (l.length ? `<h4>${t}</h4>${l.map(it).join("")}` : "");
    return `<div class="fp"><button class="fpb" data-a="fopen" aria-expanded="${open}" aria-label="字体"><span style="font-family:${now ? pv(now) : "inherit"}">${now ? Zi.H(name(now)) : "原来的字体"}</span><i></i></button>${open ? `<div class="fpt">${gs.map((x) => `<button data-a="fg" data-v="${x}" aria-pressed="${x === cur}">${x}</button>`).join("")}</div><div class="fpl" role="listbox" aria-label="字体列表">${cur === "全部" ? box("刚用过", last.filter((k) => M[k])) : ""}${(cur === "全部" ? gs.slice(1) : [cur]).map((x) => box(x, ks.filter((k) => M[k][1] === x))).join("")}</div><div class="row"><label class="gh sm up">传自己的字体<input type="file" accept=".ttf,.otf,.woff,.woff2" data-font="1" aria-label="传自己的字体"></label>${all ? '<button class="gh sm" data-a="fall">整张都用这个字体</button>' : ""}</div>` : ""}</div>`;
  };
  return { M, ff, OWN, add, del, mine, raw, panel, name, pv, use: (k) => { last = [k, ...last.filter((x) => x !== k)].slice(0, 3); }, one: (k) => M[k]?.[2] === 1, two: (k) => M[k]?.[2] === 2 };
})();
