import { useEffect, useState } from "react";
import { Page, Breadcrumb } from "../components/Shell";
import { RequireRole } from "../components/RequireRole";
import { Link } from "../lib/router";
import { get, post, when, STATUS_LABEL, useContacts, type Enquiry, type User } from "../lib/platform";

export default function PortalPage() {
  return <RequireRole role="client">{(u) => <Portal user={u} />}</RequireRole>;
}

function Portal({ user }: { user: User }) {
  const contacts = useContacts();
  const [items, setItems] = useState<Enquiry[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => get<{ enquiries: Enquiry[] }>("/api/portal/enquiries").then((r) => setItems(r.enquiries)).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  return (
    <Page wide>
      <Breadcrumb items={[{ label: "Venus Tower", to: "/reception" }, { label: "Client portal" }]} />
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex-1">
          <p className="eyebrow">Client portal</p>
          <h1 className="display mt-2 text-3xl">Karibu, {user.name.split(" ")[0]}</h1>
          <p className="mt-2 text-sm text-mist">Track your enquiries, read replies from the Venus team and join consultations.</p>
        </div>
        <Link to="/services#enquire" className="btn-primary">New enquiry</Link>
      </div>
      {err && <p className="mt-6 text-sm text-danger">{err}</p>}
      {items && items.length === 0 && (
        <div className="panel mt-6 p-6 text-center text-sm text-mist">No enquiries yet. <Link to="/services" className="text-paper hover:text-brand">Browse services</Link> and request a free quote.</div>
      )}
      <div className="mt-6 space-y-4">
        {items?.map((e) => <EnquiryCard key={e.id} e={e} onChange={(n) => setItems(items.map((x) => (x.id === n.id ? n : x)))} />)}
      </div>
      <p className="mt-8 text-xs text-mist">Need help now? Email <a href={`mailto:${contacts.email}`} className="text-paper">{contacts.email}</a> or WhatsApp <a href={contacts.whatsappLink} target="_blank" rel="noreferrer" className="text-paper">{contacts.whatsapp}</a>. Never send payment before you accept a written quote.</p>
    </Page>
  );
}

function EnquiryCard({ e, onChange }: { e: Enquiry; onChange: (e: Enquiry) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async (ev: React.FormEvent) => {
    ev.preventDefault(); if (!text.trim()) return; setBusy(true);
    try { onChange(await post<Enquiry>(`/api/portal/enquiries/${e.id}/messages`, { body: text })); setText(""); } finally { setBusy(false); }
  };
  return (
    <article className="panel p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-mono text-xs text-mist">{e.ref}</span>
        <span className="chip">{STATUS_LABEL[e.status] ?? e.status}</span>
        <span className="ml-auto text-xs text-mist">Sent {when(e.createdAt)}</span>
      </div>
      <p className="mt-2 font-medium">{e.serviceTitle ?? e.serviceKey}{e.package ? ` · ${e.package}` : ""}</p>
      <p className="mt-1 whitespace-pre-wrap text-sm text-mist">{e.details}</p>
      <ol className="mt-4 space-y-2 border-l border-line pl-4">
        {e.updates.map((u) => (
          <li key={u.id} className="text-sm">
            <p className="text-xs text-mist">{u.author} · {when(u.createdAt)}</p>
            <p className="whitespace-pre-wrap">{linkify(u.body)}</p>
            {u.meetingCode && <Link to={`/meeting/${u.meetingCode}`} className="btn-primary mt-2 !py-1.5 text-xs">Join consultation</Link>}
          </li>
        ))}
        {e.updates.length === 0 && <li className="text-xs text-mist">No replies yet. The team replies by email and here.</li>}
      </ol>
      <form onSubmit={send} className="mt-4 flex gap-2">
        <input className="field" value={text} onChange={(ev) => setText(ev.target.value)} placeholder="Message the Venus team…" maxLength={2000} aria-label="Message" />
        <button className="btn-ghost" disabled={busy || !text.trim()}>Send</button>
      </form>
    </article>
  );
}

function linkify(s: string) {
  return s.split(/(https?:\/\/\S+)/g).map((part, i) => (/^https?:\/\//.test(part) ? <a key={i} href={part} className="text-brand underline" target="_blank" rel="noreferrer">{part}</a> : part));
}
