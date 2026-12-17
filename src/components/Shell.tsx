import { useState, type ReactNode } from "react";
import { Link, useLocation } from "../lib/router";
import { Wordmark } from "./Brand";
import { setQuality, type Quality } from "../lib/prefs";
import { useQuality } from "./useStage";
import { useSession, useContacts, logout, can } from "../lib/platform";
import { GemmaLauncher } from "./Gemma";

const NAV = [
  { to: "/?explore=1", label: "City" },
  { to: "/reception", label: "Reception" },
  { to: "/directory", label: "Directory" },
  { to: "/services", label: "Services" },
  { to: "/movies", label: "Movie Shop" },
  { to: "/meetings", label: "Meetings" },
];

function AccountMenu() {
  const { user, loaded } = useSession();
  const [open, setOpen] = useState(false);
  if (!loaded) return null;
  if (!user) return <Link to="/login" className="btn-ghost !py-1.5">Sign in</Link>;
  const items = [
    can(user, "ceo") && { to: "/admin", label: "CEO Control Centre" },
    can(user, "employee") && { to: "/workspace", label: "My workspace" },
    { to: "/portal", label: user.role === "client" ? "Client portal" : "My enquiries" },
    { to: "/account", label: "Account & persona" },
  ].filter(Boolean) as { to: string; label: string }[];
  return (
    <div className="relative">
      <button className="btn-ghost !py-1.5" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="grid h-6 w-6 place-items-center rounded-full text-[11px] font-semibold text-white" style={{ background: user.persona.accent || "var(--vhq-blue)" }}>{user.name[0]?.toUpperCase()}</span>
        <span className="hidden max-w-[120px] truncate sm:inline">{user.name}</span>
        {user.role === "ceo" && <span className="rounded bg-red px-1 text-[9px] font-bold text-white">CEO</span>}
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-50 w-56 overflow-hidden rounded-xl border border-line bg-ink-2 shadow-2xl" onMouseLeave={() => setOpen(false)}>
          <p className="border-b border-line px-3 py-2 text-[11px] text-mist">Signed in as <span className="text-paper">{user.email}</span><br />Role: {user.role}</p>
          {items.map((i) => <Link key={i.to} to={i.to} onClick={() => setOpen(false)} className="block px-3 py-2 text-sm hover:bg-ink-3">{i.label}</Link>)}
          <button className="block w-full border-t border-line px-3 py-2 text-left text-sm text-mist hover:bg-ink-3 hover:text-paper" onClick={() => { setOpen(false); logout(); }}>Sign out</button>
        </div>
      )}
    </div>
  );
}

export function QualityPicker() {
  const q = useQuality();
  return (
    <label className="flex items-center gap-2 text-xs text-mist">
      <span className="hidden sm:inline">Graphics</span>
      <select className="rounded-md border border-line bg-ink-2 px-2 py-1 text-xs text-paper" value={q} onChange={(e) => setQuality(e.target.value as Quality)} aria-label="Graphics quality">
        <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
      </select>
    </label>
  );
}

/** Top navigation used across the headquarters. `overlay` floats it over a full-bleed 3D view. */
export function TopBar({ overlay = false }: { overlay?: boolean }) {
  const { path } = useLocation();
  const [open, setOpen] = useState(false);
  return (
    <header className={`${overlay ? "absolute" : "sticky"} inset-x-0 top-0 z-30 border-b border-line/60 bg-ink/70 backdrop-blur-md`}>
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4">
        <Link to="/" aria-label="VenusHQ home"><Wordmark /></Link>
        <nav className="ml-4 hidden items-center gap-0.5 lg:flex">
          {NAV.map((n) => (
            <Link key={n.to} to={n.to} className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm ${path === n.to.split("?")[0] && n.to !== "/?explore=1" || (n.to.length > 2 && path.startsWith(n.to)) ? "text-paper" : "text-mist hover:text-paper"}`}>{n.label}</Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <div className="hidden 2xl:block"><QualityPicker /></div>
          <Link to="/join" className="btn-ghost hidden !py-1.5 2xl:inline-flex">Join</Link>
          <Link to="/meetings/new" className="btn-primary hidden whitespace-nowrap !py-1.5 sm:inline-flex">Host a meeting</Link>
          <AccountMenu />
          <button className="btn-ghost !px-2.5 !py-1.5 lg:hidden" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>☰</button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-line bg-ink px-4 py-3 lg:hidden">
          {NAV.concat([{ to: "/join", label: "Join a meeting" }, { to: "/meetings/new", label: "Host a meeting" }]).map((n) => <Link key={n.to} to={n.to} onClick={() => setOpen(false)} className="block rounded-md px-2 py-2 text-sm text-paper">{n.label}</Link>)}
          <div className="mt-2 px-2"><QualityPicker /></div>
        </nav>
      )}
    </header>
  );
}

export function Footer() {
  const c = useContacts();
  return (
    <footer className="border-t border-line/60 bg-ink-2/40">
      <div className="brand-rule opacity-60" />
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 text-sm sm:grid-cols-3">
        <div>
          <Wordmark />
          <p className="mt-3 text-xs text-mist">Digital solutions for businesses across Kenya.<br />Venus Digital Solutions · Operated by an individual sole proprietor.</p>
        </div>
        <div>
          <p className="eyebrow">Contact</p>
          <ul className="mt-2 space-y-1.5 text-mist">
            <li>Email: <a className="text-paper hover:text-brand" href={`mailto:${c.email}`}>{c.email}</a></li>
            <li>WhatsApp: <a className="text-paper hover:text-brand" href={c.whatsappLink} target="_blank" rel="noreferrer">{c.whatsapp}</a></li>
            <li>Website: <a className="text-paper hover:text-brand" href={c.website} target="_blank" rel="noreferrer">{c.website.replace(/^https?:\/\//, "")}</a></li>
          </ul>
        </div>
        <div>
          <p className="eyebrow">Follow</p>
          <ul className="mt-2 space-y-1.5 text-mist">
            <li>TikTok: <a className="text-paper hover:text-brand" href={c.tiktok} target="_blank" rel="noreferrer">{c.tiktokHandle ?? "@teravex.ai"}</a></li>
            <li><Link to="/services" className="text-paper hover:text-brand">Request a quote</Link></li>
            <li><Link to="/login" className="text-paper hover:text-brand">Client & staff sign in</Link></li>
          </ul>
        </div>
      </div>
      <p className="pb-6 text-center text-[11px] text-mist">VenusHQ is a virtual headquarters running locally. It is independent of the live venuswork.co.ke site.</p>
    </footer>
  );
}

export function Page({ children, wide = false, gemma = true }: { children: ReactNode; wide?: boolean; gemma?: boolean }) {
  return (
    <div className="min-h-full">
      <TopBar />
      <main className={`mx-auto px-4 pb-20 pt-8 ${wide ? "max-w-7xl" : "max-w-3xl"}`}>{children}</main>
      <Footer />
      {gemma && <GemmaLauncher />}
    </div>
  );
}

export function Breadcrumb({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label="You are here" className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-mist">
      {items.map((it, i) => (
        <span key={i} className="flex items-center gap-1.5">
          {i > 0 && <span aria-hidden>›</span>}
          {it.to ? <Link to={it.to} className="hover:text-paper">{it.label}</Link> : <span className="text-paper">{it.label}</span>}
        </span>
      ))}
    </nav>
  );
}
