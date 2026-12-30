/** 页面里请求接口的统一写法：出错时抛出接口返回的中文提示 */
export async function api<T = Record<string, unknown>>(url: string, opts: { method?: string; json?: unknown; form?: FormData } = {}): Promise<T> {
  const body = opts.form ?? (opts.json === undefined ? undefined : JSON.stringify(opts.json));
  const r = await fetch(url, {
    method: opts.method ?? (body === undefined ? "GET" : "POST"),
    headers: opts.json === undefined ? undefined : { "Content-Type": "application/json" },
    body,
  }).catch(() => {
    throw new Error("连不上工作台，请确认主机已开机、工作台正在运行");
  });
  const j = await r.json().catch(() => ({ error: `出错了（${r.status}）` }));
  if (!r.ok) throw new Error(j.error ?? `出错了（${r.status}）`);
  return j as T;
}
