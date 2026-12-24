/* ---------- 押题：每张图放哪几道题 ----------
   像正式卷子那样，一张图取连着的一段题，不同的图尽量从不同的模块开始；一个模块排不满，就接着排下一个模块。
   d.order 是能用的题，按卷子顺序；d.starts 是每张图从哪一题开始；d.fix 是已经定下来的题；d.nofill 是删过题、不再补的那几张。
   没有 d.starts 的是以前存的图，按原来的办法排 */

/** 一张图大概占几道题。只用来让几个起点别挨得太近 */
const RUN = 8,
  /** 下一道放不下时，再往后看几道，还放不下就停 */
  AHEAD = 1;

/** 抽题：给每张图随机挑一个起点。已经用过的题跳过，所以同事之间是一段一段错开的 */
export function drawRuns(qs, secs, skip, pages) {
  const free = qs.filter((q) => !q.skip && secs.includes(q.sec) && !skip(q.src)),
    order = free.map((q) => q.src).sort((a, b) => a - b),
    mods = {};
  for (const q of free) (mods[q.sec] ??= { gaps: [[]], n: 0 }).gaps[0].push(q.src);
  const long = (m) => m.gaps.reduce((a, g) => (g.length > a.length ? g : a), []),
    starts = [];
  for (let p = 0; p < pages; p++) {
    const m = Object.values(mods)
      .filter((x) => long(x).length)
      .map((x) => [Math.min(long(x).length, RUN) - x.n * 100 + Math.random() * 6, x])
      .sort((a, b) => b[0] - a[0])[0]?.[1];
    if (!m) break;
    const g = long(m),
      at = Math.floor(Math.random() * (Math.max(0, g.length - RUN) + 1));
    starts.push(g[at]);
    m.gaps = m.gaps.filter((x) => x !== g).concat([g.slice(0, at), g.slice(at + RUN)]);
    m.n++;
  }
  return { order, starts: starts.sort((a, b) => a - b) };
}

/** 定下每张图放哪几道题。can(题, 第几张) 说这些题一张放不放得下 */
export function planPages(d, can) {
  const has = (s) => !!d.qs[s],
    asc = (a, b) => a - b,
    fixed = new Set((d.fix || []).flat()),
    plan = [],
    lost = [];
  let pool = d.order.filter((s) => has(s) && !fixed.has(s));
  // 自己选的题：按顺序一道不漏，张数不限
  if (d.mode === "pick") {
    for (let p = 0; pool.length; p++) {
      const on = [pool.shift()];
      while (pool.length && can([...on, pool[0]], p)) on.push(pool.shift());
      plan.push(on);
    }
    return { plan, lost };
  }
  for (let p = 0; p < d.pages; p++) {
    let on = [];
    for (const s of (d.fix?.[p] || []).filter(has))
      if (!on.length || can([...on, s], p)) on.push(s);
      else lost.push(s);
    if (!d.nofill?.includes(p)) {
      const from = on.length ? Math.max(...on) : (d.starts?.[p] ?? 0),
        // 从起点往后排；后面没有了，再往前补
        list = d.starts ? [...pool.filter((s) => s >= from), ...pool.filter((s) => s < from).reverse()] : pool;
      let miss = 0;
      for (const s of list) {
        if (miss > (d.starts ? AHEAD : 13)) break;
        const t = [...on, s].sort(asc);
        if (can(t, p) || (!d.starts && !on.length)) {
          on = t;
          if (d.starts) miss = 0;
        } else if (on.length || !d.starts) miss++;
      }
      pool = pool.filter((s) => !on.includes(s));
    }
    if (!on.length) break;
    plan.push(on.sort(asc));
  }
  return { plan, lost };
}
