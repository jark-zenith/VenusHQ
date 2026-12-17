import { useMemo, useState, type FormEvent } from "react";
import { Page, Breadcrumb } from "../components/Shell";
import { Link, navigate, useLocation } from "../lib/router";
import { ALL_ROOMS, roomById, floorLabel } from "../data/rooms";
import { can, useSession } from "../lib/platform";
import { generatePassword } from "../lib/password";
import { api, type MeetingPublic } from "../lib/api";
import { addHistory, saveHostKey, saveHostPassword } from "../lib/prefs";
import { InvitationCard, CopyButton } from "../components/Invitation";
import { PRESETS, type Atmosphere } from "../three/atmosphere";

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3.5 hover:border-mist/50">
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden className="mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full bg-line p-0.5 transition peer-checked:bg-brand peer-focus-visible:outline-2 peer-focus-visible:outline-brand [&>span]:transition peer-checked:[&>span]:translate-x-4"><span className="h-4 w-4 rounded-full bg-paper" /></span>
      <span><span className="block text-sm font-medium">{label}</span><span className="block text-xs text-mist">{hint}</span></span>
    </label>
  );
}

export default function CreateMeetingPage() {
  const { search } = useLocation();
  const initialRoom = roomById(new URLSearchParams(search).get("room") ?? "")?.id ?? "executive-boardroom";
  const [title, setTitle] = useState("");
  const [roomId, setRoomId] = useState(initialRoom);
  const [password, setPassword] = useState(() => generatePassword());
  const [showPw, setShowPw] = useState(true);
  const room = roomById(roomId)!;
  const [capacity, setCapacity] = useState(Math.min(room.capacity, 8));
  const [atmosphere, setAtmosphere] = useState<Atmosphere>("golden");
  const [branding, setBranding] = useState("");
  const [lobby, setLobby] = useState(true);
  const [together, setTogether] = useState(false);
  const [inPerson, setInPerson] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [created, setCreated] = useState<{ meeting: MeetingPublic; hostKey: string; password: string } | null>(null);

  const { user } = useSession();
  const grouped = useMemo(() => { const ROOMS = ALL_ROOMS.filter((r) => can(user, r.access ?? "public")); return [...new Set(ROOMS.map((r) => r.floor))].sort((a, b) => b - a).map((f) => ({ f, rooms: ROOMS.filter((r) => r.floor === f) })); }, [user]);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null); setBusy(true);
    try {
      const out = await api.create({ title, roomId, password, capacity, atmosphere, appearance: room.style, branding, lobby, entry: together ? "together" : "individual", inPerson });
      saveHostKey(out.meeting.code, out.hostKey);
      saveHostPassword(out.meeting.code, password);
      addHistory({ code: out.meeting.code, title: out.meeting.title, roomId, role: "host", at: Date.now() });
      setCreated({ meeting: out.meeting, hostKey: out.hostKey, password });
      window.scrollTo(0, 0);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  if (created) {
    const m = created.meeting;
    return (
      <Page>
        <Breadcrumb items={[{ label: "Reception", to: "/reception" }, { label: "Host a meeting" }, { label: "Invitation" }]} />
        <p className="eyebrow">Meeting created</p>
        <h1 className="display mt-2 text-3xl">{m.title}</h1>
        <p className="mt-1 text-mist">{roomById(m.roomId)?.name} · {floorLabel(roomById(m.roomId)?.floor ?? 0)} · up to {m.capacity} people</p>
        <section className="panel mt-6 p-5"><h2 className="mb-4 font-medium">Invite people</h2><InvitationCard title={m.title} code={m.code} password={created.password} /></section>
        <section className="mt-4 rounded-2xl border border-brand/40 bg-brand/5 p-5">
          <h2 className="font-medium">Your host key</h2>
          <p className="mt-1 text-sm text-mist">This key gives host controls. It's saved on this device, and it is <strong>not</strong> part of the invitation. Keep it private — use it only if you need to host from another device.</p>
          <div className="mt-3 flex items-center gap-2"><code className="flex-1 truncate rounded-lg border border-line bg-ink px-3 py-2 text-sm">{created.hostKey}</code><CopyButton text={created.hostKey} label="Copy key" /></div>
        </section>
        <div className="mt-6 flex flex-wrap gap-2">
          <button className="btn-primary" onClick={() => navigate(`/meeting/${m.code}`)}>Enter the meeting as host</button>
          <Link to="/meetings" className="btn-ghost">My meetings</Link>
        </div>
      </Page>
    );
  }

  return (
    <Page>
      <Breadcrumb items={[{ label: "Reception", to: "/reception" }, { label: "Host a meeting" }]} />
      <p className="eyebrow">VenusHQ meetings</p>
      <h1 className="display mt-2 text-3xl">Set up a meeting</h1>
      <p className="mt-2 text-mist">Choose a room in the Venus Tower, set a password, and share the invitation.</p>
      <form onSubmit={submit} className="mt-8 space-y-6">
        <div>
          <label className="label" htmlFor="title">Meeting title</label>
          <input id="title" className="field" required minLength={2} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Q3 strategy review" autoFocus />
        </div>
        <div>
          <label className="label" htmlFor="room">Meeting room</label>
          <select id="room" className="field" value={roomId} onChange={(e) => { setRoomId(e.target.value); setCapacity((c) => Math.min(c, roomById(e.target.value)!.capacity)); }}>
            {grouped.map((g) => <optgroup key={g.f} label={`${floorLabel(g.f)}`}>{g.rooms.map((r) => <option key={r.id} value={r.id}>{r.name} — up to {r.capacity}</option>)}</optgroup>)}
          </select>
          <p className="mt-1.5 text-xs text-mist">{room.tagline} <Link to={`/rooms/${room.id}`} className="text-brand hover:underline">Look around this room →</Link></p>
        </div>
        <div>
          <label className="label" htmlFor="pw">Meeting password</label>
          <div className="flex gap-2">
            <input id="pw" className="field font-mono tracking-wider" type={showPw ? "text" : "password"} required minLength={6} maxLength={64} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
            <button type="button" className="btn-ghost shrink-0" onClick={() => setShowPw(!showPw)}>{showPw ? "Hide" : "Show"}</button>
            <button type="button" className="btn-ghost shrink-0" onClick={() => setPassword(generatePassword())}>Generate</button>
          </div>
          <p className="mt-1.5 text-xs text-mist">Attendees enter this after opening the link. At least 6 characters.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="cap">Participant capacity: {capacity}</label>
            <input id="cap" type="range" min={2} max={room.capacity} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className="w-full accent-[var(--vhq-blue)]" />
            <p className="text-xs text-mist">This room seats up to {room.capacity}.</p>
          </div>
          <div>
            <span className="label">Time of day</span>
            <div className="flex gap-1.5">{(Object.keys(PRESETS) as Atmosphere[]).map((a) => <button type="button" key={a} onClick={() => setAtmosphere(a)} aria-pressed={atmosphere === a} className={`chip capitalize ${atmosphere === a ? "border-brand/70 text-paper" : ""}`}>{a === "golden" ? "Golden hour" : a === "night" ? "City night" : "Morning"}</button>)}</div>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="brand">Room screen title (optional)</label>
          <input id="brand" className="field" maxLength={60} value={branding} onChange={(e) => setBranding(e.target.value)} placeholder="Shown on the room's screen — defaults to the meeting title" />
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Toggle checked={lobby} onChange={setLobby} label="Waiting lobby" hint="You admit each guest before they enter." />
          <Toggle checked={together} onChange={setTogether} label="Everyone walks in together" hint="Guests wait until you start the meeting. Off: people take a seat as they arrive." />
          <Toggle checked={inPerson} onChange={setInPerson} label="We are all in one room" hint="In-person mode: speakers start off on every device to prevent echo. You can change it during the meeting." />
        </div>
        {err && <p role="alert" className="rounded-lg border border-danger/50 bg-danger/10 px-3 py-2 text-sm text-danger">{err}</p>}
        <button className="btn-primary w-full sm:w-auto" disabled={busy}>{busy ? "Creating…" : "Create meeting"}</button>
      </form>
    </Page>
  );
}
