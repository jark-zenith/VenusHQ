/** Assembles walk mode (player, POIs, pavilions, pedestrians, Deon Uber) on top of the built city. */
import * as THREE from "three";
import type { Stage } from "../engine";
import type { CityData } from "./CityScene";
import { buildCollision, buildRoadGraph, createPavilion, createPedestrians, createPoiMarkers, createUber, createWalker, type Poi, type UberState, type RoadGraph } from "./explore";
import type { Avatar } from "../../lib/prefs";
import { brand } from "../../lib/brand";
import { DISTRICTS } from "./districts";

export interface WalkSiteInfo {
  locations: { id: string; name: string; kind: string; x: number; z: number; description: string }[];
  pedestrians: boolean; uber: boolean;
}
export interface WalkCallbacks {
  onPrompt: (p: { poi: Poi; label: string } | null) => void;
  onUber: (s: UberState) => void;
  onNearCar: (near: boolean) => void;
  onPosition: (x: number, z: number, yaw: number) => void;
}

const LABEL: Record<string, string> = { entrance: "Enter Venus Tower", shop: "Go inside", billboard: "View billboards", gemma: "Talk to Gemma", landmark: "About this place", park: "About this place", custom: "Look" };

let graphCache: { data: CityData; graph: RoadGraph } | null = null;

