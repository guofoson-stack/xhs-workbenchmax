/* 验收：量一张图有没有毛病。量的是照元素画出来的那一版（Sc.page 画的），下载的就是这一版。
   只量不改。体检页（check.html）和做图时的提醒（app.js）都用它，标准只有这一份 */
const Ck = (() => {
  const W = 1080, H = 1440;
  const rest = () => new Promise((r) => setTimeout(r, 0));

  /* ---------- 每款字体里有哪些字：看网页里登记过的字体各自管哪些字 ---------- */
  let faces = null;
  const famOf = (name) => {
    if (!faces) {
      faces = new Map();
      for (const f of document.fonts) {
        const n = f.family.replace(/["']/g, "");
        if (!faces.has(n)) faces.set(n, { raw: [], one: null, wide: [] });
        faces.get(n).raw.push(f.unicodeRange);
      }
    }
    const f = faces.get(name);
    if (f && !f.one) {
      f.one = new Set();
      for (const part of f.raw.join(",").split(",")) {
        const t = part.trim().replace(/^U\+/i, "");
        const [a, b = a] = t.includes("?") ? [t.replace(/\?/g, "0"), t.replace(/\?/g, "F")].map((h) => parseInt(h, 16)) : t.split("-").map((h) => parseInt(h, 16));
        if (b - a > 4096) f.wide.push([a, b]);
        else for (let c = a; c <= b; c++) f.one.add(c);
      }
    }
    return f;
  };
  const known = new Map();
  /** 这串字体里有没有一款带这个字。一款登记过的都没有，就会换成电脑自带的字，每台电脑不一样 */
  const hasChar = (list, cp) => {
    const key = list + cp;
    if (known.has(key)) return known.get(key);
    let any = false, ok = false;
    for (const name of list.split(",").map((s) => s.trim().replace(/["']/g, ""))) {
      const f = famOf(name);
      if (!f) continue;
      any = true;
      if (f.one.has(cp) || f.wide.some(([a, b]) => cp >= a && cp <= b)) { ok = true; break; }
    }
    known.set(key, ok || !any);
    return ok || !any;
  };

  /** 图上一个个字的位置，换算成 1080 宽的图上的坐标。字多，量几毫秒歇一下，不卡住页面 */
  const glyphs = async (root, fast) => {
    const box = root.getBoundingClientRect(), k = W / box.width, out = [], miss = new Set();
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), range = document.createRange();
    let t = performance.now();
    while (walk.nextNode()) {
      const node = walk.currentNode, el = node.parentElement, text = node.data;
      if (!text.trim() || el.closest("svg")) continue;
      const fam = getComputedStyle(el).fontFamily;
      for (let i = 0; i < text.length; ) {
        const cp = text.codePointAt(i), ch = String.fromCodePoint(cp), at = i;
        i += ch.length;
        if (!ch.trim()) continue;
        range.setStart(node, at);
        range.setEnd(node, i);
        /* 0xFFFC 是夹在句子里的图占的位置：量图的框，不量这个字 */
        const pic = cp === 0xfffc && el.matches(".fi"), r = pic ? el.getBoundingClientRect() : range.getClientRects()[0];
        if (!r || !r.width) continue;
        out.push({ ch, x0: (r.left - box.left) * k, x1: (r.right - box.left) * k, y0: (r.top - box.top) * k, y1: (r.bottom - box.top) * k });
        if (!pic && !hasChar(fam, cp)) miss.add(ch);
      }
      if (!fast && performance.now() - t > 6) { await rest(); t = performance.now(); }
    }
    return { out, miss: [...miss] };
  };

  /** 叠在一起的字。每个字上下各收掉四分之一再比：挨着的两行、上标下标不算 */
  const piled = (gl) => {
    const s = gl.map((g) => ({ ...g, a: g.y0 + (g.y1 - g.y0) / 4, b: g.y1 - (g.y1 - g.y0) / 4 })).sort((p, q) => p.a - q.a);
    const lines = new Set();
    let pairs = 0, words = "";
    for (let i = 0; i < s.length; i++)
      for (let j = i + 1; j < s.length && s[j].a < s[i].b; j++)
        if (Math.min(s[i].x1, s[j].x1) - Math.max(s[i].x0, s[j].x0) > 4) {
          pairs++;
          lines.add(Math.round(s[i].a / 24));
          if (words.length < 10) words += s[i].ch;
        }
    return { pairs, lines: lines.size, words };
  };

  /** 量一张画好的图（.pg 那一层）。pile 几行字叠在一起，over 几个字跑到图外面，miss 字体里没有的字 */
  const page = async (root, fast) => {
    const { out, miss } = await glyphs(root, fast), p = piled(out);
    const over = out.filter((g) => g.x0 < -2 || g.y0 < -2 || g.x1 > W + 2 || g.y1 > H + 2).length;
    return { n: out.length, pile: p.pairs > 2 ? p.lines : 0, near: p.pairs > 2 ? p.words : "", over, miss };
  };

  /** 有几段字、几张表画出来比排版时高（多折了一行，会压到下面的东西）。排版时量好的高度记在元素上，画出来再量一遍，高出半行就算。
      比排版时矮的不算：横线纸上带公式的段落，排版时就特意留高了，好对上横线 */
  const drift = (s, pg) => {
    const k = W / pg.getBoundingClientRect().width;
    let n = 0;
    for (const e of s.els) {
      if ((e.t !== "text" && e.t !== "table") || e.v || e.ro || !e.h) continue;
      const d = pg.querySelector(`[data-id="${e.id}"]`), half = e.t === "table" ? 14 : e.fs * (e.lh || 1.4) * 0.5;
      if (d && d.getBoundingClientRect().height * k - e.h > half) n++;
    }
    return n;
  };

  /* ---------- 照元素画出来再量 ---------- */
  let lab = null, line = Promise.resolve();
  const wait = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);
  /** s 是拆好的画面。一张一张来，共用一块看不见的台子 */
  const scene = (s, fast) => {
    const job = line.then(async () => {
      if (!lab) { lab = document.createElement("div"); lab.className = "lab"; lab.setAttribute("aria-hidden", "true"); document.body.append(lab); }
      lab.innerHTML = Sc.page(s, { px: W });
      const pg = lab.firstElementChild;
      pg.getBoundingClientRect();
      await wait(document.fonts.ready, 6000);
      await wait(Promise.all([...pg.querySelectorAll("img")].map((m) => m.decode().catch(() => {}))), 6000);
      /* 字体还在路上的时候量出来不准（先用别的字顶着，换行不一样），告诉外面等会儿再量 */
      try { return { ...(await page(pg, fast)), drift: drift(s, pg), ...(document.fonts.status === "loading" ? { cold: 1 } : {}) }; } finally { lab.innerHTML = ""; }
    });
    line = job.catch(() => {});
    return job;
  };

  /** 说成人话。r 是 page 的结果，可以再带上 gone（没放上图的字数）、torn（拆开了一道题） */
  const say = (r) => [
    r.pile ? `有 ${r.pile} 行字叠在一起` : "",
    r.over ? `有 ${r.over} 个字跑到图外面` : "",
    r.drift ? `有 ${r.drift} 段字比排版时多折了一行` : "",
    r.miss?.length ? `“${r.miss.slice(0, 6).join(" ")}”这款字体里没有，换台电脑字形可能不一样` : "",
    r.gone ? `还有 ${r.gone} 个字没放上图` : "",
    r.torn ? "有一道题比一整张图还长，后半截排到下一张去了" : "",
  ].filter(Boolean);

  const hash = (t) => { let a = 7, b = 11; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = (a * 31 + c) | 0; b = (b * 131 + c) | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };

  return { page, scene, say, hash, W, H };
})();
