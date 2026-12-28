/** 平板和备忘录的界面：图标都是自己画的线稿，24 格 */

export interface Ctx {
  /** 图上写的考试名 */
  ex: string;
  city: string;
  /** 四个页签的名字，和现在是第几个 */
  tabs: string[];
  at: number;
  /** 12月23日周三 */
  day: string;
  /** 平7 右边的标签：这份资料的几章（时政是几个月），和这张图在第几个。没有章节的不给，用上面那四个页签 */
  chs?: { list: string[]; at: number };
  /** 顶上的图和它上下挪到哪里（0 到 1）。logo 是标志：完整放着，不裁 */
  photo?: { src: string; y: number; logo?: boolean };
}
export const esc = (s: string) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export const [K, R, B, Y] = ["#1d1d1f", "#e0352b", "#2563c9", "#ffe14d"];

const I: Record<string, string> = {
  home: '<path d="M4 11 12 4l8 7v9h-5.5v-6h-5v6H4z"/>', side: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16M6 8h3M6 11.5h3M6 15h3"/>', find: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
  ai: '<path d="M4 13c1.5 5 8 7 13 2M17 15l.5 3.5M17 15l-3.5.5"/><path d="M17 3l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z"/>', view: '<path d="M18 10V4H5v16h6M8 8h7M8 12h4"/><circle cx="17" cy="17" r="1.6"/><path d="M12 17c2.5-4 7.5-4 10 0-2.5 4-7.5 4-10 0z"/>',
  las: '<rect x="3.5" y="4" width="16" height="15" rx="2" stroke-dasharray="3.2 2.6"/><path d="m11 10 9 3.5-4 1.5-1.5 4z" fill="var(--x,#3262a5)"/>',
  pen: '<path d="m5 19 1.2-4.5L16 4.5l3.5 3.5-10 10zM14 6.5l3.5 3.5"/><path d="M13 20c2-2 3 1.5 6-.5"/>', era: '<path d="m4 14 9.5-9.5 6 6L10 20zM8.5 9.5l6 6"/>',
  txt: '<path d="M5 5h14v14H5zM9 9.5V8.5h6v1M12 8.5v7M10.5 15.5h3"/><path d="M5 5h.01M19 5h.01M5 19h.01M19 19h.01" stroke-width="4"/>', stk: '<path d="M20 12a8 8 0 1 1-8-8c0 5 3 8 8 8zM12 4l8 8M8.5 14c1.5 2.5 5 2.5 6.5 1"/>',
  img: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="m4 16 4.5-4.5 4 4 3-3 5 4"/><circle cx="15.5" cy="9" r="1.2"/>', shp: '<path d="M7.5 3.5 11.5 10h-8z"/><rect x="4" y="14" width="6.5" height="6.5" rx="1"/><circle cx="17.5" cy="17.2" r="3.3"/><path d="M14 6.5h6M17.5 4l2.5 2.5L17.5 9"/>',
  dn: '<path d="m7 10 5 5 5-5"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6"/>', acc: '<path d="M4 4h5v16H4zM4 8h2.5M4 12h2.5M4 16h2.5"/><circle cx="16.5" cy="7.5" r="3.5"/><rect x="13" y="14" width="7" height="6" rx="1"/>',
  add: '<path d="M14 3H6v18h12V7zM14 3v4h4M12 10.5v6M9 13.5h6"/>', shr: '<path d="M12 15V3.5M8 7l4-3.5L16 7M5 13v7h14v-7"/>', more: '<circle cx="12" cy="12" r="9"/><path d="M8 12h.01M12 12h.01M16 12h.01" stroke-width="2.6"/>',
  undo: '<path d="M8 5 4 9l4 4M4.5 9H14a5 5 0 0 1 0 10H8"/>', redo: '<path d="m16 5 4 4-4 4M19.5 9H10a5 5 0 0 0 0 10h6"/>', nib: '<path d="m5 19 2-8 6-3 3 3-3 6zM5 19l5-5M13 8l2.5-3.5 4 4L16 11"/>', ball: '<path d="m6 13 6-8.5 5 3.5-6 8.5zM6 13l-1.5 5.5L11 16.5z" fill="var(--pc,#d6322b)" stroke="#222"/><path d="M5 21h9" stroke="var(--pc,#d6322b)" stroke-width="2.5"/>', bru: '<path d="m8 13 7-9 4 3-7 9zM8 13c-1 3-1 4-4 6 4 1 7 0 8-3"/>',
  hi: '<path d="m8 13 7-9 5 4-7 9zM8 13l-1 4 2 1.5 4-1.5M7 17l-2.5 3H9l.5-1.5"/>', pcl: '<path d="m5 19 1.2-4.5L16 4.5l3.5 3.5-10 10zM6.2 14.5l3.3 3.5M9 11.7l3.3 3.5M14 6.5l3.5 3.5"/>', cir: '<ellipse cx="12" cy="12" rx="8.5" ry="8" stroke-dasharray="3 2.5"/>', nt: '<path d="M5 4h14v11l-5 5H5zM14 20v-5h5M8 8.5h8M8 12h8"/>', tt: '<path d="M4 7V5h9v2M8.5 5v14M6.5 19h4M13 11V9.5h7.5V11M16.7 9.5V19M15 19h3.5"/>', hnd: '<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V11l5.5-4.5M11 11l6.5-1.5a1.5 1.5 0 0 1 1 2.5L14 14.5c1 4-1 6-4 6s-5-2-5.5-5L4 12.5a1.4 1.4 0 0 1 2.5-1z"/>',
  gt: '<path d="m9 5 7 7-7 7"/>', lt: '<path d="m15 5-7 7 7 7"/>', sq: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8 12h.01M12 12h.01M16 12h.01" stroke-width="2.6"/>', wav: '<path d="M2 14c4-8 7-7 10-3s6 5 10-1" stroke-width="3.2"/>', plus: '<path d="M12 5v14M5 12h14"/>', pgs: '<path d="M8 8h12v13H8zM16 8V3H4v13h4"/>',
};
const ic = (n: string, c = "") => `<svg class="ic ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${I[n]}</svg>`;
const ics = (n: string[]) => n.map((x) => ic(x)).join("");
const wifi = '<svg width="30" height="24" viewBox="0 0 30 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"><path d="M3 9c7-7 17-7 24 0M8 14.5c4-4 10-4 14 0"/><circle cx="15" cy="20" r="1.5" fill="currentColor"/></svg>';
const bat = (n: number) => `<svg width="48" height="24" viewBox="0 0 48 24"><rect x="1.5" y="1.5" width="40" height="21" rx="6.5" fill="none" stroke="currentColor" stroke-opacity=".55" stroke-width="2"/><rect x="4.5" y="4.5" width="${n * 0.34}" height="15" rx="4" fill="currentColor"/><path d="M44 8.5c3 1 3 6 0 7z" fill="currentColor" opacity=".55"/></svg>`;
const stat = (c: Ctx, n: number) => `<div class="stat"><span>21:36</span><span>${c.day}</span><u></u>${wifi}<span>${n}%</span>${bat(n)}</div>`;
const col = (a: string[], on: number) => a.map((c, i) => `<s class="${i === on ? "on" : ""}" style="background:${c}"></s>`).join("");
// GoodNotes：深蓝状态栏和页签，蓝色导航栏，下面一条浮着的白色笔栏
const gn = (c: Ctx, cs: string[], on: number) =>
  `<div class="gn">${stat(c, 88)}<div class="tabs"><div class="hm">${ic("home")}</div>${c.tabs.map((x, i) => `<div class="tab${i === c.at ? " on" : ""}"><span>${esc(x)}${i === c.at ? ic("dn") : ""}</span><em>×</em></div>`).join("")}</div><div class="nav">${ics(["side", "find", "ai", "view"])}<u></u>${ic("las")}<div class="act">${ic("pen")}</div>${ics(["era", "txt", "stk", "img", "shp"])}<div class="cd">${ic("dn")}</div><hr>${ic("mic")}${ic("acc")}<u></u>${ics(["add", "shr", "more"])}</div></div>
  <div class="pill" style="--pc:${cs[on]}">${ic("undo")}${ic("redo", "off")}<hr>${ic("nib")}<div class="sel">${ic("ball")}${ic("dn", "sm")}</div>${ic("bru")}${ic("era")}${ic("shp")}<hr><div class="wd on"><i style="height:3px"></i></div><div class="wd"><i style="height:5px"></i></div><div class="wd"><i style="height:8px"></i></div><hr>${col(cs, on)}<div class="pl">${ic("plus")}</div></div>`;
