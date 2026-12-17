import { useRef, useState } from "react";
import * as THREE from "three";
import { useStage } from "../components/useStage";
import { Fallback3D } from "../components/Fallback3D";
import { TopBar } from "../components/Shell";
import { Link } from "../lib/router";
import { roomById, floorLabel } from "../data/rooms";
import { buildRoom } from "../three/rooms/RoomBuilder";
import { createRig } from "../three/rig";
import { PRESETS, type Atmosphere } from "../three/atmosphere";
import NotFoundPage from "./NotFoundPage";
import { can, useSession, useSite, type Announcement } from "../lib/platform";
import { canvasTexture } from "../three/engine";
import { brand } from "../lib/brand";
import { RequireRole } from "../components/RequireRole";
import { GemmaLauncher } from "../components/Gemma";

function announcementsTexture(items: Announcement[]) {
  return canvasTexture(1600, 900, (ctx, w, h) => {
    ctx.fillStyle = "#070b14"; ctx.fillRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, w, 0); g.addColorStop(0, brand.blue); g.addColorStop(0.55, brand.silver); g.addColorStop(1, brand.red);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, 10);
    ctx.fillStyle = brand.blue; ctx.font = `600 34px "Segoe UI",sans-serif`; ctx.letterSpacing = "10px"; ctx.fillText("VENUS ANNOUNCEMENTS", 80, 110);
    ctx.letterSpacing = "0px";
    if (!items.length) { ctx.fillStyle = "#98a3b6"; ctx.font = `400 40px "Segoe UI",sans-serif`; ctx.fillText("No announcements right now.", 80, 250); return; }
    let y = 220;
    for (const a of items.slice(0, 4)) {
      ctx.fillStyle = "#f6f8fb"; ctx.font = `600 52px "Segoe UI",sans-serif`; ctx.fillText(a.title.slice(0, 48), 80, y);
      ctx.fillStyle = "#98a3b6"; ctx.font = `400 32px "Segoe UI",sans-serif`; ctx.fillText(a.body.replace(/\s+/g, " ").slice(0, 90), 80, y + 50);
      y += 165;
    }
  }).tex;
}

export default function RoomPage({ id }: { id: string }) {
  const room = roomById(id);
  const { user, loaded } = useSession();
  if (!room) return <NotFoundPage />;
  if (room.access && room.access !== "public" && (!loaded || !can(user, room.access))) return <RequireRole role={room.access}>{() => null}</RequireRole>;
  return <RoomView id={id} />;
}

function RoomView({ id }: { id: string }) {
  const room = roomById(id)!;
  const site = useSite();
  const annKey = site?.announcements.map((a) => a.id).join(",") ?? "";
  const [atmo, setAtmo] = useState<Atmosphere>("golden");
  const nav = useRef<{ screen: () => void; overview: () => void; seat: () => void }>({ screen() {}, overview() {}, seat() {} });
  const { ref, error } = useStage((stage) => {
    if (!room) return;
    const built = buildRoom(room, atmo, { shadows: stage.profile.shadows });
    stage.scene.add(built.group);
    if (room.kind === "announcements" && site) built.setScreen(announcementsTexture(site.announcements));
    stage.scene.background = new THREE.Color("#0a0c10");
    stage.camera.near = 0.05; stage.camera.fov = 55; stage.camera.updateProjectionMatrix();
    const rig = createRig(stage.camera, stage.renderer.domElement, { maxDistance: Math.max(...room.size) * 1.2 });
    stage.camera.position.copy(built.views.overview.pos).add(new THREE.Vector3(0, 1, 2)); rig.controls.target.copy(built.views.overview.look);
    rig.flyTo(built.views.overview, 1.8);
    nav.current = { screen: () => rig.flyTo(built.views.screen), overview: () => rig.flyTo(built.views.overview), seat: () => rig.flyTo(built.seatView(0)) };
    stage.onFrame((dt) => rig.update(dt));
    return () => rig.dispose();
  }, [id, atmo, annKey]);
  return (
    <div className="fixed inset-0 bg-ink">
      <div ref={ref} className="absolute inset-0" role="img" aria-label={`3D view of the ${room.name}`} />
      {error && <Fallback3D message={error} title={room.name} />}
      <TopBar overlay />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-3 p-3 md:flex-row md:items-end md:justify-between md:p-6">
        <section className="panel pointer-events-auto fade-in max-w-md p-5">
          <p className="eyebrow">{floorLabel(room.floor)} · VenusHQ</p>
          <h1 className="display mt-1.5 text-2xl">{room.name}</h1>
          <p className="mt-1.5 text-sm text-mist">{room.tagline}</p>
          <div className="mt-3 flex flex-wrap gap-1.5"><span className="chip">Up to {room.capacity} people</span>{room.features.map((f) => <span key={f} className="chip">{f}</span>)}</div>
          {room.kind === "announcements" && site && (
            <ul className="mt-3 max-h-40 space-y-2 overflow-y-auto text-sm">{site.announcements.map((a) => <li key={a.id}><p className="font-medium">{a.title}</p><p className="text-xs text-mist">{a.body}</p></li>)}{!site.announcements.length && <li className="text-xs text-mist">No announcements right now.</li>}</ul>
          )}
          {room.kind === "office" && <p className="mt-3 rounded-lg border border-line p-2 text-xs text-mist">{room.department} office · <Link to="/workspace" className="text-paper hover:text-brand">open your workspace</Link> for assignments, enquiries and announcements.</p>}
          <div className="mt-4 flex gap-2">
            <Link to={`/meetings/new?room=${room.id}`} className="btn-primary flex-1">Host a meeting here</Link>
            <Link to="/directory" className="btn-ghost">Directory</Link>
          </div>
        </section>
        <div className="pointer-events-auto flex flex-wrap gap-2">
          <div className="panel flex p-1 text-xs">
            <button className="rounded-lg px-3 py-1.5 hover:bg-ink-3" onClick={() => nav.current.overview()}>Room view</button>
            <button className="rounded-lg px-3 py-1.5 hover:bg-ink-3" onClick={() => nav.current.seat()}>Sit down</button>
            <button className="rounded-lg px-3 py-1.5 hover:bg-ink-3" onClick={() => nav.current.screen()}>Look at screen</button>
          </div>
          <div className="panel flex p-1 text-xs">
            {(Object.keys(PRESETS) as Atmosphere[]).map((a) => <button key={a} onClick={() => setAtmo(a)} className={`rounded-lg px-2.5 py-1.5 capitalize ${atmo === a ? "bg-brand text-white" : "text-mist"}`}>{a === "golden" ? "Golden" : a}</button>)}
          </div>
        </div>
      </div>
      <GemmaLauncher place={room.name} />
    </div>
  );
}
