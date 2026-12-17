import { useState } from "react";
import { patch, post, when, STATUS_LABEL, type Enquiry } from "../lib/platform";
import { Link } from "../lib/router";
import { saveHostKey, saveHostPassword } from "../lib/prefs";

const STATUSES = Object.keys(STATUS_LABEL);

/** Staff/CEO view of enquiries: status, assignment (CEO), client & internal updates, consultations. */
export function EnquiryManager({ items, staff, isCeo, onChange }: { items: Enquiry[]; staff?: { id: string; name: string }[]; isCeo: boolean; onChange: (e: Enquiry) => void }) {
  const [open, setOpen] = useState<string | null>(items[0]?.id ?? null);
  const [filter, setFilter] = useState("open");
  const shown = items.filter((e) => filter === "all" || (filter === "open" ? !["closed", "declined", "delivered"].includes(e.status) : e.status === filter));
  if (!items.length) return <p className="text-sm text-mist">No enquiries yet.</p>;
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {["open", "all", ...STATUSES].map((s) => <button key={s} className={`chip ${filter === s ? "border-brand text-paper" : ""}`} onClick={() => setFilter(s)}>{s === "open" ? "Open" : s === "all" ? "All" : STATUS_LABEL[s]}</button>)}
      </div>
      <div className="space-y-2">
        {shown.map((e) => <Row key={e.id} e={e} staff={staff} isCeo={isCeo} open={open === e.id} toggle={() => setOpen(open === e.id ? null : e.id)} onChange={onChange} />)}
        {!shown.length && <p className="text-sm text-mist">Nothing in this view.</p>}
      </div>
    </div>
  );
}

function Row({ e, staff, isCeo, open, toggle, onChange }: { e: Enquiry; staff?: { id: string; name: string }[]; isCeo: boolean; open: boolean; toggle: () => void; onChange: (e: Enquiry) => void }) {
  const [text, setText] = useState("");
  const [vis, setVis] = useState<"client" | "internal">("client");
  const [err, setErr] = useState<string | null>(null);
  const [cons, setCons] = useState<{ url: string; password: string; code: string } | null>(null);
  const [whenText, setWhen] = useState("");
  const act = async (fn: () => Promise<void>) => { setErr(null); try { await fn(); } catch (x) { setErr((x as Error).message); } };
  return (
    <div className="rounded-xl border border-line">
      <button className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left" onClick={toggle} aria-expanded={open}>
        <span className="font-mono text-xs text-mist">{e.ref}</span>
        <span className="font-medium">{e.name}</span>
        <span className="text-xs text-mist">{e.serviceTitle ?? e.serviceKey}{e.package ? ` · ${e.package}` : ""}</span>
        <span className={`chip ml-auto ${e.status === "new" ? "border-red text-red" : ""}`}>{STATUS_LABEL[e.status] ?? e.status}</span>
        <span className="text-xs text-mist">{when(e.createdAt)}</span>
      </button>
      {open && (
        <div className="border-t border-line px-4 py-4 text-sm">
          <div className="grid gap-2 sm:grid-cols-2">
            <p><span className="text-mist">Email:</span> <a className="text-brand" href={`mailto:${e.email}?subject=${encodeURIComponent(`Your Venus enquiry ${e.ref}`)}`}>{e.email}</a></p>
            {e.phone && <p><span className="text-mist">Phone:</span> {e.phone}</p>}
            {e.company && <p><span className="text-mist">Business:</span> {e.company}</p>}
            <p><span className="text-mist">Budget:</span> {e.budget ?? "—"} · <span className="text-mist">Timeline:</span> {e.timeline ?? "—"}</p>
            <p><span className="text-mist">Account:</span> {e.userId ? "Signed-in client (sees client updates in portal)" : "Guest (reply by email)"}</p>
          </div>
          <p className="mt-3 whitespace-pre-wrap rounded-lg bg-ink-3 p-3">{e.details}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label className="text-xs text-mist">Status
              <select className="field ml-2 !w-auto !py-1" value={e.status} onChange={(x) => act(async () => onChange(await patch<Enquiry>(`/api/staff/enquiries/${e.id}`, { status: x.target.value })))}>
                {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
            </label>
            {isCeo && staff && (
              <label className="text-xs text-mist">Assigned to
                <select className="field ml-2 !w-auto !py-1" value={e.assignedTo ?? ""} onChange={(x) => act(async () => onChange(await patch<Enquiry>(`/api/staff/enquiries/${e.id}`, { assignedTo: x.target.value || null })))}>
                  <option value="">Unassigned</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
            )}
          </div>
          <ol className="mt-4 space-y-2 border-l border-line pl-4">
            {e.updates.map((u) => <li key={u.id}><p className="text-xs text-mist">{u.author} · {when(u.createdAt)} {u.visibility === "internal" && <span className="ml-1 rounded bg-red/20 px-1 text-[10px] text-red">internal</span>}</p><p className="whitespace-pre-wrap">{u.body}</p></li>)}
          </ol>
          <form className="mt-3 space-y-2" onSubmit={(x) => { x.preventDefault(); act(async () => { onChange(await post<Enquiry>(`/api/staff/enquiries/${e.id}/updates`, { body: text, visibility: vis })); setText(""); }); }}>
            <textarea className="field min-h-[70px]" value={text} onChange={(x) => setText(x.target.value)} placeholder="Write an update…" aria-label="Update" />
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs"><input type="radio" checked={vis === "client"} onChange={() => setVis("client")} className="mr-1" />Visible to client</label>
              <label className="text-xs"><input type="radio" checked={vis === "internal"} onChange={() => setVis("internal")} className="mr-1" />Internal note</label>
              <button className="btn-ghost ml-auto !py-1.5" disabled={!text.trim()}>Post update</button>
            </div>
          </form>
          <div className="mt-4 rounded-lg border border-line p-3">
            <p className="text-xs font-medium">Consultation (creates a real VenusHQ meeting in the Client Consultation room)</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <input className="field !w-auto flex-1" placeholder="When, e.g. Fri 12 Jan, 10:00 EAT" value={whenText} onChange={(x) => setWhen(x.target.value)} aria-label="Consultation time" />
              <button className="btn-primary !py-1.5" onClick={() => act(async () => { const r = await post<{ url: string; password: string; code: string; hostKey: string }>(`/api/staff/enquiries/${e.id}/consultation`, { when: whenText }); saveHostKey(r.code, r.hostKey); saveHostPassword(r.code, r.password); setCons(r); onChange({ ...e, updates: [...e.updates, { id: r.code, author: "You", body: `Consultation room ready: ${r.url}`, visibility: "client", meetingCode: r.code, createdAt: Date.now() }] }); })}>Create consultation</button>
            </div>
            {cons && <p className="mt-2 text-xs">Shared with the client. Password <span className="font-mono">{cons.password}</span>. <Link to={`/meeting/${cons.code}`} className="text-brand">Open as host →</Link></p>}
          </div>
          {err && <p className="mt-2 text-sm text-danger">{err}</p>}
        </div>
      )}
    </div>
  );
}
