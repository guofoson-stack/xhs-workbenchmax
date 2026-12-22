import "server-only";
import { isPlaceholderKey, modelFor } from "@/lib/config";

type Part =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

interface Message {
  role: "system" | "user" | "assistant";
  content: string | Part[];
}

interface ChatOpts {
  /** 写文案的请求：用「设置」里单独填的文案模型 */
  text?: boolean;
  temperature?: number;
}

/**
 * 调用任意 OpenAI 兼容的大模型接口（通义千问 / 豆包 / DeepSeek / Claude 等）。
 * 换模型只需要改环境变量，不用改代码。
 */
export async function chat(
  messages: Message[],
  opts: ChatOpts = {}
): Promise<string> {
  const { base, key, model } = modelFor(opts.text ? "text" : "main");
  const which = opts.text ? "写文案的模型" : "大模型";
  if (isPlaceholderKey(key)) throw new Error(`还没填${which}的 API Key，请先到「设置」页填写`);
  if (!base || !model) throw new Error(`${which}的地址或模型名没填，请到「设置」页检查`);

  const res = await fetch(base.replace(/\/$/, "") + "/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, messages, temperature: opts.temperature ?? 0.7 }),
  }).catch(() => {
    throw new Error("连不上大模型接口，请检查网络，或到「设置」页检查接口地址");
  });
  if (!res.ok) {
    const text = await res.text();
    const hint =
      res.status === 401 ? "（API Key 不对，请到「设置」页检查）" :
      res.status === 402 ? "（账户余额不足，请去模型平台充值）" :
      res.status === 404 ? "（接口地址或模型名不对，请到「设置」页检查）" :
      res.status === 429 ? "（请求太频繁或额度用完，稍后再试）" : "";
    throw new Error(`模型接口报错 ${res.status}${hint}: ${text.slice(0, 200)}`);
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((c: { text?: string }) => c.text ?? "").join("");
  throw new Error("模型没有返回内容");
}

/** 从模型回复里取出 JSON（兼容包了 ```json 代码块或前后有废话的情况） */
export function parseJson<T>(raw: string): T {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  const text = fenced ? fenced[1] : raw;
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("模型没有返回 JSON：" + raw.slice(0, 200));
  return JSON.parse(text.slice(start, end + 1)) as T;
}

export async function chatJson<T>(messages: Message[], opts: ChatOpts = {}): Promise<T> {
  const raw = await chat(messages, opts);
  try {
    return parseJson<T>(raw);
  } catch {
    // 格式不对时让模型自己修一次
    const fixed = await chat(
      [
        ...messages,
        { role: "assistant", content: raw },
        { role: "user", content: "上面的输出不是合法 JSON。请只输出修正后的 JSON，不要任何解释。" },
      ],
      { ...opts, temperature: 0 }
    );
    return parseJson<T>(fixed);
  }
}
