import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { useStage } from "../components/useStage";
import { Fallback3D } from "../components/Fallback3D";
import { Link, navigate } from "../lib/router";
import { introSeen, markIntroSeen, prefersReducedMotion } from "../lib/prefs";
import { loadCity, buildCity, cropCity } from "../three/city/CityScene";
import { createVenusTower } from "../three/city/VenusTower";
import { buildJourney, type Chapter } from "../three/city/cinematic";
import { createOutdoorLighting, pickAtmosphereForNow, PRESETS, type Atmosphere } from "../three/atmosphere";
import { config } from "../config";
import { setBillboardMessages } from "../three/city/VenusTower";
import { startWalkMode, type WalkMode } from "../three/city/walkMode";
import type { Poi, UberState } from "../three/city/explore";
import { WalkHud } from "./home/WalkHud";
import { GemmaLauncher } from "../components/Gemma";
import { getIdentity, randomAvatar, type Avatar } from "../lib/prefs";
import { loadSite, useSession, useSite, type Site, type User } from "../lib/platform";

type Mode = "loading" | "intro" | "explore" | "walk";

function personaFor(user: User | null): { avatar: Avatar & { aura?: boolean }; name: string; badge: string } {
  if (user) { const p = user.persona as unknown as Avatar & { aura?: boolean }; return { avatar: { ...randomAvatar(), ...p }, name: user.name, badge: user.role === "ceo" ? "CEO · VENUS DIGITAL SOLUTIONS" : user.role === "employee" ? (user.department ?? "VENUS TEAM").toUpperCase() : "CLIENT" }; }
  const id = getIdentity();
  return { avatar: id?.avatar ?? randomAvatar(), name: id?.name ?? "Visitor", badge: "VISITOR" };
}

