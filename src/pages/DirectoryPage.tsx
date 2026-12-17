import { Page, Breadcrumb } from "../components/Shell";
import { Link } from "../lib/router";
import { FLOORS, ALL_ROOMS as ROOMS, floorLabel } from "../data/rooms";
import { can, useSession } from "../lib/platform";

const ACCESS_LABEL = { public: "Open to all", client: "Clients & team", employee: "Team only", ceo: "CEO only" } as const;

export default function DirectoryPage() {
  const { user } = useSession();
  return (
    <Page wide>
      <Breadcrumb items={[{ label: "Reception", to: "/reception" }, { label: "Building directory" }]} />
      <p className="eyebrow">Venus Tower</p>
      <h1 className="display mt-2 text-3xl md:text-4xl">Building directory</h1>
      <p className="mt-2 max-w-2xl text-mist">Every floor of Venus Tower: departments, executive suite, meeting rooms and public spaces. Open a room to look around it in 3D, or host a meeting there.</p>
      <div className="mt-8 grid gap-6 lg:grid-cols-[220px_1fr]">
        <aside className="hidden lg:block">
          <div className="panel sticky top-20 p-3">
            {FLOORS.map((f) => (
              <a key={f.level} href={f.level === 2 ? "/services" : `#floor-${f.level}`} className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-ink-3">
                <span className="w-9 text-xs font-semibold text-brand">{floorLabel(f.level)}</span><span>{f.name}</span>
              </a>
            ))}
          </div>
        </aside>
        <div className="space-y-10">
          {FLOORS.map((f) => {
            const rooms = ROOMS.filter((r) => r.floor === f.level);
            return (
              <section key={f.level} id={`floor-${f.level}`} className="scroll-mt-20">
                <div className="flex items-baseline gap-3 border-b border-line pb-3">
                  <span className="display text-2xl text-brand">{floorLabel(f.level)}</span>
                  <h2 className="display text-xl">{f.name}</h2>
                </div>
                <p className="mt-2 text-sm text-mist">{f.summary}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">{f.spaces.map((s) => <span key={s} className="chip">{s}</span>)}</div>
                {f.level === 0 && <Link to="/reception" className="btn-ghost mt-4">Go to reception</Link>}
                {f.level === 2 && <Link to="/services" className="btn-ghost mt-4">Visit the service centre</Link>}
                {rooms.length > 0 && (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {rooms.map((r) => (
                      <article key={r.id} className="panel flex flex-col p-4 transition hover:border-mist/50">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-medium">{r.name}</h3>
                          <span className={`chip shrink-0 ${r.access && r.access !== "public" ? "border-red/60 text-red" : ""}`}>{r.access && r.access !== "public" ? ACCESS_LABEL[r.access] : `Up to ${r.capacity}`}</span>
                        </div>
                        <p className="mt-1.5 flex-1 text-sm text-mist">{r.tagline}</p>
                        <div className="mt-3 flex gap-2">
                          {can(user, r.access ?? "public") ? <>
                            <Link to={`/rooms/${r.id}`} className="btn-ghost flex-1 !py-2">{r.kind === "office" ? "Enter" : "Look around"}</Link>
                            <Link to={`/meetings/new?room=${r.id}`} className="btn-primary flex-1 !py-2">Host here</Link>
                          </> : <p className="flex-1 rounded-lg border border-line px-3 py-2 text-xs text-mist">{r.access === "ceo" ? "By appointment: request a consultation via Services." : "Venus team members only."}</p>}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </Page>
  );
}
