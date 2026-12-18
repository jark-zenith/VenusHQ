/**
 * Walkable Nairobi: third-person movement with building collision, points of interest,
 * pedestrians and the Deon Uber self-driving car (a simulation that routes over the real
 * OpenStreetMap road network with A*). Everything here is client-side and simulated.
 */
import * as THREE from "three";
import type { CityData } from "./CityScene";
import { createAvatar, type AvatarHandle } from "../avatar";
import type { Avatar } from "../../lib/prefs";
import { canvasTexture } from "../engine";
import { brand } from "../../lib/brand";

// ---------------------------------------------------------------- collision
type Poly = { pts: Float32Array; minX: number; minZ: number; maxX: number; maxZ: number };
const CELL = 40;

function inside(p: Poly, x: number, z: number) {
  if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) return false;
  const a = p.pts; let c = false;
  for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) {
    const xi = a[i], zi = a[i + 1], xj = a[j], zj = a[j + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

export function buildCollision(data: CityData, towerInv: THREE.Matrix4, minArea = 0) {
  const grid = new Map<string, Poly[]>();
  for (const b of data.buildings) {
    if (b.h < 2.5) continue;
    const pts = new Float32Array(b.p);
    if (minArea > 0) { let a = 0; for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) a += pts[j] * pts[i + 1] - pts[i] * pts[j + 1]; if (Math.abs(a) / 2 < minArea) continue; } // match what is rendered
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < pts.length; i += 2) { minX = Math.min(minX, pts[i]); maxX = Math.max(maxX, pts[i]); minZ = Math.min(minZ, pts[i + 1]); maxZ = Math.max(maxZ, pts[i + 1]); }
    const poly = { pts, minX, minZ, maxX, maxZ };
    for (let gx = Math.floor(minX / CELL); gx <= Math.floor(maxX / CELL); gx++)
      for (let gz = Math.floor(minZ / CELL); gz <= Math.floor(maxZ / CELL); gz++) {
        const k = gx + "," + gz; let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(poly);
      }
  }
  const v = new THREE.Vector3();
  const hitTower = (x: number, z: number) => {
    v.set(x, 0, z).applyMatrix4(towerInv);
    return Math.abs(v.x) < 45.6 && Math.abs(v.z) < 34.6; // podium footprint (90 x 68 m)
  };
  const hitPoint = (x: number, z: number) => {
    if (hitTower(x, z)) return true;
    const l = grid.get(Math.floor(x / CELL) + "," + Math.floor(z / CELL));
    if (l) for (const p of l) if (inside(p, x, z)) return true;
    return false;
  };
  return {
    blocked(x: number, z: number, r = 0.4) {
      return hitPoint(x, z) || hitPoint(x + r, z) || hitPoint(x - r, z) || hitPoint(x, z + r) || hitPoint(x, z - r);
    },
  };
}

// ---------------------------------------------------------------- road graph + A*
const DRIVABLE = new Set(["motorway", "trunk", "primary", "secondary", "tertiary", "residential", "unclassified"]);

