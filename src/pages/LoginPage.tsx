import { useEffect, useState } from "react";
import { Page } from "../components/Shell";
import { Link, navigate, useLocation } from "../lib/router";
import { post, setSessionUser, useSession, useSite, type User } from "../lib/platform";

type Tab = "signin" | "register" | "join";

export default function LoginPage() {
  const { search } = useLocation();
  const q = new URLSearchParams(search);
  const site = useSite();
  const { user } = useSession();
  const [tab, setTab] = useState<Tab>((q.get("tab") as Tab) || (q.get("code") ? "join" : "signin"));
  const [f, setF] = useState({ name: "", email: "", password: "", confirm: "", code: q.get("code") ?? "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const next = q.get("next") && q.get("next")!.startsWith("/") && !q.get("next")!.startsWith("//") ? q.get("next")! : null;

  useEffect(() => { setErr(null); }, [tab]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const home = (u: User) => next ?? (u.role === "ceo" ? "/admin" : u.role === "employee" ? "/workspace" : "/portal");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    if (tab !== "signin" && f.password !== f.confirm) return setErr("The passwords do not match.");
    setBusy(true);
    try {
      const path = tab === "signin" ? "/api/auth/login" : tab === "register" ? "/api/auth/register" : "/api/auth/join";
      const body = tab === "signin" ? { email: f.email, password: f.password } : tab === "register" ? { name: f.name, email: f.email, password: f.password } : { code: f.code, name: f.name, email: f.email, password: f.password };
      const r = await post<{ user: User }>(path, body);
      setSessionUser(r.user);
      navigate(home(r.user), { replace: true });
    } catch (e2) { setErr((e2 as Error).message); } finally { setBusy(false); }
  };

  if (user) return (
    <Page>
      <div className="panel mx-auto max-w-md p-6 text-center">
        <p>You're signed in as <strong>{user.name}</strong> ({user.role}).</p>
        <Link to={home(user)} className="btn-primary mt-4">Continue</Link>
      </div>
    </Page>
  );

  const tabs: [Tab, string][] = [["signin", "Sign in"], ["register", "New client"], ["join", "Employee invite"]];
  return (
    <Page>
      <div className="mx-auto max-w-md">
        <p className="eyebrow">VenusHQ access</p>
        <h1 className="display mt-2 text-3xl">Welcome to Venus Tower</h1>
        <p className="mt-2 text-sm text-mist">Visitors can explore without an account. Clients sign up to track enquiries. Team members join with an invitation code from the CEO.</p>
        <div className="panel mt-6 p-1">
          <div role="tablist" className="grid grid-cols-3 gap-1">
            {tabs.filter(([t]) => t !== "register" || site?.registration !== false).map(([t, l]) => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-xl px-2 py-2 text-sm ${tab === t ? "bg-ink-3 text-paper" : "text-mist hover:text-paper"}`}>{l}</button>
            ))}
          </div>
          <form onSubmit={submit} className="space-y-3 p-5">
            {tab === "join" && <div><label className="label" htmlFor="code">Invitation code</label><input id="code" className="field font-mono uppercase" value={f.code} onChange={set("code")} placeholder="VEN-XXXX-XXXX" required /></div>}
            {tab !== "signin" && <div><label className="label" htmlFor="name">Full name</label><input id="name" className="field" value={f.name} onChange={set("name")} required maxLength={60} autoComplete="name" /></div>}
            <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" className="field" value={f.email} onChange={set("email")} required autoComplete="email" /></div>
            <div><label className="label" htmlFor="pw">Password</label><input id="pw" type="password" className="field" value={f.password} onChange={set("password")} required autoComplete={tab === "signin" ? "current-password" : "new-password"} /></div>
            {tab !== "signin" && <div><label className="label" htmlFor="pw2">Confirm password</label><input id="pw2" type="password" className="field" value={f.confirm} onChange={set("confirm")} required autoComplete="new-password" /><p className="mt-1 text-[11px] text-mist">At least 10 characters with letters and numbers.</p></div>}
            {err && <p className="text-sm text-danger" role="alert">{err}</p>}
            <button className="btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : tab === "signin" ? "Sign in" : tab === "register" ? "Create client account" : "Join the team"}</button>
            {tab === "register" && <p className="text-[11px] text-mist">Client accounts can request services and follow enquiry updates. Staff and admin access is never granted through sign-up.</p>}
          </form>
        </div>
        <p className="mt-4 text-center text-xs text-mist">Just looking around? <Link to="/?explore=1" className="text-paper hover:text-brand">Explore the city</Link> or <Link to="/reception" className="text-paper hover:text-brand">visit reception</Link>.</p>
      </div>
    </Page>
  );
}