// 减轻后的顶部。A 一行蓝色导航栏；B 浅色页签加精简笔栏；C 只留一条小笔栏
const pens = (cs: string[], on: number) => `<div class="pill mini" style="--pc:${cs[on]}">${ic("undo")}${ic("redo", "off")}<hr>${ic("nib")}<div class="sel">${ic("ball")}</div>${ic("hi")}${ic("era")}<hr>${col(cs.slice(0, 5), on)}</div>`;
const lite = {
  A: () => `<div class="gn lt"><div class="nav">${ic("lt")}${ic("side")}${ic("find")}<u></u>${ic("las")}<div class="act">${ic("pen")}</div>${ics(["era", "txt", "img", "shp"])}<u></u>${ics(["add", "shr", "more"])}</div></div>`,
  B: (c: Ctx, cs: string[], on: number) => `<div class="gn pale"><div class="tabs"><div class="hm">${ic("home")}</div>${c.tabs.map((x, i) => `<div class="tab${i === c.at ? " on" : ""}"><span>${esc(x)}</span>${i === c.at ? "<em>×</em>" : ""}</div>`).join("")}</div></div>${pens(cs, on)}`,
};
const nbl = (cs: string[], on: number) => `<div class="nb one" style="--pc:${cs[on]}"><div class="row"><div class="rd">${ic("lt")}</div><div class="box"><div class="r1">${["ball", "pcl", "hi", "era", "cir", "tt"].map((x, i) => `<div class="${i ? "" : "cur"}">${ic(x)}</div>`).join("")}<hr>${col(cs, on)}</div></div><div class="rd w">${ic("undo")}${ic("sq")}</div></div></div>`;


