import { Fragment, type ReactNode } from "react";

/** 把考情档案的 Markdown 排成网页。只认档案里用到的写法，不解析 HTML，所以不会带进脚本 */

export const headId = (n: number) => `h${n}`;
export interface Head {
  n: number;
  level: number;
  text: string;
}
type Refs = Record<string, string>;
interface Ctx {
  refs: Refs;
  dead: Set<string>;
}

const REF = /^\s*\[([^\]]+)\]:\s*(https?:\/\/\S+)\s*$/;
const bare = (s: string) => s.replace(/\]\([^)]*\)|\]\[[^\]]*\]/g, "").replace(/[[\]*`]/g, "");

export function headsOf(md: string): Head[] {
  let n = 0;
  return md.split(/\r?\n/).flatMap((l) => {
    const m = /^(#{1,6})\s+(.+?)\s*#*$/.exec(l);
    return m ? [{ n: n++, level: m[1].length, text: bare(m[2]) }] : [];
  });
}

const INLINE =
  /`([^`]+)`|\*\*([\s\S]+?)\*\*|\[((?:[^[\]]|\[[^[\]]*\])+)\]\((https?:\/\/(?:[^()\s]|\([^()\s]*\))+)\)|\[([^[\]]+)\]\[([^[\]]*)\]|\[([^[\]]+)\]|(https?:\/\/[^\s)\]）】｜|，。；、"”<>《》]+)|(【(?:推测|低)[^】]{0,14}】)/g;

function inline(s: string, c: Ctx): ReactNode {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of s.matchAll(INLINE)) {
    const url = m[4] ?? m[8] ?? c.refs[m[6] || m[5] || m[7]];
    let el: ReactNode;
    if (m[1]) el = <code>{m[1]}</code>;
    else if (m[2]) el = <b>{inline(m[2], c)}</b>;
    else if (m[9]) el = <span className="gs">{m[9]}</span>;
    else if (url) {
      const text = m[8] ? short(url) : inline(m[3] ?? m[5] ?? m[7], c);
      el = (
        <>
          <a href={url} target="_blank" rel="noreferrer noopener" title={m[8] ? url : undefined}>
            {text}
          </a>
          {c.dead.has(url) && <span className="off">（原网页已失效）</span>}
        </>
      );
    } else continue;
    out.push(s.slice(at, m.index), el);
    at = m.index + m[0].length;
  }
  out.push(s.slice(at));
  return out.map((x, i) => <Fragment key={i}>{x}</Fragment>);
}
const short = (u: string) => {
  const t = u.replace(/^https?:\/\/(www\.)?/, "");
  return t.length > 42 ? t.slice(0, 40) + "…" : t;
};

const cells = (l: string) =>
  l
    .trim()
    .replace(/^\||\|$/g, "")
    .split(/(?<!\\)\|/)
    .map((x) => x.trim().replace(/\\\|/g, "|"));
const LI = /^(\s*)(?:[-*+]|(\d+)[.、)])\s+(.*)$/;

interface Li {
  text: string;
  num: string;
  kids: Li[];
}
function List({ items, c }: { items: Li[]; c: Ctx }) {
  const T = items[0].num ? "ol" : "ul";
  return (
    <T start={items[0].num ? Number(items[0].num) : undefined}>
      {items.map((x, i) => (
        <li key={i}>
          {inline(x.text, c)}
          {!!x.kids.length && <List items={x.kids} c={c} />}
        </li>
      ))}
    </T>
  );
}

function blocks(lines: string[], c: Ctx, head: { n: number }): ReactNode[] {
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim() || REF.test(l) || /^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) {
      i++;
      continue;
    }
    const h = /^(#{1,6})\s+(.+?)\s*#*$/.exec(l);
    if (h) {
      const H = `h${Math.min(6, Math.max(2, h[1].length))}` as "h2";
      out.push(<H id={headId(head.n++)}>{inline(h[2], c)}</H>);
      i++;
    } else if (/^\s*\|/.test(l) && /^\s*\|?\s*:?-+:?\s*(\||$)/.test(lines[i + 1] ?? "")) {
      const top = cells(l);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && /^\s*\|/.test(lines[i]); i++) rows.push(cells(lines[i]));
      out.push(
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {top.map((x, k) => (
                  <th key={k}>{inline(x, c)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, k) => (
                <tr key={k}>
                  {top.map((_, j) => (
                    <td key={j}>{inline((r[j] ?? "").replace(/<br\s*\/?>/g, " "), c)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    } else if (/^\s*>/.test(l)) {
      const q: string[] = [];
      for (; i < lines.length && /^\s*>/.test(lines[i]); i++) q.push(lines[i].replace(/^\s*>\s?/, ""));
      out.push(<blockquote>{blocks(q, c, head).map((x, k) => <Fragment key={k}>{x}</Fragment>)}</blockquote>);
    } else if (LI.test(l)) {
      const root: Li[] = [];
      const stack: { pad: number; list: Li[] }[] = [{ pad: -1, list: root }];
      for (; i < lines.length; i++) {
        const m = LI.exec(lines[i]);
        if (!m) {
          // 缩进着接着写的，算上一条的
          if (/^\s{2,}\S/.test(lines[i]) && !/^\s*\|/.test(lines[i])) {
            const last = stack.at(-1)!.list.at(-1);
            if (last) last.text += " " + lines[i].trim();
            continue;
          }
          if (!lines[i].trim() && LI.test(lines[i + 1] ?? "")) continue;
          break;
        }
        const pad = m[1].replace(/\t/g, "    ").length;
        while (stack.length > 1 && pad < stack.at(-1)!.pad) stack.pop();
        if (pad > stack.at(-1)!.pad) stack.push({ pad, list: stack.length === 1 ? root : stack.at(-1)!.list.at(-1)!.kids });
        stack.at(-1)!.list.push({ text: m[3], num: m[2] ?? "", kids: [] });
      }
      // 编号和圆点混着写的，分成几个列表
      let from = 0;
      for (let k = 1; k <= root.length; k++)
        if (k === root.length || !!root[k].num !== !!root[from].num) {
          out.push(<List items={root.slice(from, k)} c={c} />);
          from = k;
        }
    } else {
      // 档案里一行就是一条，不并成一大段
      out.push(<p>{inline(l.trim(), c)}</p>);
      i++;
    }
  }
  return out;
}

export default function Md({ text, dead = [] }: { text: string; dead?: string[] }) {
  const lines = text.split(/\r?\n/);
  const refs: Refs = {};
  for (const l of lines) {
    const m = REF.exec(l);
    if (m) refs[m[1]] = m[2];
  }
  return (
    <div className="kqmd">
      {blocks(lines, { refs, dead: new Set(dead) }, { n: 0 }).map((x, k) => (
        <Fragment key={k}>{x}</Fragment>
      ))}
    </div>
  );
}