export function buildRoadGraph(data: CityData) {
  const ids = new Map<string, number>();
  const xs: number[] = [], zs: number[] = [], widths: number[] = [];
  const adj: number[][] = [];
  const node = (x: number, z: number, w: number) => {
    const k = Math.round(x * 2) + "," + Math.round(z * 2);
    let id = ids.get(k);
    if (id === undefined) { id = xs.length; ids.set(k, id); xs.push(x); zs.push(z); widths.push(w); adj.push([]); }
    else widths[id] = Math.max(widths[id], w);
    return id;
  };
  for (const r of data.roads) {
    if (!DRIVABLE.has(r.k)) continue;
    let prev = -1;
    for (let i = 0; i < r.p.length; i += 2) {
      const id = node(r.p[i], r.p[i + 1], r.w);
      if (prev >= 0 && prev !== id) { adj[prev].push(id); adj[id].push(prev); }
      prev = id;
    }
  }
  // spatial buckets for nearest-node lookups
  const buckets = new Map<string, number[]>();
  const B = 60;
  xs.forEach((x, i) => { const k = Math.floor(x / B) + "," + Math.floor(zs[i] / B); let l = buckets.get(k); if (!l) buckets.set(k, (l = [])); l.push(i); });

  function nearest(x: number, z: number): number {
    let best = -1, bd = Infinity;
    for (let ring = 0; ring < 12 && best < 0; ring++) {
      const cx = Math.floor(x / B), cz = Math.floor(z / B);
      for (let gx = cx - ring; gx <= cx + ring; gx++) for (let gz = cz - ring; gz <= cz + ring; gz++) {
        if (Math.max(Math.abs(gx - cx), Math.abs(gz - cz)) !== ring) continue;
        for (const i of buckets.get(gx + "," + gz) ?? []) { if (!adj[i].length) continue; const d = (xs[i] - x) ** 2 + (zs[i] - z) ** 2; if (d < bd) { bd = d; best = i; } }
      }
      if (best >= 0 && ring > 0) break;
    }
    return best;
  }

  /** A* shortest path between two nodes; returns node ids or null. */
  function astar(a: number, b: number): number[] | null {
    if (a < 0 || b < 0) return null;
    const n = xs.length, g = new Float64Array(n).fill(Infinity), came = new Int32Array(n).fill(-1), closed = new Uint8Array(n);
    const h = (i: number) => Math.hypot(xs[i] - xs[b], zs[i] - zs[b]);
    const heap: [number, number][] = []; // [f, id] binary heap
    const push = (f: number, id: number) => { heap.push([f, id]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0]; const last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    g[a] = 0; push(h(a), a);
    let guard = 0;
    while (heap.length && guard++ < 400000) {
      const [, cur] = pop();
      if (cur === b) { const path = [b]; let c = b; while (came[c] >= 0) { c = came[c]; path.push(c); } return path.reverse(); }
      if (closed[cur]) continue; closed[cur] = 1;
      for (const nb of adj[cur]) {
        if (closed[nb]) continue;
        const ng = g[cur] + Math.hypot(xs[cur] - xs[nb], zs[cur] - zs[nb]);
        if (ng < g[nb]) { g[nb] = ng; came[nb] = cur; push(ng + h(nb), nb); }
      }
    }
    return null;
  }

  /** Converts a node path into a smooth drive line on the LEFT side of the road (Kenya drives on the left). */
  function driveLine(path: number[]): THREE.Vector3[] {
    const out: THREE.Vector3[] = [];
    for (let i = 0; i < path.length; i++) {
      const a = path[Math.max(0, i - 1)], c = path[Math.min(path.length - 1, i + 1)];
      let fx = xs[c] - xs[a], fz = zs[c] - zs[a]; const L = Math.hypot(fx, fz) || 1; fx /= L; fz /= L;
      const off = Math.min(4, Math.max(1.6, widths[path[i]] * 0.22));
      out.push(new THREE.Vector3(xs[path[i]] + fz * off, 0, zs[path[i]] - fx * off)); // left normal = (fz, -fx)
    }
    return out;
  }

  /** Picks a node roughly `dist` metres of driving away (for the car to arrive from). */
  function nodeAround(start: number, dist: number): number {
    const seen = new Map<number, number>([[start, 0]]); const q = [start]; let best = start, bestErr = Infinity;
    while (q.length) {
      const c = q.shift()!; const d = seen.get(c)!;
      const err = Math.abs(d - dist); if (err < bestErr && adj[c].length >= 2) { bestErr = err; best = c; }
      if (d > dist * 1.3) continue;
      for (const nb of adj[c]) if (!seen.has(nb)) { seen.set(nb, d + Math.hypot(xs[c] - xs[nb], zs[c] - zs[nb])); q.push(nb); }
    }
    return best;
  }

  return { xs, zs, adj, nearest, astar, driveLine, nodeAround, size: xs.length };
}
export type RoadGraph = ReturnType<typeof buildRoadGraph>;

// ---------------------------------------------------------------- Deon Uber car (original design)
export function createDeonCar() {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: "#eef1f5", metalness: 0.6, roughness: 0.25 });
  const glass = new THREE.MeshStandardMaterial({ color: "#0c1626", metalness: 0.9, roughness: 0.08 });
  const dark = new THREE.MeshStandardMaterial({ color: "#14171c", roughness: 0.6 });
  const glowBlue = new THREE.MeshBasicMaterial({ color: brand.blue, toneMapped: false });
  const glowRed = new THREE.MeshBasicMaterial({ color: brand.red, toneMapped: false });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  const body = add(new THREE.BoxGeometry(2.0, 0.7, 4.6), paint, 0, 0.62, 0); body.scale.set(1, 1, 1);
  const cabin = add(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), glass, 0, 0.95, 0.15); cabin.scale.set(0.95, 0.62, 1.9);
  add(new THREE.CylinderGeometry(0.22, 0.26, 0.2, 16), dark, 0, 1.62, 0.1); // LiDAR puck
  const ring = add(new THREE.TorusGeometry(0.24, 0.025, 6, 24), glowBlue, 0, 1.67, 0.1); ring.rotation.x = Math.PI / 2;
  add(new THREE.BoxGeometry(1.7, 0.06, 0.05), glowBlue, 0, 0.78, -2.31); // front light bar (car faces -z)
  add(new THREE.BoxGeometry(1.7, 0.08, 0.05), glowRed, 0, 0.8, 2.31);
  add(new THREE.BoxGeometry(2.02, 0.05, 3.6), glowBlue, 0, 0.32, 0); // side underglow line
  for (const [x, z] of [[-0.95, -1.5], [0.95, -1.5], [-0.95, 1.5], [0.95, 1.5]]) { const w = add(new THREE.CylinderGeometry(0.36, 0.36, 0.3, 18), dark, x, 0.36, z); w.rotation.z = Math.PI / 2; }
  const sign = canvasTexture(256, 64, (ctx, w, h) => { ctx.fillStyle = "#070b14"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = brand.blue; ctx.font = `700 40px "Segoe UI",sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("DEON", w / 2, h / 2 + 2); });
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.22), new THREE.MeshBasicMaterial({ map: sign.tex, toneMapped: false, side: THREE.DoubleSide }));
  roof.position.set(0, 1.85, 0.1); g.add(roof);
  const beacon = new THREE.Mesh(new THREE.ConeGeometry(0.9, 6, 20, 1, true), new THREE.MeshBasicMaterial({ color: brand.blue, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  beacon.position.y = 6; beacon.rotation.x = Math.PI; g.add(beacon);
  return { group: g, roofSign: roof, beacon, dispose() { g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); sign.tex.dispose(); } };
}

// ---------------------------------------------------------------- pedestrians
export function createPedestrians(graph: RoadGraph, max: number) {
  const body = new THREE.CapsuleGeometry(0.22, 0.9, 3, 8); body.translate(0, 0.75, 0);
  const head = new THREE.SphereGeometry(0.13, 10, 8); head.translate(0, 1.55, 0);
  const bodies = new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ roughness: 0.8 }), max);
  const heads = new THREE.InstancedMesh(head, new THREE.MeshStandardMaterial({ roughness: 0.7 }), max);
  bodies.frustumCulled = heads.frustumCulled = false;
  const OUT = ["#1f2a44", "#5b2333", "#2f3e66", "#e8e4dc", "#1e4d45", "#3a3f4b", "#b04a2e", "#c9a227", "#1f6fff", "#e0263a"];
  const SKIN = ["#3b2219", "#5a3825", "#7a4a2e", "#8d5524", "#a86b3c"];
  const c = new THREE.Color();
  for (let i = 0; i < max; i++) { bodies.setColorAt(i, c.set(OUT[i % OUT.length])); heads.setColorAt(i, c.set(SKIN[(i * 7) % SKIN.length])); }
  type Ped = { a: number; b: number; t: number; len: number; speed: number; side: number; phase: number };
  const peds: Ped[] = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const spawn = (cx: number, cz: number): Ped | null => {
    const n = graph.nearest(cx + (Math.random() - 0.5) * 320, cz + (Math.random() - 0.5) * 320);
    if (n < 0 || !graph.adj[n].length) return null;
    const b = graph.adj[n][Math.floor(Math.random() * graph.adj[n].length)];
    const len = Math.hypot(graph.xs[b] - graph.xs[n], graph.zs[b] - graph.zs[n]);
    return { a: n, b, t: Math.random() * len, len: Math.max(1, len), speed: 1.1 + Math.random() * 0.6, side: Math.random() < 0.5 ? 1 : -1, phase: Math.random() * 6 };
  };
  let active = max;
  return {
    group: (() => { const gr = new THREE.Group(); gr.add(bodies, heads); return gr; })(),
    setCount(n: number) { active = Math.max(0, Math.min(max, n)); bodies.count = heads.count = active; },
    update(dt: number, cx: number, cz: number) {
      for (let i = 0; i < active; i++) {
        let pd = peds[i];
        if (!pd || Math.hypot(graph.xs[pd.a] - cx, graph.zs[pd.a] - cz) > 260) { const np = spawn(cx, cz); if (!np) continue; pd = peds[i] = np; }
        pd.t += pd.speed * dt; pd.phase += dt * 7;
        if (pd.t >= pd.len) { // continue to a random neighbour
          const nexts = graph.adj[pd.b].filter((x) => x !== pd.a);
          const nb = nexts.length ? nexts[Math.floor(Math.random() * nexts.length)] : pd.a;
          pd.a = pd.b; pd.b = nb; pd.t = 0; pd.len = Math.max(1, Math.hypot(graph.xs[nb] - graph.xs[pd.a], graph.zs[nb] - graph.zs[pd.a]));
        }
        const ax = graph.xs[pd.a], az = graph.zs[pd.a], bx = graph.xs[pd.b], bz = graph.zs[pd.b];
        const fx = (bx - ax) / pd.len, fz = (bz - az) / pd.len, k = pd.t / pd.len;
        const off = 7 * pd.side; // pavement beside the road
        p.set(ax + (bx - ax) * k + fz * off, Math.abs(Math.sin(pd.phase)) * 0.04, az + (bz - az) * k - fx * off);
        q.setFromAxisAngle(up, Math.atan2(-fx, -fz));
        m.compose(p, q, s); bodies.setMatrixAt(i, m); heads.setMatrixAt(i, m);
      }
      bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
    },
    dispose() { body.dispose(); head.dispose(); (bodies.material as THREE.Material).dispose(); (heads.material as THREE.Material).dispose(); },
  };
}

// ---------------------------------------------------------------- POI markers + pavilions
export interface Poi { id: string; name: string; kind: string; x: number; z: number; description: string; radius: number; }

export function createPoiMarkers(pois: Poi[]) {
  const group = new THREE.Group();
  const ringGeo = new THREE.RingGeometry(1.2, 1.5, 40);
  const beamGeo = new THREE.CylinderGeometry(0.5, 0.5, 40, 12, 1, true); beamGeo.translate(0, 20, 0);
  const items = pois.map((p) => {
    const col = p.kind === "landmark" || p.kind === "park" ? brand.silver : p.kind === "billboard" ? brand.red : brand.blue;
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, 0.15, p.z); ring.scale.setScalar(p.radius / 4);
    const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.14, toneMapped: false, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.set(p.x, 0, p.z);
    group.add(ring, beam);
    return { p, ring, beam };
  });
  let t = 0;
  return {
    group,
    update(dt: number, px: number, pz: number) {
      t += dt;
      for (const it of items) {
        const d = Math.hypot(it.p.x - px, it.p.z - pz);
        const near = d < 600;
        it.ring.visible = it.beam.visible = near;
        if (near) { (it.beam.material as THREE.MeshBasicMaterial).opacity = 0.06 + 0.1 * Math.min(1, d / 80); it.ring.rotation.z = t * 0.6; }
      }
    },
    dispose() { ringGeo.dispose(); beamGeo.dispose(); items.forEach((i) => { (i.ring.material as THREE.Material).dispose(); (i.beam.material as THREE.Material).dispose(); }); },
  };
}

/** Small glass pavilions on the Venus plaza for the Service Centre, Movie Shop and Gemma kiosk. */
export function createPavilion(title: string, sub: string, color: string) {
  const g = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({ color: "#9fb4cc", metalness: 0.9, roughness: 0.05, transparent: true, opacity: 0.45 });
  const frame = new THREE.MeshStandardMaterial({ color: "#c3cad4", metalness: 0.85, roughness: 0.3 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(9, 4.2, 6), glass); box.position.y = 2.1; g.add(box);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(10, 0.35, 7), frame); roof.position.y = 4.35; g.add(roof);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.15, 7), frame); floor.position.y = 0.07; g.add(floor);
  const sign = canvasTexture(1024, 200, (ctx, w, h) => {
    ctx.fillStyle = "#070b14"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = color; ctx.fillRect(0, h - 10, w, 10);
    ctx.fillStyle = "#ffffff"; ctx.font = `700 78px "Futura","Segoe UI",sans-serif`; ctx.textAlign = "center"; ctx.letterSpacing = "6px"; ctx.fillText(title, w / 2, 100);
    ctx.fillStyle = color; ctx.font = `500 34px "Segoe UI",sans-serif`; ctx.letterSpacing = "4px"; ctx.fillText(sub, w / 2, 160);
  });
  const s = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.75), new THREE.MeshBasicMaterial({ map: sign.tex, toneMapped: false }));
  s.position.set(0, 5.4, 3.01); g.add(s);
  const back = s.clone(); back.rotation.y = Math.PI; back.position.z = -3.01; g.add(back);
  const light = new THREE.PointLight(color, 6, 14); light.position.set(0, 3, 0); g.add(light);
  return g;
}

// ---------------------------------------------------------------- third-person walker
export interface WalkerOptions {
  avatar: Avatar & { aura?: boolean }; name: string; badge: string;
  start: THREE.Vector3; startYaw: number;
  collision: ReturnType<typeof buildCollision>;
}

export function createWalker(camera: THREE.PerspectiveCamera, dom: HTMLElement, o: WalkerOptions) {
  const player: AvatarHandle = createAvatar(o.avatar, o.name, o.badge, { seated: false });
  const pos = o.start.clone();
  player.group.position.copy(pos);
  let yaw = o.startYaw, pitch = 0.16, dist = 6.5, heading = o.startYaw;
  const keys = new Set<string>();
  let joy = { x: 0, y: 0 }, runToggle = false, enabled = true;
  // Camera views: close third-person, wide street view, and an aerial overview of the player.
  const VIEWS = [{ dist: 6.5, pitch: 0.16 }, { dist: 30, pitch: 0.45 }, { dist: 260, pitch: 1.3 }];
  let view = 0, jumpV = 0, waveT = 0;
  const setView = (v: number) => { view = ((v % VIEWS.length) + VIEWS.length) % VIEWS.length; dist = VIEWS[view].dist; pitch = VIEWS[view].pitch; };
  const zoom = (f: number) => { dist = Math.min(400, Math.max(3, dist * f)); if (dist > 120) pitch = Math.max(pitch, 0.9); };

  const onKey = (e: KeyboardEvent, down: boolean) => {
    if ((e.target as HTMLElement)?.closest?.("input,textarea,select")) return;
    const k = e.key.toLowerCase();
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift"].includes(k)) { if (down) keys.add(k); else keys.delete(k); if (k.startsWith("arrow")) e.preventDefault(); }
    if (!down || !enabled || e.repeat) return;
    if (k === "v") setView(view + 1);
    else if (k === "=" || k === "+") zoom(0.8);
    else if (k === "-") zoom(1.25);
    else if (k === " " && pos.y <= 0.001) { jumpV = 4.2; e.preventDefault(); }
    else if (k === "g") waveT = 2.5;
  };
  const kd = (e: KeyboardEvent) => onKey(e, true), ku = (e: KeyboardEvent) => onKey(e, false);
  let drag: { id: number; x: number; y: number } | null = null;
  const pd = (e: PointerEvent) => { if (e.pointerType === "touch" && e.clientX < dom.clientWidth * 0.4) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; };
  const pm = (e: PointerEvent) => { if (!drag || drag.id !== e.pointerId) return; yaw -= (e.clientX - drag.x) * 0.005; pitch = Math.min(1.45, Math.max(-0.05, pitch + (e.clientY - drag.y) * 0.004)); drag.x = e.clientX; drag.y = e.clientY; };
  const pu = (e: PointerEvent) => { if (drag?.id === e.pointerId) drag = null; };
  const wh = (e: WheelEvent) => { zoom(1 + Math.sign(e.deltaY) * 0.12); e.preventDefault(); };
  window.addEventListener("keydown", kd); window.addEventListener("keyup", ku);
  dom.addEventListener("pointerdown", pd); window.addEventListener("pointermove", pm); window.addEventListener("pointerup", pu);
  dom.addEventListener("wheel", wh, { passive: false });
  const blur = () => keys.clear(); window.addEventListener("blur", blur);

  const tmp = new THREE.Vector3(), look = new THREE.Vector3();
  let speedNow = 0;
  function update(dt: number) {
    let fx = 0, fz = 0;
    if (enabled) {
      if (keys.has("w") || keys.has("arrowup")) fz -= 1;
      if (keys.has("s") || keys.has("arrowdown")) fz += 1;
      if (keys.has("a") || keys.has("arrowleft")) fx -= 1;
      if (keys.has("d") || keys.has("arrowright")) fx += 1;
      fx += joy.x; fz += joy.y;
    }
    const mag = Math.min(1, Math.hypot(fx, fz));
    const run = keys.has("shift") || runToggle;
    const target = mag > 0.05 ? (run ? 9 : 3.6) * mag : 0;
    speedNow += (target - speedNow) * Math.min(1, dt * 6);
    if (mag > 0.05) {
      // camera-relative direction
      const sx = fx / (Math.hypot(fx, fz) || 1), sz = fz / (Math.hypot(fx, fz) || 1);
      const dx = sx * Math.cos(yaw) + sz * Math.sin(yaw), dz = -sx * Math.sin(yaw) + sz * Math.cos(yaw);
      const want = Math.atan2(-dx, -dz);
      let d = want - heading; d = Math.atan2(Math.sin(d), Math.cos(d)); heading += d * Math.min(1, dt * 10);
      const step = speedNow * dt;
      const nx = pos.x + dx * step, nz = pos.z + dz * step;
      if (!o.collision.blocked(nx, nz)) { pos.x = nx; pos.z = nz; }
      else if (!o.collision.blocked(nx, pos.z)) pos.x = nx; // slide along walls
      else if (!o.collision.blocked(pos.x, nz)) pos.z = nz;
      else speedNow *= 0.5;
    }
    if (jumpV !== 0 || pos.y > 0) { jumpV -= 12 * dt; pos.y = Math.max(0, pos.y + jumpV * dt); if (pos.y === 0) jumpV = 0; }
    if (waveT > 0) { waveT -= dt; player.setHand(waveT > 0); }
    player.group.position.copy(pos);
    player.group.rotation.y = heading;
    player.setGait(speedNow / 3.6);
    player.update(dt, camera);
    // camera orbit behind the player
    tmp.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist);
    look.set(pos.x, pos.y + 1.7, pos.z);
    const want = look.clone().add(tmp);
    want.y = Math.max(0.6, want.y + 0.5);
    camera.position.lerp(want, Math.min(1, dt * 8));
    // aim a little ahead of the player so the skyline stays in view
    look.x -= Math.sin(yaw) * 6; look.z -= Math.cos(yaw) * 6; look.y += 1.2;
    camera.lookAt(look);
  }

  return {
    player, pos,
    update,
    get speed() { return speedNow; },
    get yaw() { return yaw; },
    get view() { return view; },
    setView, zoom,
    jump() { if (pos.y <= 0.001) jumpV = 4.2; },
    wave() { waveT = 2.5; },
    setJoystick(x: number, y: number) { joy = { x, y }; },
    setRun(v: boolean) { runToggle = v; },
    setEnabled(v: boolean) { enabled = v; if (!v) keys.clear(); },
    teleport(x: number, z: number, faceYaw?: number) { pos.set(x, 0, z); if (faceYaw !== undefined) { heading = faceYaw; yaw = faceYaw; } player.group.position.copy(pos); camera.position.set(x + Math.sin(yaw) * dist, 4, z + Math.cos(yaw) * dist); },
    snapCamera() { tmp.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist); camera.position.copy(pos).add(tmp).setY(pos.y + 2.2 + tmp.y); camera.lookAt(pos.x - Math.sin(yaw) * 6, pos.y + 2.9, pos.z - Math.cos(yaw) * 6); },
    dispose() {
      window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku);
      dom.removeEventListener("pointerdown", pd); window.removeEventListener("pointermove", pm); window.removeEventListener("pointerup", pu);
      dom.removeEventListener("wheel", wh); window.removeEventListener("blur", blur);
      player.dispose();
    },
  };
}
export type Walker = ReturnType<typeof createWalker>;

// ---------------------------------------------------------------- Deon Uber trip controller
export type UberState =
  | { phase: "idle" }
  | { phase: "arriving"; eta: number; distance: number }
  | { phase: "waiting" }
  | { phase: "riding"; eta: number; distance: number; destination: string }
  | { phase: "arrived"; destination: string }
  | { phase: "error"; message: string };

export function createUber(graph: RoadGraph, scene: THREE.Scene, onState: (s: UberState) => void) {
  const car = createDeonCar();
  car.group.visible = false; scene.add(car.group);
  let line: THREE.Vector3[] = [], seg = 0, segT = 0, speed = 0, maxSpeed = 16, state: UberState = { phase: "idle" };
  let dest = "", destPoint = new THREE.Vector3();
  const routeMat = new THREE.LineBasicMaterial({ color: brand.blue, transparent: true, opacity: 0.85, depthTest: false });
  let routeLine: THREE.Line | null = null;
  const set = (s: UberState) => { state = s; onState(s); };
  const remaining = () => { let d = 0; for (let i = seg; i < line.length - 1; i++) d += line[i].distanceTo(line[i + 1]); return Math.max(0, d - segT); };
  const showRoute = (pts: THREE.Vector3[]) => {
    if (routeLine) { scene.remove(routeLine); routeLine.geometry.dispose(); }
    routeLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map((p) => p.clone().setY(0.6))), routeMat); routeLine.renderOrder = 5; scene.add(routeLine);
  };
  const begin = (pts: THREE.Vector3[]) => { line = pts; seg = 0; segT = 0; speed = 0; car.group.position.copy(pts[0]); if (pts[1]) car.group.lookAt(pts[1]); car.group.rotateY(Math.PI); };

  function call(px: number, pz: number) {
    const pick = graph.nearest(px, pz);
    if (pick < 0) return set({ phase: "error", message: "No road nearby. Walk closer to a street and try again." });
    const from = graph.nodeAround(pick, 450);
    const path = graph.astar(from, pick);
    if (!path || path.length < 2) return set({ phase: "error", message: "Deon couldn't find a route to you. Try another street." });
    begin(graph.driveLine(path)); car.group.visible = true; car.beacon.visible = true; maxSpeed = 14;
    showRoute(line);
    set({ phase: "arriving", eta: remaining() / 10, distance: remaining() });
  }
  function rideTo(name: string, x: number, z: number) {
    const a = graph.nearest(car.group.position.x, car.group.position.z), b = graph.nearest(x, z);
    const path = graph.astar(a, b);
    if (!path || path.length < 2) return set({ phase: "error", message: `No drivable route to ${name}.` });
    dest = name; destPoint.set(x, 0, z);
    begin(graph.driveLine(path)); car.beacon.visible = false; maxSpeed = 22;
    showRoute(line);
    set({ phase: "riding", eta: remaining() / 15, distance: remaining(), destination: name });
  }
  function cancel() { car.group.visible = false; if (routeLine) { scene.remove(routeLine); routeLine.geometry.dispose(); routeLine = null; } line = []; set({ phase: "idle" }); }

  let tick = 0;
  function update(dt: number) {
    if (!car.group.visible) return;
    car.beacon.rotation.y += dt;
    if ((state.phase !== "arriving" && state.phase !== "riding") || line.length < 2) return;
    // slow for corners and the final approach
    const rem = remaining();
    const a = line[seg], b = line[Math.min(seg + 1, line.length - 1)], c = line[Math.min(seg + 2, line.length - 1)];
    const turn = a.distanceTo(b) > 0.1 && b.distanceTo(c) > 0.1 ? b.clone().sub(a).normalize().dot(c.clone().sub(b).normalize()) : 1;
    const cap = Math.min(maxSpeed, 5 + 17 * Math.max(0, turn) ** 4, 3 + rem * 0.6);
    speed += (cap - speed) * Math.min(1, dt * 1.5);
    segT += speed * dt;
    while (seg < line.length - 1 && segT >= line[seg].distanceTo(line[seg + 1])) { segT -= line[seg].distanceTo(line[seg + 1]); seg++; }
    if (seg >= line.length - 1) {
      car.group.position.copy(line[line.length - 1]);
      if (state.phase === "arriving") set({ phase: "waiting" });
      else set({ phase: "arrived", destination: dest });
      if (routeLine) { scene.remove(routeLine); routeLine.geometry.dispose(); routeLine = null; }
      return;
    }
    const p0 = line[seg], p1 = line[seg + 1], k = segT / Math.max(0.001, p0.distanceTo(p1));
    const target = p0.clone().lerp(p1, k);
    car.group.position.copy(target);
    const ang = Math.atan2(-(p1.x - p0.x), -(p1.z - p0.z));
    let d = ang - car.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    car.group.rotation.set(0, car.group.rotation.y + d * Math.min(1, dt * 6), 0);
    if ((tick += dt) > 0.25) { tick = 0; set(state.phase === "arriving" ? { phase: "arriving", eta: rem / Math.max(6, speed), distance: rem } : { phase: "riding", eta: rem / Math.max(8, speed), distance: rem, destination: dest }); }
  }
  return {
    car, call, rideTo, cancel, update,
    get state() { return state; },
    get destPoint() { return destPoint; },
    dispose() { cancel(); scene.remove(car.group); car.dispose(); routeMat.dispose(); },
  };
}
