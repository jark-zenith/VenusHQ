import { useEffect, useState, type ReactNode } from "react";
import { Page } from "../components/Shell";
import { RequireRole } from "../components/RequireRole";
import { EnquiryManager } from "../components/EnquiryManager";
import { CopyButton } from "../components/Invitation";
import { applyTheme, type Theme } from "../lib/brand";
import { del, get, kes, loadSite, patch, post, put, when, type Enquiry, type Movie, type Service, type User } from "../lib/platform";
import { useLocation, navigate } from "../lib/router";

const TABS = [
  ["overview", "Overview"], ["enquiries", "Enquiries"], ["people", "Users & employees"], ["invites", "Invitations"], ["assignments", "Assignments"],
  ["services", "Services"], ["announcements", "Announcements"], ["billboards", "Billboards"], ["locations", "City locations"], ["movies", "Movie Shop"],
  ["gemma", "Gemma"], ["theme", "Theme & contacts"], ["city", "City & security"], ["audit", "Audit log"], ["health", "System health"],
] as const;
type Tab = (typeof TABS)[number][0];

export default function AdminPage() {
  return <RequireRole role="ceo">{(u) => <ControlCentre user={u} />}</RequireRole>;
}

function ControlCentre({ user }: { user: User }) {
  const { search } = useLocation();
  const tab = (new URLSearchParams(search).get("tab") as Tab) || "overview";
  return (
    <Page wide gemma={false}>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1">
          <p className="eyebrow text-red">CEO Control Centre</p>
          <h1 className="display mt-1 text-3xl">Venus Tower command</h1>
          <p className="mt-1 text-sm text-mist">Signed in as {user.name}. Every change here is saved in the local database and recorded in the audit log.</p>
        </div>
      </div>
      <div className="brand-rule mt-4" />
      <div className="mt-6 grid gap-6 lg:grid-cols-[210px_1fr]">
        <nav className="flex gap-1 overflow-x-auto lg:sticky lg:top-20 lg:flex-col lg:self-start" aria-label="Control Centre sections">
          {TABS.map(([k, l]) => <button key={k} onClick={() => navigate(`/admin?tab=${k}`, { replace: true })} className={`whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm ${tab === k ? "bg-ink-3 text-paper" : "text-mist hover:text-paper"}`} aria-current={tab === k ? "page" : undefined}>{l}</button>)}
        </nav>
        <div className="min-w-0">
          {tab === "overview" && <Overview />}
          {tab === "enquiries" && <Enquiries />}
          {tab === "people" && <People />}
          {tab === "invites" && <Invites />}
          {tab === "assignments" && <Assignments />}
          {tab === "services" && <Services />}
          {tab === "announcements" && <Crud table="announcements" fields={[["title", "Title"], ["body", "Message", "textarea"], ["audience", "Audience", ["public", "staff"]], ["pinned", "Pinned", "bool"], ["published", "Published", "bool"]]} note="Public announcements show in the Announcements Hall, on billboards and to everyone; staff announcements only to team members." />}
          {tab === "billboards" && <Crud table="billboards" fields={[["kind", "Kind", ["services", "website", "announcement", "social", "custom"]], ["title", "Headline"], ["body", "Sub-line"], ["url", "Link (https:// or /path)"], ["sort", "Order", "number"], ["active", "Active", "bool"]]} note="Billboards rotate on the Venus Tower plaza screen and are clickable in the city. VenusHQ never posts to social media." />}
          {tab === "locations" && <Crud table="locations" fields={[["name", "Name"], ["kind", "Kind", ["entrance", "shop", "billboard", "landmark", "park", "custom"]], ["x", "X (m east)", "number"], ["z", "Z (m south)", "number"], ["description", "Description", "textarea"], ["public", "Public", "bool"]]} note="Points of interest in the walkable city. Coordinates are metres from the CBD origin; the Venus site is around (-645, 586)." />}
          {tab === "movies" && <Movies />}
          {tab === "gemma" && <Gemma />}
          {tab === "theme" && <ThemeContacts />}
          {tab === "city" && <CitySecurity />}
          {tab === "audit" && <Audit />}
          {tab === "health" && <Health />}
        </div>
      </div>
    </Page>
  );
}

