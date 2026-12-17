import { useEffect, useMemo, useState } from "react";
import { Page, Breadcrumb } from "../components/Shell";
import { get, kes, useContacts, type Movie } from "../lib/platform";

/**
 * Venus Movie Shop: browse-only listing of the real Venus Work catalogue (local read-only snapshot).
 * No purchases, payments, downloads or streams. Posters are not copied; cards are typographic.
 */
export default function MoviesPage() {
  const contacts = useContacts();
  const [movies, setMovies] = useState<Movie[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [genre, setGenre] = useState("All");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Movie | null>(null);
  useEffect(() => { get<{ movies: Movie[] }>("/api/movies").then((r) => setMovies(r.movies)).catch((e) => setErr(e.message)); }, []);
  const genres = useMemo(() => ["All", ...new Set((movies ?? []).flatMap((m) => m.genres))], [movies]);
  const shown = (movies ?? []).filter((m) => (genre === "All" || m.genres.includes(genre)) && m.title.toLowerCase().includes(q.toLowerCase()));

  return (
    <Page wide>
      <Breadcrumb items={[{ label: "City", to: "/?explore=1" }, { label: "Venus Movie Shop" }]} />
      <div className="relative overflow-hidden rounded-3xl border border-line bg-[radial-gradient(ellipse_at_top_left,color-mix(in_srgb,var(--vhq-red)_30%,transparent),transparent_60%),radial-gradient(ellipse_at_bottom_right,color-mix(in_srgb,var(--vhq-blue)_35%,transparent),transparent_60%)] p-8">
        <p className="eyebrow">Venus Movie Shop · Plaza level</p>
        <h1 className="display mt-2 text-4xl">Now showing</h1>
        <p className="mt-2 max-w-xl text-sm text-mist">Browse the Venus movie catalogue. <strong className="text-paper">Browse only:</strong> purchases are not open, and VenusHQ does not sell, stream or download films.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <input className="field max-w-xs" placeholder="Search titles" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search titles" />
          {genres.map((g) => <button key={g} className={`chip ${genre === g ? "border-brand text-paper" : ""}`} onClick={() => setGenre(g)}>{g}</button>)}
        </div>
      </div>
      {err && <p className="mt-6 text-sm text-danger">{err}</p>}
      {!movies && !err && <p className="mt-6 text-sm text-mist">Loading the catalogue…</p>}
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {shown.map((m, i) => (
          <button key={m.id} onClick={() => setOpen(m)} className="group text-left">
            <Poster m={m} i={i} />
            <p className="mt-2 text-sm font-medium group-hover:text-brand">{m.title}</p>
            <p className="text-xs text-mist">{[m.year, m.runtime ? `${m.runtime} min` : null, m.rating].filter(Boolean).join(" · ")}</p>
          </button>
        ))}
      </div>
      {movies && shown.length === 0 && <p className="mt-6 text-sm text-mist">No titles match.</p>}
      <p className="mt-8 text-[11px] text-mist">Catalogue: a read-only copy of the Venus Work Movie Shop listing. Titles and trademarks belong to their owners. Questions: {contacts.email}.</p>

      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" onClick={() => setOpen(null)} role="dialog" aria-modal aria-label={open.title}>
          <div className="panel grid max-w-2xl gap-5 p-5 sm:grid-cols-[180px_1fr]" onClick={(e) => e.stopPropagation()}>
            <Poster m={open} i={shown.indexOf(open)} />
            <div>
              <p className="eyebrow">{open.type === "season" ? `Season · ${open.episodes} episodes` : "Movie"}</p>
              <h2 className="display mt-1 text-2xl">{open.title}</h2>
              <p className="mt-1 text-xs text-mist">{[open.year, open.runtime ? `${open.runtime} min` : null, open.rating, open.genres.join(", ")].filter(Boolean).join(" · ")}</p>
              <p className="mt-3 text-sm">{open.synopsis}</p>
              <p className="mt-4 text-sm">Listed price: <span className="font-semibold text-brand">{kes(open.priceKes)}</span></p>
              <p className="mt-1 rounded-lg border border-line p-2 text-xs text-mist">Browse only: purchases are not open for this title.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {open.trailerUrl && <a className="btn-ghost" href={open.trailerUrl} target="_blank" rel="noreferrer">Watch official trailer ↗</a>}
                <button className="btn-ghost" onClick={() => setOpen(null)}>Close</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}

const PALETTES = [["#1f6fff", "#0b1d45"], ["#e0263a", "#3a0910"], ["#c3cad4", "#1a1f29"], ["#6fb3a8", "#0d2723"], ["#8fa8d8", "#121a33"]];
function Poster({ m, i }: { m: Movie; i: number }) {
  const [a, b] = PALETTES[Math.abs(i) % PALETTES.length];
  return (
    <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line p-3 shadow-lg transition group-hover:-translate-y-1" style={{ background: `linear-gradient(160deg, ${a} 0%, ${b} 75%)` }}>
      <span className="absolute right-2 top-2 rounded bg-black/50 px-1.5 py-0.5 text-[10px] text-white">{m.year}</span>
      <div className="absolute inset-x-3 bottom-3">
        <p className="display text-lg font-semibold leading-tight text-white drop-shadow">{m.title}</p>
        <p className="mt-1 text-[10px] uppercase tracking-widest text-white/70">{m.genres.slice(0, 2).join(" · ")}</p>
      </div>
      <span className="absolute left-3 top-3 text-[9px] uppercase tracking-[0.3em] text-white/60">Venus · Browse only</span>
    </div>
  );
}