/** 平板样式的顶部。平4 固定用另一种笔栏，不能换 */
export const topOf = (sty: string, top: string, c: Ctx) => {
  if (sty === "H4") return nbl([K, R, "#2f8f4e", B], 0);
  const cs = [K, B, R, "#2f9e58", Y];
  if (top === "A") return lite.A();
  if (top === "B") return lite.B(c, cs, 1);
  if (top === "F") return gn(c, cs, 1);
  return pens(cs, 1);
};
/* ---------- 平7 右边的彩色标签 ---------- */
/** 一章一种颜色：深的写小标题，中的做标签和标题底色，浅的做提示和表头的底 */
const TABC = [["#c9584a", "#f3b8ae", "#fdf0ed"], ["#b9791c", "#f4d196", "#fdf5e6"], ["#4f8a52", "#b5d6ae", "#eff7ed"], ["#2f7a9a", "#a5cfdf", "#ebf5f9"], ["#6f59a8", "#c4b7e2", "#f3f0fa"], ["#b04f7d", "#ecb9d0", "#fcf0f5"]];
/** 标签最多 6 个，一个名字最多 8 个字（连着的数字算一个） */
const [TAB_N, TAB_LEN] = [6, 8];
const units = (s: string) => s.match(/\d+|./gu) ?? [];
/** 章节名缩成标签上的几个字：去掉编号，太长的只留前半句 */
export const tabName = (s: string) => {
  let t = s.replace(/\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim();
  t = t.replace(/^(第[一二三四五六七八九十\d]+[部分章节篇编讲]+|[（(][一二三四五六七八九十\d]+[）)]|[一二三四五六七八九十]+、|\d+[.、．]|高频考点\d+[:：])\s*/, "").replace(/[（(][^（）()]*[）)]$|[:：]$/, "").trim() || t;
  for (const cut of [/[、，,：:；;].*$/, /(概述|概况|常识)$/, /(?<=^.{2,})[与及].*$/]) if (units(t).length > TAB_LEN) t = t.replace(cut, "").trim();
  const u = units(t);
  return u.length > TAB_LEN ? u.slice(0, TAB_LEN - 1).join("") + "…" : t;
};
/** 纸的右边露出来的标签，现在这一章的压在纸上面，别的被纸盖住一截。inner 是纸里面的东西 */
export const sidePage = (c: Ctx, inner: string) => {
  const { list, at } = c.chs ?? { list: c.tabs, at: c.at };
  const from = Math.max(0, Math.min(at - 2, list.length - TAB_N));
  const l = list.slice(from, from + TAB_N).map((t) => units(tabName(t)));
  const long = Math.max(...l.map((u) => u.length));
  const [top, gap] = [96, 12];
  const h = Math.floor(Math.min((1656 - top - 60 - gap * (l.length - 1)) / l.length, Math.max(236, long * 33 + 24)));
  const fs = Math.min(27, Math.floor((h - 20) / long / 1.2));
  const tab = l.map((u, i) => `<div class="tb${from + i === at ? " on" : ""}" style="top:${top + i * (h + gap)}px;height:${h}px;background:${TABC[(from + i) % 6][1]}"><span style="font-size:${fs}px">${u.map(esc).join("<br>")}</span></div>`);
  const [d, m, ti] = TABC[at % 6];
  return `${tab.filter((_, i) => from + i !== at).join("")}<div class="pg7" style="--h:${d};--m:${m};--ti:${ti};--ul:${m}">${pens([K, d, "#d8443a", B, m], 1)}${inner}</div>${tab[at - from] ?? ""}`;
};
/** 顶上的横幅：这个考试自己的图，或者它那个城市的地标照片。还没有照片就是一条纯色底，不印提示字（提示字会跟着下载下来，还会被标题压住）。照片多大都行，裁成一条，上下的位置在照片库里挪；标志不裁，完整放在浅底上 */
const BAN: Record<string, number> = { T1: 182, T2: 236, T3: 210 };
export const banner = (sty: string, c: Ctx, title: string) =>
  `<div class="ban${c.photo?.logo ? " lgo" : ""}">${c.photo ? (c.photo.logo ? `<div class="lgb" style="height:${BAN[sty]}px"><img src="${esc(c.photo.src)}"></div>` : `<img src="${esc(c.photo.src)}" style="display:block;width:100%;height:${BAN[sty]}px;object-fit:cover;object-position:50% ${Math.round(c.photo.y * 100)}%">`) : `<div class="noph" style="height:${BAN[sty]}px"></div>`}<div class="bt"><span data-k="X">${esc(c.ex)}</span><b data-k="T">${esc(title)}</b></div></div>`;

/* ---------- 备忘录 ---------- */
const J: Record<string, string> = {
  back: '<path d="M15 4 7 12l8 8"/>',
  undo: '<circle cx="12" cy="12" r="9.5"/><path d="M8 11h6a2.5 2.5 0 0 1 0 5h-2M10.5 8 7.5 11l3 3"/>',
  redo: '<circle cx="12" cy="12" r="9.5"/><path d="M16 11h-6a2.5 2.5 0 0 0 0 5h2M13.5 8l3 3-3 3"/>',
  share: '<path d="M12 15V3M8 6.5 12 3l4 3.5M8 10H5.5v11h13V10H16"/>',
  more: '<circle cx="12" cy="12" r="9.5"/><path d="M8 12h.01M12 12h.01M16 12h.01"/>',
  list: '<circle cx="5" cy="7" r="2.6"/><circle cx="5" cy="17" r="2.6"/><path d="M11 7h10M11 17h10"/>',
  cam: '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.6"/>',
  pen: '<circle cx="12" cy="12" r="9.5"/><path d="M8.5 17 12 6l3.5 11M10 13.5h4"/>',
  edit: '<path d="M20 12v8H4V4h9M10 14l1-3.5L19.5 2.5l2.3 2.3L13.5 13z"/>',
};
const jc = (n: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${J[n]}</svg>`;
// 手画的圈和波浪线
const ring = '<svg class="ring" viewBox="0 0 200 100" preserveAspectRatio="none" fill="none" stroke="#e0251b" stroke-width="5" stroke-linecap="round"><path vector-effect="non-scaling-stroke" d="M150 9C95-4 18 8 7 45c-9 34 55 50 108 47 52-3 84-24 79-50C189 15 128 2 74 10"/></svg>';
const wave = '<svg class="wave" viewBox="0 0 400 20" preserveAspectRatio="none" fill="none" stroke="#e0251b" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path vector-effect="non-scaling-stroke" d="M4 12Q24 0 44 11T84 11T124 10T164 12T204 10T244 12T284 9T324 12T364 9T396 8"/></svg>';
const bar = (r: string[]) => `<div class="top">${jc("back")}备忘录<u></u>${r.map((x) => (J[x] ? jc(x) : `<b>${x}</b>`)).join("")}</div>`;
export const memoHead = (sty: string, c: Ctx, title: string, sub: string) => {
  const ex = `<small data-k="X">${esc(c.ex)}</small>`;
  const t = `<strong data-k="T">${esc(title)}</strong>`;
  const line = `<div class="ex">${esc(sub)}</div>`;
  if (sty === "M3") {
    // 圈住考试名里的城市
    const i = c.city ? c.ex.indexOf(c.city) : -1;
    const small = i < 0 ? ex : `<small data-k="X">${esc(c.ex.slice(0, i))}<span class="c">${esc(c.city)}${ring}</span>${esc(c.ex.slice(i + c.city.length))}</small>`;
    return `${bar(["share", "more"])}<div class="tt">${small}<strong data-k="T">${esc(title)}${wave}</strong></div>${line}`;
  }
  if (sty === "M5") return `${bar(["undo", "redo", "share", "more", "完成"])}<div class="tt"><div class="sel">${ex}${t}</div></div>${line}`;
  return `${bar(["share", "more"])}<div class="tt">${ex}${t}</div>${line}`;
};
export const memoFoot = (sty: string) => (sty === "M5" ? "" : `<div class="ft"><div class="tool">${["list", "cam", "pen", "edit"].map(jc).join("")}</div></div>`);
