import { brand } from "../../lib/brand";
import * as THREE from "three";
import { canvasTexture } from "../engine";
import type { Atmosphere } from "../atmosphere";
import { skylineBackdrop } from "./RoomBuilder";
import { config } from "../../config";

/** Ground-floor reception atrium: stone floor, curved desk, brand wall, welcome screen, lifts and lounge. */
export function buildReception(atmo: Atmosphere, opts: { shadows: boolean }) {
  const W = 34, D = 26, H = 10;
  const g = new THREE.Group();
  const add = (o: THREE.Object3D, shadow = true) => { o.traverse((x) => { if ((x as THREE.Mesh).isMesh) { x.castShadow = shadow; x.receiveShadow = true; } }); g.add(o); return o; };
  const M = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);

  const stoneTex = canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#d9d4cb"; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { ctx.strokeStyle = `rgba(120,110,100,${0.05 + Math.random() * 0.08})`; ctx.lineWidth = 0.5 + Math.random() * 1.5; ctx.beginPath(); let x = Math.random() * w, y = Math.random() * h; ctx.moveTo(x, y); for (let k = 0; k < 6; k++) { x += Math.random() * 90 - 45; y += Math.random() * 90 - 45; ctx.lineTo(x, y); } ctx.stroke(); }
    ctx.strokeStyle = "rgba(90,80,70,0.25)"; ctx.lineWidth = 2; ctx.strokeRect(0, 0, w, h);
  }).tex;
  stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping; stoneTex.repeat.set(W / 3, D / 3);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M({ map: stoneTex, color: "#a8a39a", roughness: 0.3, metalness: 0.05 })); floor.rotation.x = -Math.PI / 2; add(floor, false);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M({ color: "#1b1e24" })); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; add(ceil, false);
  const dark = M({ color: "#15181d", roughness: 0.45, metalness: 0.3 });
  const walnut = M({ color: "#4a2f1c", roughness: 0.4 });
  const brass = M({ color: "#b8913d", metalness: 0.9, roughness: 0.28 });
  const glow = new THREE.MeshBasicMaterial({ color: "#fff1d6", toneMapped: false });

  // Brand wall (back, −z) in walnut slats with the VENUSHQ mark
  const wall = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.3), dark); wall.position.set(0, H / 2, -D / 2); add(wall);
  for (let i = 0; i < 46; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.16, H - 1, 0.12), walnut); s.position.set(-11 + i * 0.48, H / 2, -D / 2 + 0.2); add(s); }
  const logo = canvasTexture(1024, 300, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h); ctx.fillStyle = brand.blue; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = `600 150px "Futura","Avenir Next","Segoe UI",sans-serif`; ctx.letterSpacing = "30px"; ctx.fillText("VENUSHQ", w / 2, 120);
    ctx.font = `400 40px "Segoe UI",sans-serif`; ctx.letterSpacing = "14px"; ctx.fillStyle = "#e9ecf0"; ctx.fillText("VENUS DIGITAL SOLUTIONS", w / 2, 245);
  });
  const logoMesh = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.93), new THREE.MeshBasicMaterial({ map: logo.tex, transparent: true, toneMapped: false })); logoMesh.position.set(0, 6.2, -D / 2 + 0.3); g.add(logoMesh);

  // Curved reception desk
  const deskShape = new THREE.Shape(); deskShape.absarc(0, 0, 4.2, Math.PI * 0.15, Math.PI * 0.85, false); deskShape.absarc(0, 0, 3.4, Math.PI * 0.85, Math.PI * 0.15, true);
  const desk = new THREE.Mesh(new THREE.ExtrudeGeometry(deskShape, { depth: 1.1, bevelEnabled: false, curveSegments: 32 }), M({ color: "#ece8e1", roughness: 0.3 }));
  desk.rotation.x = -Math.PI / 2; desk.position.set(0, 0, -D / 2 + 7.5); desk.rotation.z = Math.PI; add(desk);
  const deskTop = new THREE.Mesh(new THREE.ExtrudeGeometry(deskShape, { depth: 0.06, bevelEnabled: false, curveSegments: 32 }), walnut); deskTop.rotation.x = -Math.PI / 2; deskTop.rotation.z = Math.PI; deskTop.position.set(0, 1.1, -D / 2 + 7.5); add(deskTop);
  const deskGlow = new THREE.Mesh(new THREE.TorusGeometry(4.21, 0.025, 4, 64, Math.PI * 0.7), glow); deskGlow.rotation.x = Math.PI / 2; deskGlow.rotation.z = Math.PI * 1.15; deskGlow.position.set(0, 0.08, -D / 2 + 7.5); g.add(deskGlow);

  // Welcome screen (left) and directory screens (right) — content is drawn by the page
  const welcome = canvasTexture(1280, 720, (ctx, w, h) => {
    const gr = ctx.createLinearGradient(0, 0, w, h); gr.addColorStop(0, "#0b0e13"); gr.addColorStop(1, "#1b2230"); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = brand.blue; ctx.font = `500 30px "Segoe UI",sans-serif`; ctx.letterSpacing = "8px"; ctx.fillText("KARIBU · WELCOME", 80, 150);
    ctx.fillStyle = "#eef0f3"; ctx.font = `600 86px "Futura","Segoe UI",sans-serif`; ctx.letterSpacing = "2px"; ctx.fillText("Welcome to", 80, 290); ctx.fillText("VenusHQ", 80, 390);
    ctx.fillStyle = "#9aa3b2"; ctx.font = `400 34px "Segoe UI",sans-serif`; ctx.letterSpacing = "0px"; ctx.fillText(`Visit ${config.companyWebsite}`, 80, 480); ctx.fillText("Host your next meeting at VenusHQ", 80, 530);
  });
  const screenL = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.6), new THREE.MeshBasicMaterial({ map: welcome.tex, toneMapped: false })); screenL.position.set(-W / 2 + 0.2, 4, -3); screenL.rotation.y = Math.PI / 2; g.add(screenL);
  const dirTex = canvasTexture(720, 1280, (ctx, w, h) => {
    ctx.fillStyle = "#0c0f14"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = brand.blue; ctx.font = `500 30px "Segoe UI",sans-serif`; ctx.letterSpacing = "8px"; ctx.fillText("DIRECTORY", 60, 110);
    const rows = [["L48", "Executive Floor"], ["L32", "Events Level"], ["L24", "Innovation Meeting Floor"], ["L18", "Conference Meeting Floor"], ["L8", "Collaboration Commons"], ["L2", "Venus Service Centre"], ["G", "Reception & Lobby"]];
    rows.forEach(([l, n], i) => { const y = 220 + i * 140; ctx.fillStyle = brand.blue; ctx.font = `600 54px "Futura","Segoe UI",sans-serif`; ctx.letterSpacing = "0px"; ctx.fillText(l, 60, y); ctx.fillStyle = "#eef0f3"; ctx.font = `400 34px "Segoe UI",sans-serif`; ctx.fillText(n, 200, y - 8); ctx.fillStyle = "#262b36"; ctx.fillRect(60, y + 40, w - 120, 2); });
  });
  const kiosk = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.6, 0.2), dark); kiosk.position.set(8, 1.3, -2); kiosk.rotation.y = -0.5; add(kiosk);
  const kioskScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.3), new THREE.MeshBasicMaterial({ map: dirTex.tex, toneMapped: false })); kioskScreen.position.set(0, 0.05, 0.11); kiosk.add(kioskScreen);

  // Lift lobby on the right wall
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, H, D), dark); rightWall.position.set(W / 2, H / 2, 0); add(rightWall);
  for (let i = 0; i < 4; i++) {
    const z = -8 + i * 4.2;
    const door = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.2), M({ color: "#9a9ea6", metalness: 0.95, roughness: 0.2 })); door.position.set(W / 2 - 0.16, 1.6, z); door.rotation.y = -Math.PI / 2; g.add(door);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.5, 2.6), brass); frame.position.set(W / 2 - 0.12, 1.75, z); add(frame);
    const ind = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.12), glow); ind.position.set(W / 2 - 0.2, 3.75, z); ind.rotation.y = -Math.PI / 2; g.add(ind);
  }
  // Glazed façade (left/front) with city view
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(120, 34), new THREE.MeshBasicMaterial({ map: skylineBackdrop(atmo), toneMapped: false, fog: false })); backdrop.position.set(0, 9, D / 2 + 30); backdrop.rotation.y = Math.PI; g.add(backdrop);
  for (let x = -W / 2; x <= W / 2; x += 3.4) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, H, 0.12), dark); m.position.set(x, H / 2, D / 2); add(m); }
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, H, D), M({ color: "#2a2d33", roughness: 0.6 })); leftWall.position.set(-W / 2, H / 2, 0); add(leftWall);
  // Ceiling light rings
  for (const [x, z, r] of [[0, -4, 5], [-9, 4, 3], [9, 5, 3]] as const) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.06, 6, 64), glow); ring.rotation.x = Math.PI / 2; ring.position.set(x, H - 0.4, z); g.add(ring); }
  // Lounge: sofas + coffee tables + plants
  const sofaMat = M({ color: "#3a3f4b", roughness: 0.8 });
  for (const [x, z, ry] of [[-10, 4, 0], [-10, 8.4, Math.PI], [-12.6, 6.2, Math.PI / 2]] as const) {
    const sofa = new THREE.Group(); sofa.position.set(x, 0, z); sofa.rotation.y = ry;
    const base = new THREE.Mesh(new THREE.BoxGeometry(3, 0.45, 0.95), sofaMat); base.position.y = 0.23; sofa.add(base);
    const back = new THREE.Mesh(new THREE.BoxGeometry(3, 0.55, 0.22), sofaMat); back.position.set(0, 0.7, -0.38); sofa.add(back);
    add(sofa);
  }
  const ct = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.4, 32), walnut); ct.position.set(-10, 0.2, 6.2); add(ct);
  const potMat = M({ color: "#222", roughness: 0.5 }), leafMat = M({ color: "#3e6b35", flatShading: true });
  for (const [x, z] of [[-15, -10], [15, -11], [-15, 10], [5, 9], [-4, 9]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.35, 0.9, 16), potMat); p.position.set(x, 0.45, z); add(p); const l = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 1), leafMat); l.position.set(x, 1.7, z); l.scale.y = 1.5; add(l); }

  // Lighting
  g.add(new THREE.HemisphereLight("#fff6ea", "#40372f", atmo === "night" ? 0.5 : 0.9));
  const key = new THREE.DirectionalLight(atmo === "golden" ? "#ffc58a" : atmo === "night" ? "#9fb0d8" : "#fff4e0", atmo === "night" ? 0.5 : 1.6);
  key.position.set(-10, 20, 25); key.castShadow = opts.shadows;
  if (opts.shadows) { const c = key.shadow.camera; c.left = -22; c.right = 22; c.top = 22; c.bottom = -22; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0005; }
  g.add(key, key.target);
  const warm = new THREE.PointLight("#ffd9a8", 60, 30, 1.5); warm.position.set(0, 7, -6); g.add(warm);

  return {
    group: g,
    /** Where Gemma (the AI receptionist) stands, behind the curved desk facing arriving visitors. */
    anchors: { receptionist: new THREE.Vector3(0, 0, -D / 2 + 7.5 + 1.6) },
    views: {
      arrival: { pos: new THREE.Vector3(0, 2.2, D / 2 + 4), look: new THREE.Vector3(0, 3, -D / 2) },
      desk: { pos: new THREE.Vector3(2.5, 2.4, 3.5), look: new THREE.Vector3(0, 3.2, -D / 2) },
      directory: { pos: new THREE.Vector3(5, 1.9, 1.2), look: new THREE.Vector3(8, 1.4, -2) },
      lifts: { pos: new THREE.Vector3(6, 2.4, 2), look: new THREE.Vector3(W / 2, 2, -2) },
      lounge: { pos: new THREE.Vector3(-4, 2.6, 8), look: new THREE.Vector3(-11, 0.8, 5) },
    },
  };
}
