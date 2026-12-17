import { useRef, useState } from "react";
import * as THREE from "three";
import { useStage } from "../components/useStage";
import { Fallback3D } from "../components/Fallback3D";
import { TopBar } from "../components/Shell";
import { Link, navigate } from "../lib/router";
import { FLOORS, floorLabel } from "../data/rooms";
import { buildReception } from "../three/rooms/Reception";
import { createRig } from "../three/rig";
import { pickAtmosphereForNow } from "../three/atmosphere";
import { getIdentity } from "../lib/prefs";
import { createAvatar } from "../three/avatar";
import { GemmaChat } from "../components/Gemma";
import { useSession, useSite } from "../lib/platform";

type Spot = "desk" | "directory" | "lifts" | "lounge";

export default function ReceptionPage() {
  const fly = useRef<(s: Spot) => void>(() => {});
  const [spot, setSpot] = useState<Spot>("desk");
  const [chat, setChat] = useState(false);
  const { user } = useSession();
  const site = useSite();
  const identity = user ? { name: user.name } : getIdentity();
  const { ref, error } = useStage((stage) => {
    const atmo = pickAtmosphereForNow();
    const rec = buildReception(atmo, { shadows: stage.profile.shadows });
    stage.scene.add(rec.group);
    // Gemma, the AI receptionist (the only AI character in VenusHQ), clearly labelled as AI.
    const gemma = createAvatar({ skin: "#7a4a2e", hair: "#141414", hairStyle: "braids", outfit: "#e8e4dc", accent: "#1f6fff", build: "slim", attire: "blazer" }, "Gemma", "AI RECEPTIONIST", { seated: false });
    gemma.group.position.copy(rec.anchors.receptionist); gemma.group.rotation.y = Math.PI; stage.scene.add(gemma.group);
    stage.scene.background = new THREE.Color("#0a0c10");
    stage.camera.fov = 55; stage.camera.near = 0.1; stage.camera.updateProjectionMatrix();
    const rig = createRig(stage.camera, stage.renderer.domElement, { maxDistance: 22, bounds: new THREE.Box3(new THREE.Vector3(-16, 0.6, -12), new THREE.Vector3(16, 9.5, 17)) });
    stage.camera.position.copy(rec.views.arrival.pos); rig.controls.target.copy(rec.views.arrival.look);
    rig.flyTo(rec.views.desk, 2.6);
    fly.current = (s) => { setSpot(s); rig.flyTo(rec.views[s]); };
    void stage.enableBloom(0.35, 0.5, 0.9);
    stage.onFrame((dt) => { rig.update(dt); gemma.update(dt, stage.camera); });
    return () => { rig.dispose(); gemma.dispose(); };
  });

  const spots: { id: Spot; label: string }[] = [{ id: "desk", label: "Reception desk" }, { id: "directory", label: "Directory kiosk" }, { id: "lifts", label: "Lifts" }, { id: "lounge", label: "Waiting lounge" }];

  return (
    <div className="fixed inset-0 bg-ink">
      <div ref={ref} className="absolute inset-0" role="img" aria-label="VenusHQ reception atrium" />
      {error && <Fallback3D message={error} title="VenusHQ Reception" />}
      <TopBar overlay />
      <div className="pointer-events-none absolute inset-0 flex flex-col justify-end gap-3 p-3 pt-16 md:flex-row md:items-end md:justify-between md:p-6">
        <section className="panel pointer-events-auto fade-in w-full max-w-md p-5 md:p-6" aria-labelledby="welcome">
          <p className="eyebrow">Ground floor · Reception</p>
          <h1 id="welcome" className="display mt-2 text-2xl md:text-3xl">{identity ? `Karibu, ${identity.name.split(" ")[0]}.` : "Karibu — welcome to VenusHQ."}</h1>
          <p className="mt-2 text-sm text-mist">You're in the reception of the Venus Tower. Where would you like to go?</p>
          {site?.gemma.enabled !== false && (
            <button onClick={() => setChat(true)} className="mt-4 flex w-full items-center gap-3 rounded-xl border border-blue/50 bg-blue/10 p-3 text-left hover:bg-blue/20">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-blue font-semibold text-white">G</span>
              <span className="text-sm"><span className="font-semibold">Talk to Gemma</span> <span className="ml-1 rounded bg-blue/25 px-1 text-[10px] uppercase tracking-wider text-blue">AI</span><br /><span className="text-xs text-mist">Our AI receptionist can explain services and show you around.</span></span>
            </button>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Link to="/meetings/new" className="btn-primary">Host a meeting</Link>
            <Link to="/join" className="btn-ghost">Join a meeting</Link>
            <Link to="/directory" className="btn-ghost">Building directory</Link>
            <Link to="/services" className="btn-ghost">Service centre</Link>
          </div>
          <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Look around the reception">
            {spots.map((s) => <button key={s.id} onClick={() => fly.current(s.id)} className={`chip ${spot === s.id ? "border-brand/60 text-paper" : "hover:text-paper"}`}>{s.label}</button>)}
          </div>
        </section>
        {chat && (
          <div className="pointer-events-auto fixed inset-x-2 bottom-2 top-16 z-40 md:static md:h-[min(560px,75vh)] md:w-[380px]">
            <div className="h-full overflow-hidden rounded-2xl border border-line bg-ink-2 shadow-2xl"><GemmaChat place="Reception desk" compact onClose={() => setChat(false)} /></div>
          </div>
        )}
        <nav className={`panel pointer-events-auto hidden w-64 p-3 ${chat ? "" : "md:block"}`} aria-label="Lift — choose a floor">
          <p className="eyebrow px-2 pb-2">Lifts</p>
          <ul className="max-h-[60vh] overflow-y-auto">
            {FLOORS.map((f) => (
              <li key={f.level}>
                <button onClick={() => navigate(f.level === 0 ? "/reception" : f.level === 2 ? "/services" : f.level === 1 ? "/rooms/announcements" : `/directory#floor-${f.level}`)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-ink-3">
                  <span className="grid h-8 w-10 place-items-center rounded-md border border-line text-xs font-semibold text-brand">{floorLabel(f.level)}</span>
                  <span className="text-sm leading-tight">{f.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <p className="pointer-events-none absolute right-3 top-16 hidden text-[11px] text-white/50 md:block">Drag to look around · scroll or pinch to zoom</p>
    </div>
  );
}
