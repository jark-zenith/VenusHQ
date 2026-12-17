import { brand } from "../../lib/brand";
import * as THREE from "three";
import { canvasTexture } from "../engine";
import type { ServiceArea } from "../../data/services";

/** Level 2 service centre: an arc of interactive digital display totems, one per service area. */
export function buildServiceCentre(services: ServiceArea[], opts: { shadows: boolean }) {
  const g = new THREE.Group();
  const R = 11, arc = Math.PI * 1.05;
  const floorMat = new THREE.MeshStandardMaterial({ color: "#16191f", roughness: 0.25, metalness: 0.4 });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(24, 64), floorMat); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(R + 3, R + 3, 7, 64, 1, true, Math.PI + (Math.PI - arc) / 2 - 0.3, arc + 0.6), new THREE.MeshStandardMaterial({ color: "#1d2129", side: THREE.BackSide, roughness: 0.8 }));
  wall.position.y = 3.5; g.add(wall);
  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(R - 1.5, 0.03, 4, 96, arc), new THREE.MeshBasicMaterial({ color: brand.blue, toneMapped: false }));
  glowRing.rotation.x = -Math.PI / 2; glowRing.rotation.z = Math.PI + (Math.PI - arc) / 2; glowRing.position.y = 0.02; g.add(glowRing);
  const totemMat = new THREE.MeshStandardMaterial({ color: "#0f1115", metalness: 0.7, roughness: 0.3 });
  const panels: THREE.Mesh[] = [];
  const draws: ((active: boolean) => void)[] = [];
  services.forEach((s, i) => {
    const a = Math.PI + (Math.PI - arc) / 2 + (i + 0.5) * (arc / services.length);
    const x = Math.cos(a) * R, z = Math.sin(a) * R;
    const totem = new THREE.Group(); totem.position.set(x, 0, z); totem.lookAt(0, 0, 0);
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.4, 0.25), totemMat); body.position.y = 1.9; body.castShadow = opts.shadows; totem.add(body);
    const ct = canvasTexture(420, 640, () => {});
    const draw = (active: boolean) => ct.redraw((ctx, w, h) => {
      const gr = ctx.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, active ? "#2a2416" : "#11151c"); gr.addColorStop(1, "#0a0c10"); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = active ? brand.blue : "#262b36"; ctx.lineWidth = active ? 6 : 3; ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.fillStyle = brand.blue; ctx.font = `400 120px "Segoe UI Symbol","Segoe UI",sans-serif`; ctx.textAlign = "left"; ctx.fillText(s.icon, 36, 170);
      ctx.fillStyle = "#9aa3b2"; ctx.font = `600 22px "Segoe UI",sans-serif`; ctx.letterSpacing = "6px"; ctx.fillText(String(i + 1).padStart(2, "0") + " · SERVICE", 36, 240);
      ctx.fillStyle = "#eef0f3"; ctx.font = `600 40px "Futura","Segoe UI",sans-serif`; ctx.letterSpacing = "0px";
      const words = s.title.split(" "); let line = "", y = 300;
      for (const wd of words) { const t = line ? line + " " + wd : wd; if (ctx.measureText(t).width > w - 72) { ctx.fillText(line, 36, y); y += 48; line = wd; } else line = t; }
      ctx.fillText(line, 36, y);
      ctx.fillStyle = "#c9cdd4"; ctx.font = `400 24px "Segoe UI",sans-serif`; y += 60;
      line = ""; for (const wd of s.scope.split(" ")) { const t = line ? line + " " + wd : wd; if (ctx.measureText(t).width > w - 72) { ctx.fillText(line, 36, y); y += 32; line = wd; } else line = t; } ctx.fillText(line, 36, y);
      if (active) { ctx.fillStyle = brand.blue; ctx.font = `600 22px "Segoe UI",sans-serif`; ctx.letterSpacing = "4px"; ctx.fillText("SELECTED", 36, h - 40); }
    });
    draw(false); draws.push(draw);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.9), new THREE.MeshBasicMaterial({ map: ct.tex, toneMapped: false }));
    panel.position.set(0, 1.95, 0.13); panel.userData.index = i; totem.add(panel); panels.push(panel);
    g.add(totem);
  });
  const sign = canvasTexture(1024, 200, (ctx, w, h) => { ctx.clearRect(0, 0, w, h); ctx.fillStyle = brand.blue; ctx.font = `600 58px "Futura","Segoe UI",sans-serif`; ctx.letterSpacing = "10px"; ctx.textAlign = "center"; ctx.fillText("SERVICE CENTRE", w / 2, 90); ctx.fillStyle = "#c9cdd4"; ctx.font = `400 28px "Segoe UI",sans-serif`; ctx.letterSpacing = "6px"; ctx.fillText("VENUS DIGITAL SOLUTIONS · LEVEL 2", w / 2, 160); });
  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.76), new THREE.MeshBasicMaterial({ map: sign.tex, transparent: true, toneMapped: false })); signMesh.position.set(0, 5.6, -R - 2.6); g.add(signMesh);
  g.add(new THREE.HemisphereLight("#e8ecf5", "#1a1612", 0.7));
  const spot = new THREE.PointLight("#ffe7c4", 80, 40, 1.6); spot.position.set(0, 6, -3); g.add(spot);
  let active = -1;
  return {
    group: g, panels,
    select(i: number) { if (active >= 0) draws[active](false); active = i; if (i >= 0) draws[i](true); },
    viewFor(i: number) { const p = panels[i].getWorldPosition(new THREE.Vector3()); return { pos: p.clone().multiplyScalar(0.55).setY(2.1), look: p }; },
    home: { pos: new THREE.Vector3(0, 3.2, 9), look: new THREE.Vector3(0, 1.8, -6) },
  };
}
