import { useEffect, useRef, useState } from "react";
import type { Poi, UberState } from "../../three/city/explore";
import { navigate } from "../../lib/router";
import { useSite, type Billboard } from "../../lib/platform";
import { MiniMap } from "./MiniMap";

export interface HudApi {
  callUber: () => void; boardUber: () => void; rideTo: (p: { name: string; x: number; z: number }) => void; leaveUber: () => void; cancelUber: () => void;
  setJoystick: (x: number, y: number) => void; setRun: (v: boolean) => void; setEnabled: (v: boolean) => void; teleportTo: (x: number, z: number) => void;
  pois: Poi[];
  roads: { p: number[]; w: number; k: string }[];
  setView: (v: number) => void; zoom: (f: number) => void; jump: () => void; wave: () => void; readonly view: number;
}

const fmtDist = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);
const fmtEta = (s: number) => (s < 60 ? `${Math.max(1, Math.round(s))} s` : `${Math.round(s / 60)} min`);
const dirName = (dx: number, dz: number) => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360 / 45) % 8];

export function WalkHud({ api, prompt, uber, nearCar, pos, onExit }: { api: HudApi; prompt: { poi: Poi; label: string } | null; uber: UberState; nearCar: boolean; pos: { x: number; z: number; yaw: number }; onExit: () => void }) {
  const site = useSite();
  const [card, setCard] = useState<Poi | null>(null);
  const [picking, setPicking] = useState(false);
  const [view, setViewState] = useState(0);
  const cycleView = () => { api.setView(api.view + 1); setViewState(api.view); };
  const [help, setHelp] = useState(true);
  const touch = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
  const uberEnabled = site?.city.deonUber !== false;

  const interact = () => {
    if (nearCar) { api.boardUber(); setPicking(true); return; }
    if (!prompt) return;
    const p = prompt.poi;
    if (p.id === "venus-entrance") navigate("/reception");
    else if (p.id === "service-centre") navigate("/services");
    else if (p.id === "movie-shop") navigate("/movies");
    else if (p.kind === "gemma") navigate("/reception"); // Gemma greets visitors in person at the reception desk
    else setCard(p);
  };
  const interactRef = useRef(interact); interactRef.current = interact;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input,textarea,select")) return;
      if (e.key === "e" || e.key === "E" || e.key === "Enter") interactRef.current();
      if ((e.key === "u" || e.key === "U") && uberEnabled) api.callUber();
      if (e.key === "Escape") setCard(null);
      if (e.key === "v" || e.key === "V") setTimeout(() => setViewState(api.view));
      if (e.key === "h" || e.key === "H") setHelp((h) => !h);
    };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, [api, uberEnabled]);
  useEffect(() => { api.setEnabled(!picking); }, [picking, api]);
  useEffect(() => { const t = setTimeout(() => setHelp(false), 12000); return () => clearTimeout(t); }, []);

  const destinations = api.pois.filter((p) => p.kind !== "gemma" && p.id !== "billboard").map((p) => ({ ...p, d: Math.hypot(p.x - pos.x, p.z - pos.z) })).sort((a, b) => a.d - b.d);
  const nearbyList = destinations.filter((d) => d.kind === "landmark" || d.kind === "park").slice(0, 3);

  return (
    <>
      <MiniMap roads={api.roads} pois={api.pois} pos={pos} yaw={pos.yaw} onTravel={(x, z) => api.teleportTo(x, z)} className={touch ? "top-16 left-1/2 -translate-x-1/2 scale-75 origin-top" : "bottom-3 left-3"} />
      {/* top-left: mode + compass list */}
      <div className="pointer-events-none absolute left-3 top-16 z-20 max-w-[260px] space-y-2">
        <div className="panel pointer-events-auto p-3 text-xs">
          <p className="font-semibold text-paper">Exploring Nairobi on foot</p>
          {help && <p className="mt-1 text-mist">{touch ? "Left thumb: move · drag right side: look · Run toggle below." : "WASD / arrows to move · Shift run · Space jump · G wave · drag to look · scroll or +/− zoom · V camera view (close / street / aerial) · M city map · E interact · U Deon Uber · H hides help"}</p>}
          <ul className="mt-2 space-y-0.5 text-mist">{nearbyList.map((d) => <li key={d.id}>{d.name} · {fmtDist(d.d)} {dirName(d.x - pos.x, d.z - pos.z)}</li>)}</ul>
        </div>
      </div>
      <div className="absolute right-3 top-16 z-20 flex flex-col items-end gap-2">
        <button className="btn-ghost !py-1.5 text-xs" onClick={onExit}>Leave walk mode</button>
        <div className="panel flex items-center gap-1 p-1 text-xs">
          <button className="rounded px-2 py-1 hover:bg-white/10" onClick={cycleView} title="Camera view (V)">👁 {["Close", "Street", "Aerial"][view]}</button>
          <button className="rounded px-2 py-1 hover:bg-white/10" onClick={() => api.zoom(0.8)} aria-label="Zoom in">＋</button>
          <button className="rounded px-2 py-1 hover:bg-white/10" onClick={() => api.zoom(1.25)} aria-label="Zoom out">−</button>
          <button className="rounded px-2 py-1 hover:bg-white/10" onClick={() => api.wave()} title="Wave (G)">👋</button>
          <button className="rounded px-2 py-1 hover:bg-white/10" onClick={() => api.jump()} title="Jump (Space)">⤒</button>
        </div>
        {uberEnabled && uber.phase === "idle" && <button className="btn-primary !py-1.5 text-xs" onClick={() => api.callUber()}>🚗 Call Deon Uber</button>}
      </div>

      {/* interaction prompt */}
      {(prompt || nearCar) && !card && !picking && (
        <button onClick={interact} className="panel fade-in absolute bottom-24 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 px-4 py-2.5 text-sm">
          <kbd className="grid h-7 w-7 place-items-center rounded-md border border-line bg-ink-3 text-xs font-bold">E</kbd>
          <span>{nearCar ? "Get into Deon Uber" : <>{prompt!.label} · <span className="text-mist">{prompt!.poi.name}</span></>}</span>
        </button>
      )}

      {/* Deon Uber status */}
      {uber.phase !== "idle" && !picking && (
        <div className="panel absolute bottom-24 right-3 z-20 w-72 p-4 text-sm md:bottom-6">
          <p className="flex items-center gap-2 font-semibold">Deon Uber <span className="rounded bg-blue/20 px-1.5 text-[10px] uppercase tracking-wider text-blue">self-driving · simulated</span></p>
          {uber.phase === "arriving" && <p className="mt-1 text-mist">Your car is on the way · {fmtDist(uber.distance)} · about {fmtEta(uber.eta)}. Follow the blue route.</p>}
          {uber.phase === "waiting" && <p className="mt-1 text-mist">Deon has arrived. Walk to the car and press <strong>E</strong> to get in.</p>}
          {uber.phase === "riding" && <p className="mt-1 text-mist">Driving to <span className="text-paper">{uber.destination}</span> · {fmtDist(uber.distance)} · about {fmtEta(uber.eta)}</p>}
          {uber.phase === "arrived" && <><p className="mt-1 text-mist">You've arrived at <span className="text-paper">{uber.destination}</span>.</p><button className="btn-primary mt-3 w-full" onClick={() => api.leaveUber()}>Get out</button></>}
          {uber.phase === "error" && <p className="mt-1 text-danger">{uber.message}</p>}
          {(uber.phase === "arriving" || uber.phase === "waiting" || uber.phase === "error") && <button className="btn-ghost mt-3 w-full !py-1.5 text-xs" onClick={() => api.cancelUber()}>Cancel</button>}
        </div>
      )}

      {/* destination picker */}
      {picking && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-black/50 p-4">
          <div className="panel w-full max-w-md p-5">
            <p className="eyebrow">Deon Uber</p>
            <h2 className="display mt-1 text-xl">Where to?</h2>
            <ul className="mt-3 max-h-[50vh] space-y-1 overflow-y-auto">
              {destinations.filter((d) => d.d > 60).map((d) => (
                <li key={d.id}><button className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm hover:bg-ink-3" onClick={() => { api.rideTo(d); setPicking(false); }}><span className="flex-1">{d.name}</span><span className="text-xs text-mist">{fmtDist(d.d)}</span></button></li>
              ))}
            </ul>
            <button className="btn-ghost mt-3 w-full" onClick={() => { setPicking(false); api.leaveUber(); }}>Get out</button>
            <p className="mt-2 text-[11px] text-mist">Deon Uber is a simulation inside VenusHQ. It plans a real route over Nairobi's OpenStreetMap roads, driving on the left.</p>
          </div>
        </div>
      )}

      {/* POI card (landmarks, billboards) */}
      {card && (
        <div className="panel fade-in absolute bottom-24 left-1/2 z-30 w-[min(92vw,420px)] -translate-x-1/2 p-5">
          <p className="eyebrow">{card.kind === "billboard" ? "Venus billboard" : card.kind}</p>
          <h2 className="display mt-1 text-xl">{card.name}</h2>
          <p className="mt-1 text-sm text-mist">{card.description}</p>
          {card.kind === "billboard" && <BillboardList items={site?.billboards ?? []} />}
          <button className="btn-ghost mt-4 w-full" onClick={() => setCard(null)}>Close</button>
        </div>
      )}


      {touch && !picking && <TouchControls api={api} />}
    </>
  );
}