export function startWalkMode(stage: Stage, data: CityData, tower: THREE.Object3D, persona: { avatar: Avatar & { aura?: boolean }; name: string; badge: string }, site: WalkSiteInfo, cb: WalkCallbacks) {
  tower.updateMatrixWorld(true);
  const towerInv = tower.matrixWorld.clone().invert();
  const local = (x: number, z: number) => new THREE.Vector3(x, 0, z).applyMatrix4(tower.matrixWorld);
  const collision = buildCollision(data, towerInv, stage.profile.minBuildingArea);
  if (!graphCache || graphCache.data !== data) graphCache = { data, graph: buildRoadGraph(data) };
  const graph = graphCache.graph;

  // Venus plaza POIs follow the tower's actual placement; other locations come from the database.
  const entrance = local(0, 40), service = local(38, 42), movies = local(-38, 42), gemmaKiosk = local(10, 44), billboard = local(-50, 84);
  const venusPois: Poi[] = [
    { id: "venus-entrance", name: "Venus Tower · Reception", kind: "entrance", x: entrance.x, z: entrance.z, description: "Walk in to reception and meet Gemma.", radius: 6 },
    { id: "service-centre", name: "Venus Service Centre", kind: "shop", x: service.x, z: service.z, description: "Every Venus service, packages and quote requests.", radius: 6 },
    { id: "movie-shop", name: "Venus Movie Shop", kind: "shop", x: movies.x, z: movies.z, description: "Browse the movie catalogue (browse only).", radius: 6 },
    { id: "gemma-kiosk", name: "Ask Gemma (AI)", kind: "gemma", x: gemmaKiosk.x, z: gemmaKiosk.z, description: "Gemma, our AI receptionist, can help you find your way.", radius: 4 },
    { id: "billboard", name: "Venus billboard", kind: "billboard", x: billboard.x, z: billboard.z, description: "Services, website, announcements and @teravex.ai.", radius: 9 },
  ];
  const venusIds = new Set(venusPois.map((p) => p.id));
  const pois: Poi[] = [...venusPois, ...site.locations.filter((l) => !venusIds.has(l.id)).map((l) => ({ ...l, radius: l.kind === "landmark" || l.kind === "park" ? 28 : 8 })), ...DISTRICTS.map((d) => ({ ...d }))];
  // Landmark POIs sit at building centres; move their trigger to the nearest walkable spot.
  for (const p of pois) if (collision.blocked(p.x, p.z, 0.5)) {
    for (let r = 4; r < 120; r += 4) {
      let found = false;
      for (let a = 0; a < 16 && !found; a++) { const x = p.x + Math.cos((a / 16) * Math.PI * 2) * r, z = p.z + Math.sin((a / 16) * Math.PI * 2) * r; if (!collision.blocked(x, z, 1)) { p.x = x; p.z = z; found = true; } }
      if (found) break;
    }
  }

  const group = new THREE.Group(); stage.scene.add(group);
  const markers = createPoiMarkers(pois); group.add(markers.group);
  const yawTo = (from: THREE.Vector3, to: THREE.Vector3) => Math.atan2(-(to.x - from.x), -(to.z - from.z));
  const towerCentre = local(0, 0);
  for (const [pos, title, sub, col] of [[service, "SERVICES", "VENUS DIGITAL SOLUTIONS", brand.blue], [movies, "MOVIE SHOP", "BROWSE ONLY", brand.red], [gemmaKiosk, "ASK GEMMA", "AI RECEPTIONIST", brand.blue]] as const) {
    const pav = createPavilion(title, sub, col); pav.position.copy(pos);
    pav.rotation.y = yawTo(pos, towerCentre) + Math.PI; // sign faces away from the tower, toward arriving visitors
    if (title === "ASK GEMMA") pav.scale.setScalar(0.45);
    group.add(pav);
  }

  const start = local(0, 58);
  const walker = createWalker(stage.camera, stage.renderer.domElement, { avatar: persona.avatar, name: persona.name, badge: persona.badge, start, startYaw: yawTo(start, towerCentre), collision });
  group.add(walker.player.group);
  walker.snapCamera();
  const prevNear = stage.camera.near, prevFar = stage.camera.far;
  stage.camera.near = 0.2; stage.camera.far = stage.profile.traffic < 500 ? 6000 : 14000; stage.camera.updateProjectionMatrix();

  const peds = createPedestrians(graph, stage.profile.traffic < 500 ? 16 : 70);
  peds.setCount(site.pedestrians ? (stage.profile.traffic < 500 ? 16 : 70) : 0);
  group.add(peds.group);

  let riding = false;
  const uber = createUber(graph, stage.scene, (s) => { cb.onUber(s); });

  let lastPrompt: string | null = null, nearCar = false, posTick = 0;
  const camTarget = new THREE.Vector3(), camOffset = new THREE.Vector3();
  function update(dt: number) {
    uber.update(dt);
    if (riding) {
      const c = uber.car.group;
      walker.player.group.position.copy(c.position);
      camOffset.set(0, 7, 16).applyAxisAngle(new THREE.Vector3(0, 1, 0), c.rotation.y);
      camTarget.copy(c.position).add(camOffset);
      stage.camera.position.lerp(camTarget, Math.min(1, dt * 3));
      stage.camera.lookAt(c.position.x, c.position.y + 1.5, c.position.z);
    } else walker.update(dt);
    const p = walker.pos;
    markers.update(dt, p.x, p.z);
    peds.update(dt, p.x, p.z);
    // nearest POI prompt
    let best: Poi | null = null, bd = Infinity;
    if (!riding) for (const poi of pois) { const d = Math.hypot(poi.x - p.x, poi.z - p.z); if (d < poi.radius && d < bd) { bd = d; best = poi; } }
    const key = best?.id ?? null;
    if (key !== lastPrompt) { lastPrompt = key; cb.onPrompt(best ? { poi: best, label: LABEL[best.kind] ?? "Interact" } : null); }
    const nc = !riding && uber.state.phase === "waiting" && uber.car.group.position.distanceTo(p) < 9;
    if (nc !== nearCar) { nearCar = nc; cb.onNearCar(nc); }
    if ((posTick += dt) > 0.2) { posTick = 0; cb.onPosition(p.x, p.z, walker.yaw); }
  }

  return {
    pois, walker, uber, update,
    callUber() { if (!site.uber) return; uber.call(walker.pos.x, walker.pos.z); },
    boardUber() { riding = true; walker.setEnabled(false); walker.player.group.visible = false; },
    rideTo(poi: { name: string; x: number; z: number }) { uber.rideTo(poi.name, poi.x, poi.z); },
    leaveUber() {
      const c = uber.car.group.position;
      // step out onto the pavement beside the car, away from the road if possible
      let placed = false;
      for (let r = 3; r < 40 && !placed; r += 2) for (let a = 0; a < 12 && !placed; a++) { const x = c.x + Math.cos((a / 12) * Math.PI * 2) * r, z = c.z + Math.sin((a / 12) * Math.PI * 2) * r; if (!collision.blocked(x, z, 0.6)) { walker.teleport(x, z); placed = true; } }
      riding = false; walker.setEnabled(true); walker.player.group.visible = true; walker.snapCamera();
      uber.cancel();
    },
    cancelUber() { uber.cancel(); },
    teleportTo(x: number, z: number) {
      // land on the nearest open ground (not inside a building)
      let tx = x, tz = z;
      if (collision.blocked(x, z, 0.8)) outer: for (let r = 4; r < 200; r += 4) for (let a = 0; a < 16; a++) { const nx = x + Math.cos((a / 16) * Math.PI * 2) * r, nz = z + Math.sin((a / 16) * Math.PI * 2) * r; if (!collision.blocked(nx, nz, 0.8)) { tx = nx; tz = nz; break outer; } }
      walker.teleport(tx, tz); walker.snapCamera();
    },
    roads: data.roads,
    setView: walker.setView, zoom: walker.zoom, jump: walker.jump, wave: walker.wave,
    get view() { return walker.view; },
    setEnabled(v: boolean) { walker.setEnabled(v); },
    setJoystick: walker.setJoystick, setRun: walker.setRun,
    dispose() {
      walker.dispose(); markers.dispose(); peds.dispose(); uber.dispose();
      stage.scene.remove(group);
      group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry?.dispose(); const mat = m.material as THREE.MeshBasicMaterial | undefined; mat?.map?.dispose(); mat?.dispose(); } });
      stage.camera.near = prevNear; stage.camera.far = prevFar; stage.camera.updateProjectionMatrix();
    },
  };
}
export type WalkMode = ReturnType<typeof startWalkMode>;