export default function HomePage() {
  const [progress, setProgress] = useState(0);
  const [mode, setMode] = useState<Mode>("loading");
  const [chapter, setChapter] = useState<Chapter | null>(null);
  const [fade, setFade] = useState(false);
  const [atmo, setAtmo] = useState<Atmosphere>(() => pickAtmosphereForNow());
  const [attribution, setAttribution] = useState("");
  const query = new URLSearchParams(location.search);
  const wantWalk = useRef(query.get("explore") === "1");
  const wantUber = useRef(query.get("uber") === "1");
  const wantIntro = useRef(!wantWalk.current && !introSeen() && !prefersReducedMotion());
  const { user } = useSession();
  const site = useSite();
  const userRef = useRef(user); userRef.current = user;
  const siteRef = useRef<Site | null>(site); siteRef.current = site;
  const [prompt, setPrompt] = useState<{ poi: Poi; label: string } | null>(null);
  const [uber, setUber] = useState<UberState>({ phase: "idle" });
  const [nearCar, setNearCar] = useState(false);
  const [pos, setPos] = useState({ x: 0, z: 0, yaw: 0 });
  const walkRef = useRef<WalkMode | null>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const [showLabels, setShowLabels] = useState(true);
  const showLabelsRef = useRef(true); showLabelsRef.current = showLabels;
  const ctl = useRef<{ startIntro: () => void; explore: () => void; walk: () => void; setAtmo: (a: Atmosphere) => void } | null>(null);

  const enter = () => { markIntroSeen(); setFade(true); setTimeout(() => navigate("/reception"), 650); };

  const { ref, error } = useStage(async (stage) => {
    const [fullData] = await Promise.all([loadCity((f) => setProgress(f * 0.7)), loadSite().catch(() => {})]);
    const data = cropCity(fullData, stage.profile); // low quality: lighter city for low-memory devices
    const s0 = siteRef.current;
    if (s0?.billboards.length) setBillboardMessages(s0.billboards.map((b) => ({ kicker: b.kind === "social" ? "FOLLOW" : b.kind === "website" ? "VISIT" : "VENUS DIGITAL SOLUTIONS", headline: b.title, sub: b.body.toUpperCase() })));
    setAttribution(data.attribution);
    const lighting = createOutdoorLighting(stage.scene, stage.profile);
    const city = buildCity(data, stage.profile);
    setProgress(0.85);
    const tower = createVenusTower({ shadows: stage.profile.shadows });
    // place the tower at its Upper Hill site, entrance facing the CBD
    const site = new THREE.Vector3(data.venus.x, 0, data.venus.z);
    tower.group.position.copy(site);
    tower.group.rotation.y = Math.atan2(-site.x, -site.z);
    tower.group.updateMatrixWorld(true);
    stage.scene.add(city.group, tower.group);
    void stage.enableBloom(0.45, 0.6, 0.86);

    let night = 0;
    const applyAtmo = (a: Atmosphere) => { night = lighting.apply(a, stage.renderer, site).night; city.setNight(night); };
    applyAtmo(atmo);

    const journey = buildJourney(tower.group.matrixWorld, data.landmarks);

    // Floating landmark labels (projected each frame; DOM updated directly for performance)
    const LABELS: [RegExp, string, number?][] = [[/^Kenyatta International/, "KICC"], [/^Times Tower$/, "Times Tower"], [/^CBK Pension Towers$/, "CBK Pension Towers"], [/^Kenya Parliament/, "Parliament Buildings", 56], [/^Teleposta Towers$/, "Teleposta Towers"], [/^Britam Tower$/, "Britam Tower"], [/^UAP Old Mutual Tower$/, "UAP Old Mutual Tower"], [/^GTC office Tower$/, "GTC · Westlands"]];
    const labelPts: { name: string; p: THREE.Vector3; el?: HTMLDivElement }[] = [];
    for (const [re, name, hOverride] of LABELS) { const l = data.landmarks.find((x) => re.test(x.n)); if (l) labelPts.push({ name, p: new THREE.Vector3(l.x, (hOverride ?? l.h) + 10, l.z) }); }
    const uhuru = data.parks.find((x) => x.n === "Uhuru Park");
    if (uhuru) { let x = 0, z = 0; const n = uhuru.p.length / 2; for (let i = 0; i < n; i++) { x += uhuru.p[2 * i]; z += uhuru.p[2 * i + 1]; } labelPts.push({ name: "Uhuru Park", p: new THREE.Vector3(x / n, 12, z / n) }); }
    labelPts.push({ name: "Venus Tower · VenusHQ", p: site.clone().setY(380) });
    const host = labelsRef.current;
    if (host) { host.innerHTML = ""; for (const l of labelPts) { const el = document.createElement("div"); el.className = "absolute left-0 top-0 whitespace-nowrap rounded-full border border-white/20 bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm will-change-transform"; el.textContent = l.name; el.style.display = "none"; host.appendChild(el); l.el = el; } }
    const proj = new THREE.Vector3();
    const updateLabels = () => {
      const w = stage.container.clientWidth, h = stage.container.clientHeight;
      for (const l of labelPts) {
        if (!l.el) continue;
        const dist = stage.camera.position.distanceTo(l.p);
        proj.copy(l.p).project(stage.camera);
        const visible = showLabelsRef.current && proj.z < 1 && Math.abs(proj.x) < 1.05 && Math.abs(proj.y) < 1.05 && dist < 3200;
        l.el.style.display = visible ? "block" : "none";
        if (visible) { l.el.style.transform = `translate(${(proj.x * 0.5 + 0.5) * w}px, ${(-proj.y * 0.5 + 0.5) * h}px) translate(-50%, -100%)`; l.el.style.opacity = String(Math.min(1, (3200 - dist) / 800)); }
      }
    };
    const controls = new OrbitControls(stage.camera, stage.renderer.domElement);
    controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.47; controls.minDistance = 80; controls.maxDistance = 3500;
    controls.autoRotate = !prefersReducedMotion(); controls.autoRotateSpeed = 0.25;
    controls.enabled = false;

    let playing = false, time = 0, lastChapter = -1;
    const p = new THREE.Vector3(), l = new THREE.Vector3();
    const stopWalk = () => { walkRef.current?.dispose(); walkRef.current = null; setPrompt(null); setUber({ phase: "idle" }); setNearCar(false); };
    const walk = () => {
      playing = false; controls.enabled = false; controls.autoRotate = false; setChapter(null);
      if (walkRef.current) return;
      const s = siteRef.current;
      walkRef.current = startWalkMode(stage, data, tower.group, personaFor(userRef.current), { locations: s?.locations ?? [], pedestrians: s?.city.pedestrians !== false, uber: s?.city.deonUber !== false }, {
        onPrompt: setPrompt, onUber: setUber, onNearCar: setNearCar, onPosition: (x, z, yaw) => setPos({ x, z, yaw }),
      });
      setMode("walk");
      if (wantUber.current) { wantUber.current = false; setTimeout(() => walkRef.current?.callUber(), 600); }
    };
    const explore = () => {
      stopWalk();
      playing = false; setMode("explore"); setChapter(null); controls.autoRotate = !prefersReducedMotion();
      const center = site.clone().setY(150);
      stage.camera.position.copy(site).add(new THREE.Vector3(-site.x, 0, -site.z).normalize().multiplyScalar(620)).setY(260);
      controls.target.copy(center); controls.enabled = true; controls.update();
    };
    // QA helper: /?introAt=SECONDS freezes the intro at that moment of the journey.
    const freezeAt = Number(new URLSearchParams(location.search).get("introAt") ?? NaN);
    const startIntro = () => { time = Number.isFinite(freezeAt) ? freezeAt : 0; lastChapter = -1; playing = true; controls.enabled = false; setMode("intro"); };
    ctl.current = { startIntro, explore, walk, setAtmo: applyAtmo };

    stage.onFrame((dt) => {
      city.update(dt);
      tower.update(dt, night);
      if (playing) {
        if (!Number.isFinite(freezeAt)) time += dt;
        journey.sample(time, p, l);
        stage.camera.position.copy(p); stage.camera.lookAt(l);
        const idx = journey.chapters.findLastIndex((c) => c.at <= time);
        if (idx !== lastChapter) { lastChapter = idx; setChapter(journey.chapters[idx]); }
        if (time >= journey.duration) { playing = false; enter(); }
      } else if (walkRef.current) walkRef.current.update(dt);
      else if (controls.enabled) controls.update();
      updateLabels();
    });
    setProgress(1);
    if (wantWalk.current) walk(); else if (wantIntro.current || Number.isFinite(freezeAt)) startIntro(); else explore();
    return () => { stopWalk(); controls.dispose(); };
  });

  useEffect(() => { ctl.current?.setAtmo(atmo); }, [atmo]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && mode === "intro") { markIntroSeen(); ctl.current?.explore(); } };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, [mode]);

  return (
    <div className="fixed inset-0 overflow-hidden bg-ink">
      <div ref={ref} className="absolute inset-0" aria-label="3D view of Nairobi and the Venus Tower" role="img" />
      <div ref={labelsRef} className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden />
      {error && <Fallback3D message={error} title="VenusHQ, Nairobi" />}

      {/* Cinematic letterbox + captions */}
      {mode === "intro" && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[7vh] bg-black/85" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[7vh] bg-black/85" />
          {chapter && (
            <div key={chapter.title} className="fade-in pointer-events-none absolute bottom-[11vh] left-6 md:left-12">
              <p className="eyebrow">{chapter.title}</p>
              <p className="display mt-2 max-w-lg text-2xl text-white drop-shadow md:text-4xl">{chapter.caption}</p>
            </div>
          )}
          <div className="absolute right-4 top-[calc(7vh+12px)] flex gap-2 md:right-8">
            <button className="btn-ghost" onClick={() => { markIntroSeen(); ctl.current?.explore(); }}>Skip intro</button>
            <button className="btn-primary" onClick={enter}>Enter VenusHQ</button>
          </div>
        </>
      )}

      {/* Explore mode hero */}
      {(mode === "explore" || error) && (
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-ink/90 via-ink/40 to-transparent">
          <div className="pointer-events-auto fade-in flex h-full max-w-xl flex-col justify-center px-6 pt-16 md:px-14">
            <p className="eyebrow">Upper Hill · Nairobi, Kenya</p>
            <h1 className="display mt-4 text-4xl leading-[1.05] md:text-6xl">Visit Venus.<br /><span className="text-brand">Host your next meeting at VenusHQ.</span></h1>
            <p className="mt-5 max-w-md text-mist">The virtual headquarters of {config.companyName}. Step into the tower, explore our services, and meet in a real room — not a grid.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              {!error && <button className="btn-red" onClick={() => ctl.current?.walk()}>Explore Nairobi on foot</button>}
              <button className="btn-primary" onClick={enter}>Enter VenusHQ</button>
              <Link to="/meetings/new" className="btn-ghost">Host a meeting</Link>
              <Link to="/join" className="btn-ghost">Join with a code</Link>
            </div>
            {!error && <button className="mt-6 w-fit text-sm text-mist underline-offset-4 hover:text-paper hover:underline" onClick={() => ctl.current?.startIntro()}>▶ Replay the Nairobi arrival</button>}
          </div>
        </div>
      )}

      {mode === "walk" && walkRef.current && (
        <WalkHud api={walkRef.current} prompt={prompt} uber={uber} nearCar={nearCar} pos={pos} onExit={() => ctl.current?.explore()} />
      )}
      {mode === "explore" && <GemmaLauncher place="City overview" />}

      {mode !== "loading" && mode !== "walk" && !error && (
        <div className="absolute bottom-3 right-3 flex items-center gap-2 md:bottom-5 md:right-5">
          <button className={`panel px-3 py-2 text-xs ${showLabels ? "text-paper" : "text-mist"}`} aria-pressed={showLabels} onClick={() => setShowLabels(!showLabels)}>Landmarks</button>
          <div className="panel flex p-1 text-xs" role="radiogroup" aria-label="Time of day">
            {(Object.keys(PRESETS) as Atmosphere[]).map((a) => (
              <button key={a} role="radio" aria-checked={atmo === a} onClick={() => setAtmo(a)} className={`rounded-lg px-2.5 py-1.5 capitalize ${atmo === a ? "bg-brand text-white" : "text-mist hover:text-paper"}`}>{a === "golden" ? "Golden hour" : a}</button>
            ))}
          </div>
        </div>
      )}
      {attribution && <p className="absolute bottom-1 left-2 text-[10px] text-white/50">{attribution} · Venus Tower is a fictional design</p>}

      {mode === "loading" && !error && (
        <div className="absolute inset-0 grid place-items-center bg-ink">
          <div className="w-64 text-center">
            <p className="display text-xl tracking-[0.3em]">VENUS<span className="text-brand">HQ</span></p>
            <p className="mt-2 text-xs text-mist">Building Nairobi…</p>
            <div className="mt-5 h-[2px] w-full overflow-hidden rounded bg-line"><div className="h-full bg-brand transition-all" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
            <button className="mt-8 text-xs text-mist underline" onClick={enter}>Skip and enter VenusHQ</button>
          </div>
        </div>
      )}
      <div className={`pointer-events-none absolute inset-0 bg-black transition-opacity duration-700 ${fade ? "opacity-100" : "opacity-0"}`} />
    </div>
  );
}
