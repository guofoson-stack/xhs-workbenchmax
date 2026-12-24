/* 文字样式和文字面板：首图、次图共用。位置和宽度都按 1080 宽的图算 */
const Zi = (() => {
  const U = (v) => (v / 10.8).toFixed(3) + "cqw", H = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const YEL = "#ffe36b", fam = (f) => (Cover.FF[f] || Cover.FF.黑体).replace(/"/g, "'"), wt = (b) => (b > 1 ? b : b ? 900 : 400);
  const LABEL = Zt.M;
  /** 花字：点一下整套换上 */
  const FX = [
    ["红字", { c: "#d0202e", b: 900 }], ["涂黄", { c: "#111111", b: 700, bg: { c: "#ffe94a", k: "fill", r: 0, p: 12 } }], ["荧光笔", { h: YEL }], ["红底白字", { c: "#ffffff", b: 700, bg: { c: "#d0202e", k: "fill", r: 16, p: 24 } }],
    ["黑字白边", { c: "#111111", b: 900, st: { c: "#ffffff", w: 8 } }], ["白字黑边", { c: "#ffffff", b: 900, st: { c: "#111111", w: 7 } }], ["黄字黑边", { c: "#ffe53b", b: 900, st: { c: "#111111", w: 7 } }], ["白字投影", { c: "#ffffff", b: 700, sh: { c: "#000000", x: 3, y: 5, b: 14 } }],
    ["红笔圈", { dc: "ring" }], ["波浪线", { dc: "wave" }], ["红框", { c: "#d0202e", b: 700, bg: { c: "#d0202e", k: "line", r: 12, p: 22 } }], ["手写批注", { c: "#d4141c", b: 0, f: "行楷", ro: -4 }],
    ["便签", { c: "#333333", bg: { c: "#fff3b0", k: "fill", r: 4, p: 40 }, sh: null }], ["立体", { c: "#ffd84d", b: 900, st: { c: "#7a3d05", w: 4 }, sh: { c: "#7a3d05", x: 6, y: 7, b: 0 } }], ["渐变", { b: 900, gr: ["#e0322f", "#f39a1d"] }], ["空心", { b: 900, c: "#d0202e", ho: 1 }],
  ];
  const FXK = ["h", "bg", "st", "sh", "gr", "dc", "cv", "ho"];
  const ringBg = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 70" preserveAspectRatio="none"><path d="M150 7C95-2 14 5 6 32c-6 26 66 34 118 31 46-3 74-18 69-37C186 9 130 2 84 7" fill="none" stroke="#d4141c" stroke-width="2.500" vector-effect="non-scaling-stroke" stroke-linecap="round"/></svg>')}")`;
  const hlc = (h, dflt = YEL) => { const x = h === true || h === 1 ? dflt : h; return `background:linear-gradient(transparent 62%,${x} 62%,${x} 92%,transparent 92%);`; };
  const deco = (e) => (e.dc === "wave" ? "text-decoration:underline wavy #d4141c;text-decoration-thickness:.06em;text-underline-offset:.2em;" : e.u || e.k ? `text-decoration:${e.u ? "underline " : ""}${e.k ? "line-through" : ""};text-decoration-thickness:.06em;text-underline-offset:.2em;` : e.u === 0 || e.k === 0 ? "text-decoration:none;" : "");
  /** 几个字单独的样子 */
  const part = (e) => `${e.c ? `color:${e.c};-webkit-text-fill-color:${e.c};` : ""}${e.b != null ? `font-weight:${wt(e.b)};` : ""}${e.i != null ? `font-style:${e.i ? "italic" : "normal"};` : ""}${e.f ? `font-family:${fam(e.f)};` : ""}${e.z ? `font-size:${e.z}em;` : ""}${e.h ? hlc(e.h) : e.h === 0 ? "background:none;" : ""}${deco(e)}`;
  /** 整段的样子，inl 是夹在句子里的字 */
  const outer = (e, inl) => {
    const mv = e.x || e.y, tr = e.ro || (mv && !inl), any = mv || e.ro || e.zi != null;
    return `${e.c ? `color:${e.c};` : ""}${e.b != null ? `font-weight:${wt(e.b)};` : ""}${e.i != null ? `font-style:${e.i ? "italic" : "normal"};` : ""}${e.f ? `font-family:${fam(e.f)};` : ""}${e.a ? `text-align:${e.a};align-self:stretch;` : ""}${e.ls != null ? `letter-spacing:${e.ls / 100}em;` : ""}${e.lh ? `line-height:${e.lh / 100};` : ""}${e.op != null ? `opacity:${e.op / 100};` : ""}`
      + `${inl && (tr || e.w || e.v || e.lh) ? "display:inline-block;" : ""}${e.w ? `width:${U(e.w)};max-width:none;flex:none;white-space:normal;` : ""}${e.v ? "writing-mode:vertical-rl;" : ""}`
      + `${tr ? `transform:translate(${U(e.x || 0)},${U(e.y || 0)}) rotate(${e.ro || 0}deg);` : mv ? `left:${U(e.x || 0)};top:${U(e.y || 0)};` : ""}${any ? `position:relative;z-index:${e.zi ?? 2};` : ""}`;
  };
  const inner = (e, hc) => {
    const sh = []; let s = e.h ? hlc(e.h, hc) : "";
    if (e.bg) s += (e.bg.k === "line" ? `border:.07em solid ${e.bg.c};` : `background:${e.bg.c};`) + `border-radius:${e.bg.r / 100}em;padding:${(e.bg.p / 300).toFixed(3)}em ${e.bg.p / 100}em;-webkit-box-decoration-break:clone;box-decoration-break:clone;`;
    if (e.dc === "ring") s += `background:${ringBg} 0 0/100% 100% no-repeat;padding:.12em .4em;display:inline-block;`;
    if (e.gr) s += `background:linear-gradient(90deg,${e.gr[0]},${e.gr[1]});-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;`;
    if (e.ho) s += "-webkit-text-stroke:.035em currentColor;-webkit-text-fill-color:transparent;";
    if (e.st && e.st.w > 0) { if (e.gr || e.ho) s += `-webkit-text-stroke:${e.st.w / 50}em ${e.st.c};paint-order:stroke fill;`; else for (const r of e.st.w > 7 ? [e.st.w, e.st.w / 2] : [e.st.w]) for (let a = 0; a < 24; a++) sh.push(`${(Math.cos((a * Math.PI) / 12) * r / 100).toFixed(3)}em ${(Math.sin((a * Math.PI) / 12) * r / 100).toFixed(3)}em 0 ${e.st.c}`); }
    if (e.sh) { const q = (v) => v / 100 + "em"; if (e.gr || e.ho) s += `filter:drop-shadow(${q(e.sh.x)} ${q(e.sh.y)} ${q(e.sh.b / 2)} ${e.sh.c});`; else sh.push(`${q(e.sh.x)} ${q(e.sh.y)} ${q(e.sh.b)} ${e.sh.c}`); }
    return s + (sh.length ? `text-shadow:${sh.join(",")};` : "") + deco(e);
  };
  /** 弯曲：每个字挪一点、转一点 */
  const bend = (html, deg) => { const w = document.createElement("div"); w.innerHTML = html; const run = []; (function go(n) { for (const c of [...n.childNodes]) if (c.nodeType === 3) { const f = document.createDocumentFragment(); for (const ch of c.data) { if (ch === "\n") { f.append("\n"); run.push(null); continue; } const s = document.createElement("i"); s.textContent = ch; s.className = "bd"; f.append(s); run.push(s); } c.replaceWith(f); } else go(c); })(w);
    const lines = [[]]; run.forEach((s) => (s ? lines.at(-1).push(s) : lines.push([])));
    for (const l of lines) { const wd = l.map((s) => (/[\x00-\x7f]/.test(s.textContent) ? 0.58 : 1)), W = wd.reduce((a, b) => a + b, 0) || 1, R = W / ((Math.abs(deg) * Math.PI) / 180), g = Math.sign(deg); let p = 0; l.forEach((s, j) => { const m = p + wd[j] / 2 - W / 2, th = m / R; p += wd[j]; s.style.transform = `translate(${(R * Math.sin(th) - m).toFixed(3)}em,${(g * R * (1 - Math.cos(th))).toFixed(3)}em) rotate(${((g * th * 180) / Math.PI).toFixed(1)}deg)`; }); }
    return w.innerHTML; };
  /** 字拆成一段段：先套版式自带的标红，再套自己单独改过的几个字 */
  const segs = (txt, o, e) => {
    const css = Array(txt.length).fill(""), put = (a, b, c) => { for (let j = a; j < b; j++) css[j] += c + ";"; }, each = (w, c) => { if (w) for (let j = txt.indexOf(w); j >= 0; j = txt.indexOf(w, j + w.length)) put(j, j + w.length, c); };
    if (o.key && e.h == null) each(o.key, hlc(o.hc || YEL)); if (o.ck) each(o.ck, o.cs); if (o.tag) for (const m of txt.matchAll(/【[^】]{1,8}】/g)) put(m.index, m.index + m[0].length, "color:#a3141c");
    if (o.mk) { let out = "", c2 = [], on = 0; for (let j = 0; j < txt.length; j++) { const ch = txt[j]; if (ch === "【" && txt.indexOf("】", j) > 0) { on = 1; continue; } if (ch === "】" && on) { on = 0; continue; } out += ch; c2.push(css[j] + (on ? o.mk + ";" : "")); } txt = out; css.splice(0, css.length, ...c2); }
    for (const r of e.rg || []) put(Math.max(0, r.p[0]), Math.min(txt.length, r.p[1]), part(r));
    let h = "", j = 0; while (j < txt.length) { let q = j + 1; while (q < txt.length && css[q] === css[j]) q++; const x = H(txt.slice(j, q)); h += css[j] ? `<span style="${css[j]}">${x}</span>` : x; j = q; }
    return h;
  };
  /** 一段字。fs 是写好单位的字号，sel 是 { k: 选中的那段, t: 是不是在打字 } */
  const el = (k, txt, fs, css, e, o = {}, sel = null) => {
    if (e.del) return ""; const on = sel?.k === k, ty = on && sel.t && !e.lk; let h = segs(txt, o, e); if (e.cv && !ty) h = bend(h, e.cv);
    return `<span class="t${on ? " on" : ""}${e.lk ? " lk1" : ""}" data-k="${k}" style="font-size:${fs};${css};${outer(e, o.inl)}">${o.pre ? `<span class="pf">${o.pre}</span>` : ""}<span class="tx" ${ty ? 'contenteditable="plaintext-only" role="textbox" aria-label="改字"' : ""} style="${o.ul ? "text-decoration:underline;text-underline-offset:.22em;text-decoration-thickness:.07em;" : ""}${/white-space:nowrap/.test(css) && !e.w ? "white-space:nowrap;" : ""}${inner(e, o.hc)}">${h}</span></span>`;
  };
  /** 自己加的字，从左上角量位置 */
  const adds = (l, get, sel) => (l || []).map((x, j) => (x == null ? "" : `<span class="ad" style="z-index:${get(j).zi ?? 5}">${el(`add.${j}`, x, U(60 * (get(j).z || 1)), `font-family:${fam("黑体")};color:#111;line-height:1.4;display:block`, get(j), {}, sel)}</span>`)).join("");
  /** 打了字以后，单独改过的那几个字跟着挪 */
  const shift = (rg, a, b) => { let p = 0, z = 0; while (p < a.length && p < b.length && a[p] === b[p]) p++; while (z < a.length - p && z < b.length - p && a[a.length - 1 - z] === b[b.length - 1 - z]) z++; const end = a.length - z, d = b.length - a.length, at = (v, tail) => (v <= p && !(tail && v === p && end > p && 0) ? v : v >= end ? v + d : tail ? end + d : p); return rg.map((r) => ({ ...r, p: [at(r.p[0], 0), at(r.p[1], 1)] })).filter((r) => r.p[1] > r.p[0]); };
  const NEW = { 标题: ["加个标题", { z: 1.6, b: 900 }], 正文: ["点这里打字", { z: 0.75 }], 红字: ["重点看这里", { z: 1, b: 900, c: "#d0202e" }], 批注: ["这里常考", { z: 1.1, c: "#d4141c", f: "行楷", ro: -4 }], 标签: ["必背", { z: 0.7, b: 700, c: "#ffffff", bg: { c: "#d0202e", k: "fill", r: 16, p: 24 } }] };
  const SW = ["#111111", "#666666", "#ffffff", "#d0202e", "#e8487f", "#c4500c", "#ffd84d", "#1f8049", "#1f5fa8", "#5a35b5"], HI = ["#ffe36b", "#ffc9da", "#bfe6ff", "#c9f2c4", "#ffd0a6"];

  /* ---------- 面板 ---------- */
  const ico = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const IC = { left: "M4 6h16M4 10h10M4 14h16M4 18h10", center: "M4 6h16M7 10h10M4 14h16M7 18h10", right: "M4 6h16M10 10h10M4 14h16M10 18h10", justify: "M4 6h16M4 10h16M4 14h16M4 18h16", dot: "M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01", num: "M10 6h10M10 12h10M10 18h10M4 4.500 5.500 4v4M4 11h2.500L4 14.500h2.500M4 17h2l-1 1.500a1 1 0 1 1-1 1.500", ver: "M7 4v16M12 4v16M17 4v16M4 17l3 3 3-3",
    L: "M4 4v16M8 7h12v4H8zM8 14h7v4H8z", CX: "M12 3v18M5 7h14v4H5zM8 14h8v4H8z", R: "M20 4v16M4 7h12v4H4zM9 14h7v4H9z", T: "M4 4h16M7 8h4v12H7zM14 8h4v7h-4z", CY: "M3 12h18M7 5h4v14H7zM14 8h4v8h-4z", B: "M4 20h16M7 4h4v12H7zM14 9h4v7h-4z",
    copy: "M8 8h12v12H8zM4 16V4h12", brush: "M5 4h12v5H5zM17 6h3v6h-9v3M10 15h3v6h-3z", lock: "M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3", bin: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13", up: "M12 20V5M6 11l6-6 6 6", down: "M12 4v15M6 13l6 6 6-6", undo: "M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3", redo: "m16 5 4 4-4 4M20 9H10a5 5 0 0 0 0 10h3" };
  const ib = (a, v, i, t, on, x = "") => `<button class="ib" data-a="${a}" data-v="${H(v)}" aria-label="${t}" title="${t}" ${on != null ? `aria-pressed="${!!on}"` : ""} ${x}>${IC[i] ? ico(`<path d="${IC[i]}"/>`) : i}</button>`;
  const num = (l, k, v, a, b, st = 1, un = "") => `<div class="sl"><span>${l}</span><input type="range" data-e="${k}" min="${a}" max="${b}" step="${st}" value="${v}" aria-label="${l}"><input type="number" data-e="${k}" min="${a}" max="${b}" step="${st}" value="${v}" aria-label="${l}数值"><i>${un}</i></div>`;
  const cols = (l, a, now, L = SW, off = "") => `<div class="cl"><span>${l}</span><div>${off ? `<button class="no" data-a="${a}" data-v="" aria-label="${l}不要" title="不要" aria-pressed="${!now}"></button>` : ""}${L.map((c) => `<button data-a="${a}" data-v="${c}" style="background:${c}" aria-label="${l} ${c}" aria-pressed="${now === c}"></button>`).join("")}<label class="pk" title="自己选颜色"><input type="color" data-e="${a}" value="${/^#[0-9a-f]{6}$/i.test(now) ? now : "#d0202e"}" aria-label="自己选${l}"></label></div></div>`;
  const sw = (l, k, on, inside) => `<div class="fxr"><button class="tg" data-a="fxon" data-v="${k}" aria-pressed="${!!on}"><b>${l}</b><i></i></button>${on ? inside : ""}</div>`;
  /** q：{ e 这段的设置, s 现在看到的样子, part 选中了几个字, many 选了几段, tab, add 是不是自己加的字 } */
  const panel = (q) => {
    const { e, s, tab } = q, tabs = `<div class="tabs" role="tablist">${[["base", "文字"], ["fx", "花字和特效"], ["pos", "位置"]].map(([k, t]) => `<button role="tab" data-a="tab" data-v="${k}" aria-selected="${k === tab}">${t}</button>`).join("")}</div>`;
    const base = `${Zt.panel(s.f, q.fo, q.fg, q.all)}
      <div class="r2"><div class="stp"><button data-a="size" data-v="-2" aria-label="字小一点">−</button><input type="number" data-e="px" value="${q.mix ? "" : s.px}" placeholder="多种" min="10" max="400" aria-label="字号"><button data-a="size" data-v="2" aria-label="字大一点">+</button></div><select data-e="b" aria-label="粗细" ${Zt.one(s.f) ? 'disabled title="这个字体只有一种粗细"' : ""}>${(Zt.one(s.f) ? [[s.b, "一种粗细"]] : Zt.two(s.f) ? [[400, "常规"], [900, "加粗"]] : [[400, "常规"], [500, "中等"], [700, "加粗"], [900, "特粗"]]).map(([v, t]) => `<option value="${v}" ${v === s.b || (Zt.two(s.f) && v === (s.b > 550 ? 900 : 400)) ? "selected" : ""}>${t}</option>`).join("")}</select></div>
      <div class="ibs">${ib("tog", "b", "<b>B</b>", "加粗", s.b > 600 && !Zt.one(s.f), Zt.one(s.f) ? "disabled" : "")}${ib("tog", "i", "<em>I</em>", "斜体", s.i)}${ib("tog", "u", "<u>U</u>", "下划线", s.u)}${ib("tog", "k", "<s>S</s>", "删除线", s.k)}${ib("list", "dot", "dot", "加圆点")}${ib("list", "num", "num", "加编号")}${ib("tog", "v", "ver", "竖着排", e.v)}</div>
      <div class="ibs">${["left", "center", "right", "justify"].map((v) => ib("al", v, v, { left: "靠左", center: "居中", right: "靠右", justify: "两端对齐" }[v], s.a === v)).join("")}</div>
      ${cols("字色", "col", s.c)}${cols("荧光笔", "hi", s.h, HI, 1)}
      ${num("字间距", "ls", s.ls, -10, 100)}${num("行间距", "lh", s.lh, 80, 300, 5, "%")}${num("不透明", "op", e.op ?? 100, 10, 100, 5, "%")}`;
    const fx = `<div class="fxg">${FX.map(([n, x], j) => `<button data-a="fx" data-v="${j}" title="${n}" class="${/^#fff/.test(x.c || "") && !x.bg ? "dk" : ""}"><span style="${outer({ ...x, x: 0, ro: 0 })}"><span style="${inner(x)}">${n.length > 3 ? n.slice(0, 4) : n}</span></span></button>`).join("")}</div><button class="lk" data-a="fx" data-v="">去掉特效</button>
      ${sw("描边", "st", e.st, e.st ? cols("颜色", "stc", e.st.c) + num("粗细", "st.w", e.st.w, 1, 20) : "")}
      ${sw("阴影", "sh", e.sh, e.sh ? cols("颜色", "shc", e.sh.c) + num("左右", "sh.x", e.sh.x, -30, 30) + num("上下", "sh.y", e.sh.y, -30, 30) + num("模糊", "sh.b", e.sh.b, 0, 40) : "")}
      ${sw("底色", "bg", e.bg, e.bg ? cols("颜色", "bgc", e.bg.c) + `<div class="ibs">${ib("bgk", "fill", "填满", "底色填满", e.bg.k !== "line")}${ib("bgk", "line", "只留框", "底色只留框", e.bg.k === "line")}</div>` + num("圆角", "bg.r", e.bg.r, 0, 80) + num("边距", "bg.p", e.bg.p, 0, 100) : "")}
      ${sw("渐变色", "gr", e.gr, e.gr ? cols("左边", "gr0", e.gr[0]) + cols("右边", "gr1", e.gr[1]) : "")}
      ${sw("弯曲", "cv", e.cv, e.cv ? num("弧度", "cv", e.cv, -180, 180, 5, "°") : "")}`;
    const pos = `<div class="cl"><span>对齐到整张图</span></div><div class="ibs">${[["L", "靠左边"], ["CX", "左右居中"], ["R", "靠右边"], ["T", "靠顶上"], ["CY", "上下居中"], ["B", "靠底下"]].map(([v, t]) => ib("ali", v, v, t)).join("")}</div>
      ${num("旋转", "ro", e.ro || 0, -180, 180, 1, "°")}${num("宽度", "w", s.w, 60, 1080, 10)}
      <div class="ibs"><span class="mut" style="align-self:center;margin-right:4px">叠放</span>${ib("lay", 1, "up", "往上一层")}${ib("lay", -1, "down", "往下一层")}</div><p class="mut">图上四个角能拉大小，右边能拉宽窄，下面的圆点能转方向。拖的时候会自动对齐，按住 Alt 就不吸附。</p>`;
    return `<section class="tp"><div class="row sp"><h3>${q.many > 1 ? `选了 ${q.many} 样，一起改` : q.part ? `只改选中的 ${q.part} 个字` : "改这段字"}</h3><div class="ibs t0">${ib("brush", "", "brush", "格式刷，点一下再点别的字", q.br)}${ib("dup", "", "copy", "复制一份")}${ib("lock", "", "lock", e.lk ? "解锁" : "锁住，不会误碰", e.lk)}${ib("cdel", "", "bin", "删掉")}</div></div>
      ${e.lk ? '<p class="mut">这段锁住了，点上面的锁解开再改。</p>' : `${tabs}<div class="tb1">${tab === "fx" ? fx : tab === "pos" ? pos : base}</div><button class="lk" data-a="corig" ${q.can ? "" : "disabled"}>${q.back}</button>`}</section>`;
  };
  return { U, IC, bend, el, adds, segs, shift, outer, inner, panel, ib, FX, FXK, NEW, LABEL, YEL, H };
})();