function useLoad<T>(path: string): [T | null, (v: T) => void, string | null, () => void] {
  const [v, setV] = useState<T | null>(null); const [err, setErr] = useState<string | null>(null);
  const load = () => { get<T>(path).then(setV).catch((e) => setErr(e.message)); };
  useEffect(load, [path]);
  return [v, setV, err, load];
}
const Card = ({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) => (
  <section className="panel p-5"><div className="mb-3 flex items-center gap-3"><h2 className="flex-1 font-semibold">{title}</h2>{action}</div>{children}</section>
);
const Err = ({ e }: { e: string | null }) => (e ? <p className="text-sm text-danger" role="alert">{e}</p> : null);

function Overview() {
  const [d, , err] = useLoad<{ counts: Record<string, number>; recentEnquiries: { id: string; ref: string; name: string; serviceKey: string; status: string; createdAt: number }[]; recentAudit: { at: number; actorRole: string; action: string; target: string }[] }>("/api/admin/overview");
  if (!d) return <Err e={err} />;
  const stats: [string, number, string][] = [["New enquiries", d.counts.enquiriesNew, "enquiries"], ["Open enquiries", d.counts.enquiriesOpen, "enquiries"], ["Employees", d.counts.employees, "people"], ["Clients", d.counts.clients, "people"], ["Active invites", d.counts.invitesActive, "invites"], ["Meetings stored", d.counts.meetings, "health"]];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {stats.map(([l, n, t]) => <button key={l} onClick={() => navigate(`/admin?tab=${t}`, { replace: true })} className="panel p-4 text-left hover:border-brand/60"><p className="text-xs text-mist">{l}</p><p className="display mt-1 text-3xl">{n}</p></button>)}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Latest enquiries">{d.recentEnquiries.length ? <ul className="space-y-2 text-sm">{d.recentEnquiries.map((e) => <li key={e.id} className="flex gap-2"><span className="font-mono text-xs text-mist">{e.ref}</span><span className="flex-1">{e.name} · {e.serviceKey}</span><span className="chip">{e.status}</span></li>)}</ul> : <p className="text-sm text-mist">None yet.</p>}</Card>
        <Card title="Recent activity"><ul className="space-y-1.5 text-xs">{d.recentAudit.map((a, i) => <li key={i} className="flex gap-2"><span className="text-mist">{when(a.at)}</span><span className="flex-1">{a.action}</span><span className="text-mist">{a.actorRole}</span></li>)}</ul></Card>
      </div>
    </div>
  );
}

function Enquiries() {
  const [d, setD, err] = useLoad<{ enquiries: Enquiry[]; staff: { id: string; name: string }[] }>("/api/admin/enquiries");
  if (!d) return <Err e={err} />;
  return <Card title="All enquiries"><EnquiryManager items={d.enquiries} staff={d.staff} isCeo onChange={(n) => setD({ ...d, enquiries: d.enquiries.map((e) => (e.id === n.id ? n : e)) })} /></Card>;
}

