"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMe } from "@/components/useMe";
import { api } from "@/lib/api";
import { KINDS, type KindName } from "@/lib/draw/meta";
import { AddExam } from "./AddExam";
import { Dlg, Err, Field, Wait, dueNext, useAct, useLoad } from "./ui";

/** 新建笔记：选考试、写什么、几点发，点开始做就配好一套，从第 2 步接着来 */
export default function NewNote({ exam, hit, onClose }: { exam?: string; hit?: { id: string; title: string }; onClose: () => void }) {
  const router = useRouter();
  const me = useMe();
  const { d, err: bad, load } = useLoad<{ exams: { id: string; name: string }[]; today: string }>("/api/wb/exams");
  const [id, setId] = useState(exam ?? "");
  const [kind, setKind] = useState<KindName>("重点笔记");
  const [due, setDue] = useState(dueNext);
  const [who, setWho] = useState("me");
  const [people, setPeople] = useState<{ id: string; name: string; active: number }[]>([]);
  const [act, busy, err] = useAct();
  const [add, setAdd] = useState(false);
  const pick = id || d?.exams[0]?.id || "";
  if (add)
    return (
      <AddExam
        onClose={() => setAdd(false)}
        onDone={(x) => {
          setId(x);
          setAdd(false);
          load();
        }}
      />
    );
  return (
    <Dlg title="新建笔记" onClose={onClose}>
      {bad && !d ? (
        <Err text={bad} retry={load} />
      ) : !d ? (
        <Wait />
      ) : !d.exams.length ? (
        <div className="st">
          <p>还没有考试。先录一个，写上考试名、城市和笔试日期。</p>
          <button className="btn" onClick={() => setAdd(true)}>
            录一个考试
          </button>
        </div>
      ) : (
        <div className="st">
          {hit && <p className="mut">参考：{hit.title}</p>}
          <Field label="考试">
            <select value={pick} onChange={(e) => (e.target.value === "+" ? setAdd(true) : setId(e.target.value))}>
              {d.exams.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
              <option value="+">录一个新的考试…</option>
            </select>
          </Field>
          <Field label="写什么">
            <select value={kind} onChange={(e) => setKind(e.target.value as KindName)}>
              {(Object.keys(KINDS) as KindName[]).map((k) => (
                <option key={k} value={k}>
                  {k}：{KINDS[k].text}
                </option>
              ))}
            </select>
          </Field>
          <Field label="几点发">
            <input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
          </Field>
          {me?.user.role === "admin" && (
            <Field label="谁做">
              <select
                value={who}
                onFocus={() => !people.length && api<{ items: typeof people }>("/api/users").then((j) => setPeople(j.items), () => {})}
                onChange={(e) => setWho(e.target.value)}
              >
                <option value="me">我来做</option>
                <option value="">先不定，谁有空谁领</option>
                {people
                  .filter((p) => p.active && p.id !== me.user.id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </Field>
          )}
          {err && <p className="bad">{err}</p>}
          <button
            className="btn"
            disabled={busy}
            onClick={() =>
              act(async () => {
                const mine = who === "me";
                const j = await api<{ id: string }>("/api/wb/notes", { json: { exam_id: pick, kind, due, note_id: hit?.id, ...(!mine && { owner_id: who }) } });
                onClose();
                router.push(mine ? `/note/${j.id}?s=2` : "/");
              })
            }
          >
            {busy ? "正在配内容…" : who === "me" ? "开始做" : "放进今日"}
          </button>
        </div>
      )}
    </Dlg>
  );
}
