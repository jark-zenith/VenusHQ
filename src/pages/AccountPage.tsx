import { useState } from "react";
import { Page, Breadcrumb } from "../components/Shell";
import { RequireRole } from "../components/RequireRole";
import { AvatarEditor } from "../components/AvatarEditor";
import { patch, post, setSessionUser, type User } from "../lib/platform";
import { saveIdentity, type Avatar } from "../lib/prefs";
import { navigate } from "../lib/router";

export default function AccountPage() {
  return <RequireRole role="client">{(u) => <Account user={u} />}</RequireRole>;
}

function Account({ user }: { user: User }) {
  const p = user.persona as unknown as Avatar & { aura?: boolean; badge?: string };
  const [name, setName] = useState(user.name);
  const [avatar, setAvatar] = useState<Avatar>({ skin: p.skin, hair: p.hair ?? "#141414", hairStyle: p.hairStyle ?? "short", outfit: p.outfit, accent: p.accent, build: p.build ?? "regular", attire: p.attire ?? "suit" });
  const [aura, setAura] = useState(p.aura !== false);
  const [msg, setMsg] = useState<string | null>(null);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pwMsg, setPwMsg] = useState<string | null>(null);

  const save = async () => {
    setMsg(null);
    try {
      const r = await patch<{ user: User }>("/api/auth/me", { name, persona: { ...avatar, aura } });
      setSessionUser(r.user);
      saveIdentity({ name: r.user.name, avatar }); // meetings use the same persona
      setMsg("Saved. Your persona is used in the city and in meetings.");
    } catch (e) { setMsg((e as Error).message); }
  };
  const changePw = async (e: React.FormEvent) => {
    e.preventDefault(); setPwMsg(null);
    if (pw.next !== pw.confirm) return setPwMsg("The new passwords do not match.");
    try { await post("/api/auth/password", { current: pw.current, next: pw.next }); setSessionUser(null); navigate("/login"); }
    catch (e2) { setPwMsg((e2 as Error).message); }
  };

  return (
    <Page>
      <Breadcrumb items={[{ label: "Venus Tower", to: "/reception" }, { label: "Account" }]} />
      <p className="eyebrow">{user.role === "ceo" ? "Founder & CEO" : user.role === "employee" ? `${user.department ?? "Team"}${user.title ? " · " + user.title : ""}` : "Client"}</p>
      <h1 className="display mt-2 text-3xl">Account & persona</h1>
      <section className="panel mt-6 space-y-4 p-5">
        <div><label className="label" htmlFor="nm">Display name</label><input id="nm" className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></div>
        <AvatarEditor name={name} avatar={avatar} onChange={setAvatar} />
        {user.role === "ceo" && (
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 accent-[var(--vhq-red)]" checked={aura} onChange={(e) => setAura(e.target.checked)} /> <span><strong>CEO signature aura</strong>: a red and silver halo plus a lapel pin, so people recognise the CEO in the city and in meetings.</span></label>
        )}
        <div className="flex items-center gap-3"><button className="btn-primary" onClick={save}>Save persona</button>{msg && <p className="text-sm text-mist">{msg}</p>}</div>
      </section>
      <section className="panel mt-6 p-5">
        <h2 className="font-semibold">Change password</h2>
        <form onSubmit={changePw} className="mt-3 grid gap-3 sm:grid-cols-3">
          <input type="password" className="field" placeholder="Current" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" aria-label="Current password" />
          <input type="password" className="field" placeholder="New (10+ chars)" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" aria-label="New password" />
          <input type="password" className="field" placeholder="Repeat new" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" aria-label="Repeat new password" />
          <div className="sm:col-span-3 flex items-center gap-3"><button className="btn-ghost">Update password</button>{pwMsg && <p className="text-sm text-danger">{pwMsg}</p>}</div>
        </form>
        <p className="mt-2 text-xs text-mist">Changing your password signs you out everywhere.</p>
      </section>
    </Page>
  );
}
