import { useEffect, useState } from "react";
import { Link } from "../lib/router";
import { post, useSession, useContacts, type Service, type ServicesPayload } from "../lib/platform";

/** Quote request form. Saves to the local VenusHQ database; the team follows up by email. */
export function EnquiryForm({ data, serviceKey, packageName, source = "services", onDone }: { data: ServicesPayload | null; serviceKey?: string; packageName?: string; source?: string; onDone?: (ref: string) => void }) {
  const { user } = useSession();
  const contacts = useContacts();
  const [f, setF] = useState({ name: "", email: "", phone: "", company: "", serviceKey: serviceKey ?? "", package: packageName ?? "", budget: "", timeline: "", details: "", consent: false, website: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ref, setRef] = useState<string | null>(null);
  useEffect(() => { if (user) setF((p) => ({ ...p, name: p.name || user.name, email: p.email || user.email })); }, [user]);
  useEffect(() => { setF((p) => ({ ...p, serviceKey: serviceKey ?? p.serviceKey, package: packageName ?? "" })); }, [serviceKey, packageName]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => { const v = e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value; setF((p) => ({ ...p, [k]: v })); };
  const svc: Service | undefined = data?.services.find((s) => s.key === f.serviceKey);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null); setBusy(true);
    try { const r = await post<{ ref: string }>("/api/enquiries", { ...f, source }); setRef(r.ref); onDone?.(r.ref); }
    catch (e2) { setErr((e2 as Error).message); }
    finally { setBusy(false); }
  };

  if (ref) return (
    <div className="fade-in rounded-xl border border-signal/40 bg-signal/10 p-4 text-sm">
      <p className="font-semibold">Enquiry received · reference {ref}</p>
      <p className="mt-1 text-mist">The Venus team will reply by email with the deliverables, timeline and final price in writing. Do not send any payment before you accept a quote.</p>
      {user ? <Link to="/portal" className="btn-ghost mt-3">Track it in your portal</Link> : <p className="mt-2 text-xs text-mist">Tip: create a client account before your next enquiry to track replies in the client portal.</p>}
      <p className="mt-3 text-xs text-mist">Urgent? Email <a className="text-paper" href={`mailto:${contacts.email}`}>{contacts.email}</a> or WhatsApp <a className="text-paper" href={contacts.whatsappLink} target="_blank" rel="noreferrer">{contacts.whatsapp}</a>.</p>
    </div>
  );

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label" htmlFor="eq-name">Your name *</label><input id="eq-name" className="field" value={f.name} onChange={set("name")} required maxLength={80} autoComplete="name" /></div>
        <div><label className="label" htmlFor="eq-email">Email *</label><input id="eq-email" type="email" className="field" value={f.email} onChange={set("email")} required maxLength={190} autoComplete="email" /></div>
        <div><label className="label" htmlFor="eq-phone">Phone / WhatsApp</label><input id="eq-phone" className="field" value={f.phone} onChange={set("phone")} maxLength={30} autoComplete="tel" /></div>
        <div><label className="label" htmlFor="eq-company">Business name</label><input id="eq-company" className="field" value={f.company} onChange={set("company")} maxLength={120} autoComplete="organization" /></div>
        <div><label className="label" htmlFor="eq-svc">Service</label>
          <select id="eq-svc" className="field" value={f.serviceKey} onChange={(e) => { const v = e.target.value; setF((p) => ({ ...p, serviceKey: v, package: "" })); }}>
            <option value="">Something else / not sure</option>
            {data?.services.map((s) => <option key={s.key} value={s.key}>{s.title}</option>)}
          </select></div>
        <div><label className="label" htmlFor="eq-pkg">Scope level</label>
          <select id="eq-pkg" className="field" value={f.package} onChange={set("package")} disabled={!svc}>
            <option value="">Not sure yet</option>
            {svc?.packages.map((p) => <option key={p.name} value={p.name}>{p.name} · {p.description}</option>)}
          </select></div>
        <div><label className="label" htmlFor="eq-budget">Budget</label>
          <select id="eq-budget" className="field" value={f.budget} onChange={set("budget")}><option value="">Prefer not to say</option>{data?.budgets.map((b) => <option key={b}>{b}</option>)}</select></div>
        <div><label className="label" htmlFor="eq-time">Timeline</label>
          <select id="eq-time" className="field" value={f.timeline} onChange={set("timeline")}><option value="">Not sure</option>{data?.timelines.map((b) => <option key={b}>{b}</option>)}</select></div>
      </div>
      <div><label className="label" htmlFor="eq-details">What do you need? *</label><textarea id="eq-details" className="field min-h-[110px]" value={f.details} onChange={set("details")} required maxLength={4000} placeholder="Goals, features, examples you like, deadlines…" /></div>
      <input tabIndex={-1} autoComplete="off" className="hidden" value={f.website} onChange={set("website")} aria-hidden name="website" />
      <label className="flex items-start gap-2 text-xs text-mist"><input type="checkbox" className="mt-0.5 accent-[var(--vhq-blue)]" checked={f.consent} onChange={set("consent")} /> I agree that Venus Digital Solutions may contact me about this enquiry using the details above.</label>
      {err && <p className="text-sm text-danger" role="alert">{err}</p>}
      <button className="btn-primary w-full" disabled={busy}>{busy ? "Sending…" : "Request a free quote"}</button>
      <p className="text-[11px] text-mist">Requesting a quote is free. Prices shown are indicative starting prices; the final price is confirmed in writing before work begins.</p>
    </form>
  );
}