function People() {
  const [d, setD, err] = useLoad<{ users: User[]; departments: string[] }>("/api/admin/users");
  const [filter, setFilter] = useState<"all" | "employee" | "client">("all");
  const [e2, setE2] = useState<string | null>(null);
  if (!d) return <Err e={err} />;
  const update = async (id: string, body: Partial<User>) => { setE2(null); try { const r = await patch<{ user: User }>(`/api/admin/users/${id}`, body); setD({ ...d, users: d.users.map((u) => (u.id === id ? { ...u, ...r.user } : u)) }); } catch (x) { setE2((x as Error).message); } };
  return (
    <Card title="Users, employees & clients" action={<div className="flex gap-1">{(["all", "employee", "client"] as const).map((f) => <button key={f} className={`chip ${filter === f ? "border-brand text-paper" : ""}`} onClick={() => setFilter(f)}>{f === "all" ? "All" : f === "employee" ? "Employees" : "Clients"}</button>)}</div>}>
      <Err e={e2} />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-mist"><tr><th className="py-2">Name</th><th>Role</th><th>Department / title</th><th>Status</th><th>Last sign-in</th></tr></thead>
          <tbody>
            {d.users.filter((u) => filter === "all" || u.role === filter).map((u) => (
              <tr key={u.id} className="border-t border-line align-top">
                <td className="py-2"><p className="font-medium">{u.name}</p><p className="text-xs text-mist">{u.email}</p></td>
                <td>{u.role === "ceo" ? <span className="rounded bg-red px-1.5 text-xs font-bold text-white">CEO</span> : <select className="field !w-auto !py-1 text-xs" value={u.role} onChange={(e) => update(u.id, { role: e.target.value as User["role"] })}><option value="client">Client</option><option value="employee">Employee</option></select>}</td>
                <td>{u.role === "ceo" ? <span className="text-xs text-mist">Executive</span> : <div className="flex flex-col gap-1"><select className="field !w-auto !py-1 text-xs" value={u.department ?? ""} onChange={(e) => update(u.id, { department: e.target.value || null })}><option value="">—</option>{d.departments.map((x) => <option key={x}>{x}</option>)}</select><input className="field !py-1 text-xs" defaultValue={u.title ?? ""} placeholder="Title" onBlur={(e) => e.target.value !== (u.title ?? "") && update(u.id, { title: e.target.value })} /></div>}</td>
                <td>{u.role === "ceo" ? "active" : <select className="field !w-auto !py-1 text-xs" value={u.status} onChange={(e) => update(u.id, { status: e.target.value })}><option value="active">Active</option><option value="suspended">Suspended</option></select>}</td>
                <td className="text-xs text-mist">{u.lastLogin ? when(u.lastLogin) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-mist">Nobody can be made CEO from here. The CEO account is created and recovered only with <code>npm run ceo:bootstrap</code> on the server.</p>
    </Card>
  );
}

interface Invite { code: string; department: string | null; title: string | null; note: string | null; created_at: number; expires_at: number; used_at: number | null; used_by_name: string | null; revoked_at: number | null; }
function Invites() {
  const [d, , err, reload] = useLoad<{ invites: Invite[] }>("/api/admin/invites");
  const [deps] = useLoad<{ departments: string[] }>("/api/admin/users");
  const [f, setF] = useState({ department: "", title: "", note: "", days: 7 });
  const [e2, setE2] = useState<string | null>(null);
  const create = async () => { setE2(null); try { await post("/api/admin/invites", f); reload(); } catch (x) { setE2((x as Error).message); } };
  const revoke = async (code: string) => { await post(`/api/admin/invites/${code}/revoke`); reload(); };
  const state = (i: Invite) => (i.used_at ? `Used by ${i.used_by_name ?? "?"}` : i.revoked_at ? "Revoked" : i.expires_at < Date.now() ? "Expired" : "Active");
  return (
    <div className="space-y-6">
      <Card title="Generate an employee invitation">
        <div className="grid gap-3 sm:grid-cols-4">
          <select className="field" value={f.department} onChange={(e) => setF({ ...f, department: e.target.value })} aria-label="Department"><option value="">Department…</option>{deps?.departments.map((x) => <option key={x}>{x}</option>)}</select>
          <input className="field" placeholder="Job title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          <input className="field" placeholder="Note (who it's for)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
          <select className="field" value={f.days} onChange={(e) => setF({ ...f, days: Number(e.target.value) })} aria-label="Valid for">{[1, 3, 7, 14, 30].map((n) => <option key={n} value={n}>Valid {n} day{n > 1 ? "s" : ""}</option>)}</select>
        </div>
        <button className="btn-primary mt-3" onClick={create}>Generate code</button>
        <Err e={e2} />
        <p className="mt-2 text-xs text-mist">Each code works once and creates an employee account (never an admin). Share it privately; revoke it if it leaks.</p>
      </Card>
      <Card title="Invitations">
        <Err e={err} />
        <ul className="space-y-2">
          {d?.invites.map((i) => {
            const s = state(i); const link = `${location.origin}/login?tab=join&code=${i.code}`;
            return (
              <li key={i.code} className="flex flex-wrap items-center gap-3 rounded-lg border border-line p-3 text-sm">
                <span className="font-mono">{i.code}</span>
                <span className="text-xs text-mist">{[i.department, i.title, i.note].filter(Boolean).join(" · ")}</span>
                <span className={`chip ml-auto ${s === "Active" ? "border-signal text-signal" : ""}`}>{s}</span>
                <span className="text-xs text-mist">expires {new Date(i.expires_at).toLocaleDateString()}</span>
                {s === "Active" && <><CopyButton text={link} label="Copy join link" /><button className="btn-ghost !py-1 text-xs" onClick={() => revoke(i.code)}>Revoke</button></>}
              </li>
            );
          })}
          {d && !d.invites.length && <li className="text-sm text-mist">No invitations yet.</li>}
        </ul>
      </Card>
    </div>
  );
}

function Assignments() {
  const [people] = useLoad<{ users: User[] }>("/api/admin/users");
  const staff = (people?.users ?? []).filter((u) => u.role !== "client");
  return <Crud table="assignments" fields={[["userId", "Team member", staff.map((u) => [u.id, u.name] as [string, string])], ["title", "Task"], ["detail", "Details", "textarea"], ["due", "Due (e.g. 2027-01-15)"], ["status", "Status", ["open", "in_progress", "done"]]]} note="Assignments appear in each team member's workspace." rowLabel={(r) => `${staff.find((u) => u.id === r.user_id)?.name ?? "?"} · ${r.status}`} toForm={(r) => ({ ...r, userId: r.user_id })} />;
}

function Services() {
  const [d, setD, err] = useLoad<{ services: Service[] }>("/api/admin/services");
  const [edit, setEdit] = useState<Service | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  if (!d) return <Err e={err} />;
  const save = async () => { if (!edit) return; setMsg(null); try { const r = await put<{ service: Service }>(`/api/admin/services/${edit.key}`, edit); setD({ services: d.services.map((s) => (s.key === edit.key ? { ...r.service, active: edit.active } : s)) }); setEdit(null); } catch (x) { setMsg((x as Error).message); } };
  return (
    <Card title="Services & packages">
      <p className="mb-3 text-xs text-mist">Seeded from the published venuswork.co.ke wording and indicative starting prices. Edits only change VenusHQ (local); the live website is untouched.</p>
      <ul className="space-y-2">
        {d.services.map((s) => edit?.key === s.key ? (
          <li key={s.key} className="space-y-2 rounded-lg border border-brand/60 p-3">
            <input className="field" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} aria-label="Title" />
            <textarea className="field" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} aria-label="Description" />
            {edit.packages.map((p, i) => (
              <div key={i} className="grid grid-cols-[1fr_120px_2fr] gap-2">
                <input className="field" value={p.name} onChange={(e) => setEdit({ ...edit, packages: edit.packages.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} aria-label="Package name" />
                <input className="field" type="number" value={p.priceKes} onChange={(e) => setEdit({ ...edit, packages: edit.packages.map((x, j) => (j === i ? { ...x, priceKes: Number(e.target.value) } : x)) })} aria-label="Price KES" />
                <input className="field" value={p.description} onChange={(e) => setEdit({ ...edit, packages: edit.packages.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)) })} aria-label="Package description" />
              </div>
            ))}
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.active !== false} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Shown to visitors</label>
            <div className="flex gap-2"><button className="btn-primary" onClick={save}>Save</button><button className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button></div>
            <Err e={msg} />
          </li>
        ) : (
          <li key={s.key} className="flex flex-wrap items-center gap-3 rounded-lg border border-line p-3 text-sm">
            <span className="text-brand">{s.icon}</span><span className="flex-1 font-medium">{s.title}{s.active === false && <span className="ml-2 text-xs text-red">hidden</span>}</span>
            <span className="text-xs text-mist">{s.packages.map((p) => `${p.name} ${kes(p.priceKes)}`).join(" · ")}{s.billing === "monthly" ? " /mo" : ""}</span>
            <button className="btn-ghost !py-1 text-xs" onClick={() => setEdit(structuredClone(s))}>Edit</button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Movies() {
  const [d, setD, err] = useLoad<{ movies: Movie[]; source: { source: string; fetchedAt: string } | null }>("/api/admin/movies");
  if (!d) return <Err e={err} />;
  const toggle = async (m: Movie) => { await patch(`/api/admin/movies/${m.id}`, { visible: !m.visible }); setD({ ...d, movies: d.movies.map((x) => (x.id === m.id ? { ...x, visible: !m.visible } : x)) }); };
  return (
    <Card title="Movie Shop catalogue (browse only)">
      <p className="mb-3 text-xs text-mist">Source: {d.source?.source ?? "local snapshot"} · fetched {d.source ? new Date(d.source.fetchedAt).toLocaleString() : "—"}. Refresh with <code>npm run movies:sync</code> (read-only). Purchases, payments and downloads are disabled in VenusHQ by design.</p>
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-mist"><tr><th className="py-2">Title</th><th>Year</th><th>Listed price</th><th>Upstream flags</th><th>Shown</th></tr></thead>
        <tbody>{d.movies.map((m) => (
          <tr key={m.id} className="border-t border-line">
            <td className="py-2">{m.title}</td><td>{m.year}</td><td>{kes(m.priceKes)}</td>
            <td className="text-xs">{m.testOnly && <span className="mr-1 rounded bg-red/20 px-1 text-red">test-only</span>}{m.rightsConfirmed ? <span className="rounded bg-signal/20 px-1 text-signal">rights confirmed</span> : <span className="rounded bg-ink-3 px-1 text-mist">rights not confirmed</span>}</td>
            <td><input type="checkbox" checked={Boolean(m.visible)} onChange={() => toggle(m)} aria-label={`Show ${m.title}`} /></td>
          </tr>
        ))}</tbody>
      </table>
      <p className="mt-3 text-xs text-mist">Flags are read from the Venus Work catalogue for your reference; they are not changed here.</p>
    </Card>
  );
}

interface Settings { theme: Theme; contacts: { email: string; whatsapp: string; website: string; tiktok: string }; gemma: { enabled: boolean; greeting: string; extraInstructions: string }; city: { traffic: boolean; pedestrians: boolean; deonUber: boolean; defaultAtmosphere: string }; permissions: { clientRegistration: boolean; employeeCanSeeAllEnquiries: boolean }; gemmaStatus: { aiConfigured: boolean } }
function useSettings() { return useLoad<Settings>("/api/admin/settings"); }
function SaveBar({ onSave, msg }: { onSave: () => void; msg: string | null }) { return <div className="mt-4 flex items-center gap-3"><button className="btn-primary" onClick={onSave}>Save</button>{msg && <p className="text-sm text-mist">{msg}</p>}</div>; }
async function saveSetting(key: string, value: unknown, setMsg: (m: string) => void) {
  try { const r = await put<Record<string, unknown>>(`/api/admin/settings/${key}`, value); setMsg("Saved."); loadSite(true); return r[key]; } catch (x) { setMsg((x as Error).message); return null; }
}

function Gemma() {
  const [s, setS, err] = useSettings();
  const [msg, setMsg] = useState<string | null>(null);
  if (!s) return <Err e={err} />;
  const g = s.gemma;
  return (
    <Card title="Gemma · AI receptionist">
      <p className={`mb-4 rounded-lg border p-3 text-sm ${s.gemmaStatus.aiConfigured ? "border-signal/50 text-signal" : "border-line text-mist"}`}>{s.gemmaStatus.aiConfigured ? "Live AI is configured on the server (ANTHROPIC_API_KEY found)." : "No AI key on the server. Gemma is running the offline guide. Add ANTHROPIC_API_KEY to .env and restart the server to enable live AI."}</p>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={g.enabled} onChange={(e) => setS({ ...s, gemma: { ...g, enabled: e.target.checked } })} /> Gemma is available to visitors</label>
      <label className="label mt-4" htmlFor="gg">Greeting</label><textarea id="gg" className="field" value={g.greeting} onChange={(e) => setS({ ...s, gemma: { ...g, greeting: e.target.value } })} maxLength={400} />
      <label className="label mt-4" htmlFor="gi">Extra guidance for Gemma</label><textarea id="gi" className="field min-h-[120px]" value={g.extraInstructions} onChange={(e) => setS({ ...s, gemma: { ...g, extraInstructions: e.target.value } })} maxLength={3000} placeholder="e.g. Mention that we reply within one business day. (Only add facts that are true.)" />
      <p className="mt-2 text-xs text-mist">Gemma always identifies as an AI, only uses verified Venus information, never takes payments and never invents prices or promises.</p>
      <SaveBar msg={msg} onSave={() => saveSetting("gemma", s.gemma, setMsg)} />
    </Card>
  );
}

function ThemeContacts() {
  const [s, setS, err] = useSettings();
  const [msg, setMsg] = useState<string | null>(null);
  const [msg2, setMsg2] = useState<string | null>(null);
  if (!s) return <Err e={err} />;
  const t = s.theme;
  const colours: [keyof Theme, string][] = [["blue", "Venus blue"], ["red", "Venus red"], ["silver", "Silver"], ["white", "White / text"], ["ink", "Background"]];
  return (
    <div className="space-y-6">
      <Card title="Brand theme">
        <div className="grid gap-4 sm:grid-cols-5">
          {colours.map(([k, l]) => <label key={k} className="text-xs text-mist">{l}<input type="color" className="mt-1 block h-10 w-full cursor-pointer rounded border border-line bg-transparent" value={t[k] as string} onChange={(e) => { const nt = { ...t, [k]: e.target.value }; setS({ ...s, theme: nt }); applyTheme(nt); }} /></label>)}
        </div>
        <div className="mt-4 flex gap-4 text-sm"><span className="text-mist">Primary accent:</span>{(["blue", "red"] as const).map((a) => <label key={a}><input type="radio" checked={t.accent === a} onChange={() => { const nt = { ...t, accent: a }; setS({ ...s, theme: nt }); applyTheme(nt); }} className="mr-1" />{a}</label>)}</div>
        <div className="mt-4 flex gap-2"><span className="btn-primary pointer-events-none">Primary</span><span className="btn-red pointer-events-none">Red action</span><span className="btn-ghost pointer-events-none">Ghost</span></div>
        <div className="mt-4 flex gap-2">
          <button className="btn-primary" onClick={() => saveSetting("theme", s.theme, setMsg)}>Save theme</button>
          <button className="btn-ghost" onClick={async () => { const r = await saveSetting("theme", { reset: true }, setMsg); if (r) { setS({ ...s, theme: r as Theme }); applyTheme(r as Theme); } }}>Reset to Venus Signature</button>
          {msg && <p className="self-center text-sm text-mist">{msg}</p>}
        </div>
        <p className="mt-2 text-xs text-mist">3D scenes pick up new colours the next time they load.</p>
      </Card>
      <Card title="Public contacts">
        <div className="grid gap-3 sm:grid-cols-2">
          {(["email", "whatsapp", "website", "tiktok"] as const).map((k) => <label key={k} className="text-xs capitalize text-mist">{k}<input className="field mt-1" value={s.contacts[k]} onChange={(e) => setS({ ...s, contacts: { ...s.contacts, [k]: e.target.value } })} /></label>)}
        </div>
        <SaveBar msg={msg2} onSave={() => saveSetting("contacts", s.contacts, setMsg2)} />
      </Card>
    </div>
  );
}

function CitySecurity() {
  const [s, setS, err] = useSettings();
  const [msg, setMsg] = useState<string | null>(null);
  const [msg2, setMsg2] = useState<string | null>(null);
  if (!s) return <Err e={err} />;
  const c = s.city, p = s.permissions;
  return (
    <div className="space-y-6">
      <Card title="City">
        {([["traffic", "Road traffic"], ["pedestrians", "Pedestrians"], ["deonUber", "Deon Uber self-driving car"]] as const).map(([k, l]) => <label key={k} className="flex items-center gap-2 py-1 text-sm"><input type="checkbox" checked={c[k] !== false} onChange={(e) => setS({ ...s, city: { ...c, [k]: e.target.checked } })} />{l}</label>)}
        <label className="mt-2 block text-sm">Default atmosphere <select className="field ml-2 !w-auto !py-1" value={c.defaultAtmosphere ?? "auto"} onChange={(e) => setS({ ...s, city: { ...c, defaultAtmosphere: e.target.value } })}>{["auto", "morning", "golden", "night"].map((a) => <option key={a}>{a}</option>)}</select></label>
        <SaveBar msg={msg} onSave={() => saveSetting("city", s.city, setMsg)} />
      </Card>
      <Card title="Security & permissions">
        <label className="flex items-start gap-2 py-1 text-sm"><input type="checkbox" className="mt-1" checked={p.clientRegistration} onChange={(e) => setS({ ...s, permissions: { ...p, clientRegistration: e.target.checked } })} /><span>Allow client self-registration<br /><span className="text-xs text-mist">Sign-up only ever creates client accounts.</span></span></label>
        <label className="flex items-start gap-2 py-1 text-sm"><input type="checkbox" className="mt-1" checked={p.employeeCanSeeAllEnquiries} onChange={(e) => setS({ ...s, permissions: { ...p, employeeCanSeeAllEnquiries: e.target.checked } })} /><span>Employees can see all enquiries<br /><span className="text-xs text-mist">Off: employees only see enquiries assigned to them.</span></span></label>
        <SaveBar msg={msg2} onSave={() => saveSetting("permissions", s.permissions, setMsg2)} />
        <div className="mt-5 rounded-lg border border-line p-3 text-xs text-mist">
          <p className="font-medium text-paper">Role matrix (enforced on the server)</p>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li><strong>Visitor</strong>: explore the city and public rooms, talk to Gemma, browse services and movies, send enquiries, join meetings with a password.</li>
            <li><strong>Client</strong>: everything above, plus the client portal (own enquiries, replies, consultations) and a saved persona.</li>
            <li><strong>Employee</strong> (invite only): department offices, workspace, assignments, staff announcements, enquiries assigned to them.</li>
            <li><strong>CEO</strong> (bootstrap only): CEO office and this Control Centre.</li>
          </ul>
          <p className="mt-2">Sessions use httpOnly SameSite cookies; passwords use scrypt; state-changing requests need a same-origin header; sign-in, sign-up, enquiries and Gemma are rate limited.</p>
        </div>
      </Card>
    </div>
  );
}

function Audit() {
  const [entries, setEntries] = useState<{ id: number; at: number; actor_name: string | null; actor_role: string; action: string; target: string | null; ip: string | null }[]>([]);
  const [done, setDone] = useState(false);
  const more = async (before?: number) => { const r = await get<{ entries: typeof entries }>(`/api/admin/audit${before ? `?before=${before}` : ""}`); setEntries((e) => [...e, ...r.entries]); if (r.entries.length < 100) setDone(true); };
  useEffect(() => { more(); }, []);
  return (
    <Card title="Audit log">
      <table className="w-full text-xs">
        <thead className="text-left text-mist"><tr><th className="py-2">When</th><th>Who</th><th>Action</th><th>Target</th><th>IP</th></tr></thead>
        <tbody>{entries.map((e) => <tr key={e.id} className="border-t border-line"><td className="py-1.5">{when(e.at)}</td><td>{e.actor_name ?? "—"} <span className="text-mist">({e.actor_role})</span></td><td>{e.action}</td><td className="max-w-[200px] truncate font-mono">{e.target}</td><td className="text-mist">{e.ip}</td></tr>)}</tbody>
      </table>
      {!done && entries.length > 0 && <button className="btn-ghost mt-3" onClick={() => more(entries.at(-1)!.id)}>Load older</button>}
    </Card>
  );
}

function Health() {
  const [d, , err, reload] = useLoad<{ uptimeSec: number; node: string; memoryMb: { rss: number; heap: number }; dbSizeKb: number; realtime: { liveRooms: number; participants: number } | null; turnConfigured: boolean; gemma: { aiConfigured: boolean; enabled: boolean }; sessionsActive: number; environment: string }>("/api/admin/health");
  useEffect(() => { const t = setInterval(reload, 10000); return () => clearInterval(t); }, []);
  if (!d) return <Err e={err} />;
  const rows: [string, string, boolean?][] = [
    ["Server uptime", `${Math.floor(d.uptimeSec / 3600)}h ${Math.floor((d.uptimeSec % 3600) / 60)}m`], ["Node.js", d.node], ["Environment", d.environment],
    ["Memory", `${d.memoryMb.rss} MB (heap ${d.memoryMb.heap} MB)`], ["Database", `${d.dbSizeKb} KB (local SQLite)`], ["Active sessions", String(d.sessionsActive)],
    ["Live meeting rooms", `${d.realtime?.liveRooms ?? 0} rooms · ${d.realtime?.participants ?? 0} people`],
    ["TURN relay", d.turnConfigured ? "Configured" : "Not configured (some networks may fail to connect media)", d.turnConfigured],
    ["Gemma AI", d.gemma.aiConfigured ? "Live AI" : "Offline guide (no key)", d.gemma.aiConfigured],
  ];
  return <Card title="System health" action={<button className="btn-ghost !py-1 text-xs" onClick={reload}>Refresh</button>}><dl className="divide-y divide-line text-sm">{rows.map(([k, v, ok]) => <div key={k} className="flex gap-3 py-2"><dt className="w-44 text-mist">{k}</dt><dd className={ok === false ? "text-red" : ok ? "text-signal" : ""}>{v}</dd></div>)}</dl></Card>;
}

// ---------- generic CRUD for simple tables ----------
type FieldType = "text" | "textarea" | "bool" | "number" | string[] | [string, string][];
type Field = [string, string, FieldType?];
type Row = Record<string, unknown> & { id: string };
function Crud({ table, fields, note, rowLabel, toForm }: { table: string; fields: Field[]; note?: string; rowLabel?: (r: Row) => string; toForm?: (r: Row) => Record<string, unknown> }) {
  const [d, , err, reload] = useLoad<{ items: Row[] }>(`/api/admin/${table}`);
  const blank = Object.fromEntries(fields.map(([k, , t]) => [k, t === "bool" ? k !== "pinned" : Array.isArray(t) ? (typeof t[0] === "string" ? t[0] : (t[0] as [string, string] | undefined)?.[0] ?? "") : t === "number" ? 0 : ""]));
  const [form, setForm] = useState<Record<string, unknown>>(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const submit = async () => {
    setMsg(null);
    try { if (editing) await put(`/api/admin/${table}/${editing}`, form); else await post(`/api/admin/${table}`, form); setForm(blank); setEditing(null); reload(); loadSite(true); }
    catch (x) { setMsg((x as Error).message); }
  };
  const remove = async (id: string) => { if (!confirm("Delete this item?")) return; await del(`/api/admin/${table}/${id}`); reload(); loadSite(true); };
  const input = ([k, l, t = "text"]: Field) => {
    const v = form[k];
    if (t === "textarea") return <textarea className="field" value={String(v ?? "")} onChange={(e) => setForm({ ...form, [k]: e.target.value })} aria-label={l} />;
    if (t === "bool") return <input type="checkbox" checked={Boolean(v)} onChange={(e) => setForm({ ...form, [k]: e.target.checked })} aria-label={l} />;
    if (t === "number") return <input type="number" className="field" value={Number(v ?? 0)} onChange={(e) => setForm({ ...form, [k]: Number(e.target.value) })} aria-label={l} />;
    if (Array.isArray(t)) return <select className="field" value={String(v ?? "")} onChange={(e) => setForm({ ...form, [k]: e.target.value })} aria-label={l}>{t.map((o) => (typeof o === "string" ? <option key={o} value={o}>{o}</option> : <option key={o[0]} value={o[0]}>{o[1]}</option>))}</select>;
    return <input className="field" value={String(v ?? "")} onChange={(e) => setForm({ ...form, [k]: e.target.value })} aria-label={l} />;
  };
  return (
    <div className="space-y-6">
      <Card title={editing ? "Edit item" : "Add new"}>
        {note && <p className="mb-3 text-xs text-mist">{note}</p>}
        <div className="grid gap-3 sm:grid-cols-2">{fields.map((f) => <label key={f[0]} className={`text-xs text-mist ${f[2] === "textarea" ? "sm:col-span-2" : ""} ${f[2] === "bool" ? "flex items-center gap-2" : ""}`}>{f[2] === "bool" ? <>{input(f)} {f[1]}</> : <>{f[1]}<div className="mt-1">{input(f)}</div></>}</label>)}</div>
        <div className="mt-3 flex gap-2"><button className="btn-primary" onClick={submit}>{editing ? "Save changes" : "Add"}</button>{editing && <button className="btn-ghost" onClick={() => { setEditing(null); setForm(blank); }}>Cancel</button>}</div>
        <Err e={msg} />
      </Card>
      <Card title="Current items">
        <Err e={err} />
        <ul className="space-y-2">
          {d?.items.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-line p-3 text-sm">
              <span className="flex-1"><span className="font-medium">{String(r.title ?? r.name ?? r.id)}</span><span className="ml-2 text-xs text-mist">{rowLabel ? rowLabel(r) : [r.kind, r.audience, r.active === 0 || r.published === 0 || r.public === 0 ? "hidden" : null].filter(Boolean).join(" · ")}</span>{r.body ? <span className="block text-xs text-mist">{String(r.body).slice(0, 140)}</span> : null}</span>
              <button className="btn-ghost !py-1 text-xs" onClick={() => { const src = toForm ? toForm(r) : r; setEditing(r.id); setForm(Object.fromEntries(fields.map(([k, , t]) => [k, t === "bool" ? Boolean(src[k]) : src[k] ?? ""]))); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button>
              <button className="btn-ghost !py-1 text-xs" onClick={() => remove(r.id)}>Delete</button>
            </li>
          ))}
          {d && !d.items.length && <li className="text-sm text-mist">Nothing yet.</li>}
        </ul>
      </Card>
    </div>
  );
}