function BillboardList({ items }: { items: Billboard[] }) {
  return (
    <ul className="mt-3 space-y-2">
      {items.map((b) => (
        <li key={b.id}>
          <button disabled={!b.url} onClick={() => b.url && navigate(b.url)} className="w-full rounded-lg border border-line p-3 text-left hover:border-brand disabled:opacity-70">
            <p className="text-sm font-semibold">{b.title}</p>
            <p className="text-xs text-mist">{b.body}{b.url ? ` · ${b.url.replace(/^https?:\/\//, "")} ${/^https?:/.test(b.url) ? "↗" : "→"}` : ""}</p>
          </button>
        </li>
      ))}
    </ul>
  );
}

function TouchControls({ api }: { api: HudApi }) {
  const [knob, setKnob] = useState<{ x: number; y: number } | null>(null);
  const [run, setRun] = useState(false);
  const origin = useRef({ x: 0, y: 0 });
  return (
    <>
      <div className="absolute bottom-6 left-6 z-20 h-32 w-32 touch-none rounded-full border border-white/20 bg-black/30"
        onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); const r = e.currentTarget.getBoundingClientRect(); origin.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }}
        onPointerMove={(e) => { if (!e.buttons && e.pointerType !== "touch") return; const dx = e.clientX - origin.current.x, dy = e.clientY - origin.current.y; const L = Math.min(48, Math.hypot(dx, dy)), a = Math.atan2(dy, dx); const x = Math.cos(a) * L, y = Math.sin(a) * L; setKnob({ x, y }); api.setJoystick(x / 48, y / 48); }}
        onPointerUp={() => { setKnob(null); api.setJoystick(0, 0); }} onPointerCancel={() => { setKnob(null); api.setJoystick(0, 0); }}>
        <div className="absolute left-1/2 top-1/2 h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/40" style={knob ? { transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` } : undefined} />
      </div>
      <button className={`absolute bottom-10 left-44 z-20 rounded-full px-4 py-2 text-xs ${run ? "bg-brand text-white" : "bg-black/40 text-white"}`} onClick={() => { setRun(!run); api.setRun(!run); }}>Run</button>
    </>
  );
}
