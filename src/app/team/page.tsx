"use client";
import { useState } from "react";
import { useMe } from "@/components/useMe";
import { Ask, Dlg, Err, Field, Tag, Wait, toast, useAct, useLoad } from "@/components/wb/ui";
import { api } from "@/lib/api";

interface Man {
  id: string;
  name: string;
  role: "admin" | "staff";
  active: number;
}

/** 团队：谁在用、今天做了几篇 */
export default function TeamPage() {
  const me = useMe();
  if (!me) return <Wait />;
  if (me.user.role !== "admin") return <p className="card">这一页只有管理员能看。</p>;
  return <Team id={me.user.id} />;
}
function Team({ id }: { id: string }) {
  const { d, err, load } = useLoad<{ items: Man[] }>("/api/users");
  const { d: day } = useLoad<{ people: { id: string; n: number }[]; per: number }>("/api/wb/today");
  const [dlg, setDlg] = useState<{ t: "add" } | { t: "man" | "off" | "del"; m: Man } | null>(null);
  const [act, busy, bad] = useAct();
  if (!d) return err ? <Err text={err} retry={load} /> : <Wait />;
  const patch = (m: Man, json: object, say: string) =>
    act(async () => {
      await api(`/api/users/${m.id}`, { method: "PATCH", json });
      await load();
      toast(say);
    });
  const list = [...d.items.filter((m) => m.active), ...d.items.filter((m) => !m.active)];
  return (
    <>
      <div className="hd">
        <h1>团队</h1>
        <button className="btn" onClick={() => setDlg({ t: "add" })}>
          加一个人
        </button>
      </div>
      {bad && <p className="warn">{bad}</p>}
      <table className="stack">
        <thead>
          <tr>
            <th>姓名</th>
            <th>角色</th>
            <th className="r">今天</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {list.map((m) => (
            <tr key={m.id}>
              <td>
                {m.name}
                {m.id === id && "（你）"}
              </td>
              <td data-l="角色">{!m.active ? <Tag>停用了</Tag> : m.role === "admin" ? <Tag t="t1">管理员</Tag> : <Tag>同事</Tag>}</td>
              <td className="r" data-l="今天">
                {m.active && day ? `${day.people.find((p) => p.id === m.id)?.n ?? 0} / ${day.per} 篇` : ""}
              </td>
              <td className="r">
                <span className="row" style={{ justifyContent: "flex-end" }}>
                  {m.active ? (
                    <>
                      {m.id !== id && (
                        <button className="gh sm" disabled={busy} onClick={() => patch(m, { role: m.role === "admin" ? "staff" : "admin" }, m.role === "admin" ? "改成同事了" : "设为管理员了")}>
                          {m.role === "admin" ? "改成同事" : "设为管理员"}
                        </button>
                      )}
                      <button className="gh sm" onClick={() => setDlg({ t: "man", m })}>
                        改名字和密码
                      </button>
                      {m.id !== id && (
                        <button className="lk" onClick={() => setDlg({ t: "off", m })}>
                          停用
                        </button>
                      )}
                      {m.id !== id && (
                        <button className="lk" onClick={() => setDlg({ t: "del", m })}>
                          删除
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <button className="gh sm" disabled={busy} onClick={() => patch(m, { active: true }, "又能登录了")}>
                        恢复
                      </button>
                      <button className="lk" onClick={() => setDlg({ t: "del", m })}>
                        删除
                      </button>
                    </>
                  )}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {dlg?.t === "add" && <Man onClose={() => setDlg(null)} onDone={load} />}
      {dlg?.t === "man" && <Man m={dlg.m} onClose={() => setDlg(null)} onDone={load} />}
      {dlg?.t === "del" && (
        <Ask
          title={`删除 ${dlg.m.name}？`}
          text="加错了的人才用删除，删了找不回来。做过笔记的用停用，笔记都还在。"
          yes="删除"
          onClose={() => setDlg(null)}
          onYes={async () => {
            await api(`/api/users/${dlg.m.id}`, { method: "DELETE" });
            setDlg(null);
            await load();
            toast("删掉了");
          }}
        />
      )}
      {dlg?.t === "off" && (
        <Ask
          title={`停用 ${dlg.m.name}？`}
          text="停用后不能登录，做过的笔记都还在，以后可以恢复。"
          yes="停用"
          onClose={() => setDlg(null)}
          onYes={async () => {
            await api(`/api/users/${dlg.m.id}`, { method: "PATCH", json: { active: false } });
            setDlg(null);
            await load();
          }}
        />
      )}
    </>
  );
}

function Man({ m, onClose, onDone }: { m?: Man; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(m?.name ?? "");
  const [password, setPassword] = useState("");
  const [act, busy, err] = useAct();
  return (
    <Dlg title={m ? `改 ${m.name} 的名字和密码` : "加一个人"} onClose={onClose}>
      <form
        className="st"
        onSubmit={(e) => {
          e.preventDefault();
          act(async () => {
            if (m) await api(`/api/users/${m.id}`, { method: "PATCH", json: { name, ...(password && { password }) } });
            else await api("/api/users", { json: { name, password, role: "staff" } });
            toast(m ? "改好了" : `加好了，把工作台地址和密码发给${name}就能登录`);
            onDone();
            onClose();
          });
        }}
      >
        <Field label="名字，登录时用">
          <input value={name} maxLength={20} required onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={m ? "新密码，不改就空着" : "登录密码，至少 4 位"}>
          <input value={password} minLength={4} maxLength={40} required={!m} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {err && <p className="bad">{err}</p>}
        <button className="btn" disabled={busy}>
          {m ? "改好了" : "加上"}
        </button>
      </form>
    </Dlg>
  );
}
