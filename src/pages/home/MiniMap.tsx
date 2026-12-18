import { useEffect, useMemo, useRef, useState } from "react";
import type { Poi } from "../../three/city/explore";

/** World area drawn on the map (metres, city coordinates). */
const W = { x0: -3600, z0: -3000, size: 7600 };
const PX = 1024;
const toPx = (v: number, o: number) => ((v - o) / W.size) * PX;

function roadLayer(roads: { p: number[]; w: number; k: string }[]) {
  const c = document.createElement("canvas"); c.width = c.height = PX;
  const g = c.getContext("2d")!;
  g.fillStyle = "#0b1220"; g.fillRect(0, 0, PX, PX);
  g.lineCap = "round"; g.lineJoin = "round";
  for (const major of [false, true]) for (const r of roads) {
    const isMajor = ["motorway", "trunk", "primary"].includes(r.k);
    if (isMajor !== major) continue;
    g.strokeStyle = major ? "#c3cad4" : "#3b4a63"; g.lineWidth = major ? 2.2 : 1;
    g.beginPath();
    for (let i = 0; i < r.p.length; i += 2) { const x = toPx(r.p[i], W.x0), y = toPx(r.p[i + 1], W.z0); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke();
  }
  return c;
}

/**
 * Corner minimap that follows the player. M (or the button) opens a full city map; clicking a place on the
 * full map travels there.
 */
export function MiniMap({ roads, pois, pos, yaw, onTravel, className = "bottom-3 left-3" }: { className?: string; roads: { p: number[]; w: number; k: string }[]; pois: Poi[]; pos: { x: number; z: number }; yaw: number; onTravel: (x: number, z: number) => void }) {
  const layer = useMemo(() => roadLayer(roads), [roads]);
  const mini = useRef<HTMLCanvasElement>(null), full = useRef<HTMLCanvasElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.target as HTMLElement)?.closest?.("input,textarea,select")) return; if (e.key === "m" || e.key === "M") setOpen((o) => !o); if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, []);

  const drawMarks = (g: CanvasRenderingContext2D, map: (x: number, z: number) => [number, number], labels: boolean) => {
    for (const p of pois) {
      const [x, y] = map(p.x, p.z);
      g.fillStyle = p.id.startsWith("venus") || p.id === "service-centre" || p.id === "movie-shop" ? "#1f6fff" : p.name.includes("(concept)") ? "#e0263a" : "#f6f8fb";
      g.beginPath(); g.arc(x, y, labels ? 4 : 3, 0, 7); g.fill();
      if (labels && p.kind !== "gemma" && p.id !== "billboard") { g.fillStyle = "#dfe4ea"; g.font = "11px sans-serif"; g.fillText(p.name.replace(" (concept)", ""), x + 6, y + 4); }
    }
    const [px, py] = map(pos.x, pos.z);
    g.save(); g.translate(px, py); g.rotate(-yaw); g.fillStyle = "#e0263a"; g.strokeStyle = "#fff"; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 7); g.lineTo(0, 3); g.lineTo(-6, 7); g.closePath(); g.fill(); g.stroke(); g.restore();
  };

  useEffect(() => {
    const c = mini.current; if (!c) return;
    const g = c.getContext("2d")!, S = c.width, span = 800; // metres across the minimap
    const sx = toPx(pos.x - span / 2, W.x0), sy = toPx(pos.z - span / 2, W.z0), sw = (span / W.size) * PX;
    g.fillStyle = "#0b1220"; g.fillRect(0, 0, S, S);
    g.drawImage(layer, sx, sy, sw, sw, 0, 0, S, S);
    drawMarks(g, (x, z) => [((x - pos.x) / span + 0.5) * S, ((z - pos.z) / span + 0.5) * S], false);
  });
  useEffect(() => {
    const c = full.current; if (!open || !c) return;
    const g = c.getContext("2d")!, S = c.width;
    g.drawImage(layer, 0, 0, S, S);
    drawMarks(g, (x, z) => [((x - W.x0) / W.size) * S, ((z - W.z0) / W.size) * S], true);
  });

  const travel = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = W.x0 + ((e.clientX - r.left) / r.width) * W.size, z = W.z0 + ((e.clientY - r.top) / r.height) * W.size;
    // snap to the nearest named place within 250 m, otherwise go to the clicked point
    const near = pois.map((p) => ({ p, d: Math.hypot(p.x - x, p.z - z) })).sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 250) onTravel(near.p.x, near.p.z); else onTravel(x, z);
    setOpen(false);
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`panel pointer-events-auto absolute z-20 p-1 ${className}`} aria-label="Open city map (M)" title="City map (M)">
        <canvas ref={mini} width={168} height={168} className="block rounded" />
        <span className="absolute left-2 top-1 text-[10px] font-semibold text-paper">N ↑ · M map</span>
      </button>
      {open && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-ink/70 p-4" onClick={() => setOpen(false)}>
          <div className="panel p-3" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between text-xs text-mist">
              <span className="font-semibold text-paper">Nairobi city map</span>
              <span>Click a place to travel there · red = concept districts · Esc to close</span>
            </div>
            <canvas ref={full} width={640} height={640} onClick={travel} className="block max-h-[80vh] max-w-full cursor-crosshair rounded" />
          </div>
        </div>
      )}
    </>
  );
}
