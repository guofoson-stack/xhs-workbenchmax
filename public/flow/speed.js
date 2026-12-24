/* 测速：记下做图时慢在哪，体检页里能看到。只记数字，存在这台电脑的浏览器里，不改任何东西 */
const Sp = (() => {
  const KEY = "wb-speed", KEEP = 40;
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  const put = (e) => { try { localStorage.setItem(KEY, JSON.stringify([...read(), { ...e, at: Date.now() }].slice(-KEEP))); } catch { /* 存不下就不记 */ } };

  /* 卡住超过 0.1 秒的，一次一条 */
  let stalls = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.duration >= 100) stalls.push(Math.round(e.duration)); }).observe({ type: "longtask", buffered: true }); } catch { /* 老浏览器没有这个，就不记停顿 */ }

  /* 真从主机下载了多少。浏览器里留着的不算 */
  const wins = () => [window, parent !== window ? parent : null].filter(Boolean);
  for (const w of wins()) try { w.performance.setResourceTimingBufferSize(4000); } catch { /* 不让改就按默认的记 */ }
  const net = () => {
    const o = { n: 0, kb: 0, fontN: 0, fontKb: 0, picKb: 0 };
    for (const w of wins()) for (const e of w.performance.getEntriesByType("resource")) {
      const kb = (e.transferSize || 0) / 1024;
      if (!kb) continue;
      o.n++; o.kb += kb;
      if (/\.woff2/.test(e.name)) { o.fontN++; o.fontKb += kb; } else if (e.initiatorType === "img" || /cover-original/.test(e.name)) o.picKb += kb;
    }
    return o;
  };
  const less = (a, b) => Object.fromEntries(Object.keys(a).map((k) => [k, Math.round(a[k] - b[k])]));

  let cur = null, first = true;
  /** 做完一段记一笔：这一步待了多久，停顿了几次 */
  const close = () => {
    if (!cur) return;
    clearInterval(cur.timer);
    if (cur.open && stalls.length) put({ k: "edit", step: cur.step, secs: Math.round((performance.now() - cur.ready) / 1000), stalls: stalls.length, worst: Math.max(...stalls) });
    cur = null;
  };
  /** 换到第 s 步。ready() 说图排完了没有，pages() 说有几张 */
  const step = (s, ready, pages) => {
    close();
    if (s < 5 || s > 7) { first = false; return; }
    const whole = first && parent !== window, t0 = whole ? 0 : performance.now(), n0 = whole ? { n: 0, kb: 0, fontN: 0, fontKb: 0, picKb: 0 } : net();
    first = false; stalls = [];
    const me = (cur = { step: s, open: 0, ready: 0, timer: 0 });
    let calm = 0;
    me.timer = setInterval(() => {
      if (cur !== me) return clearInterval(me.timer);
      calm = ready() ? calm + 1 : 0;
      const now = whole ? parent.performance.now() : performance.now();
      if (calm < 3 && now - t0 < 120000) return;
      clearInterval(me.timer);
      me.open = Math.round(now - t0 - 300); me.ready = performance.now();
      put({ k: "open", step: s, ms: me.open, whole, pages: pages(), stalls: stalls.length, worst: Math.max(0, ...stalls), ...less(net(), n0) });
      stalls = [];
    }, 150);
  };
  addEventListener("pagehide", close);

  return { step, read, clear: () => localStorage.removeItem(KEY) };
})();
