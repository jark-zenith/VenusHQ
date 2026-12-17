import { useEffect, useState, type AnchorHTMLAttributes, type MouseEvent } from "react";

/** Tiny history-API router (avoids an extra dependency for a handful of routes). */
const listeners = new Set<() => void>();
export function navigate(to: string, opts: { replace?: boolean } = {}) {
  if (/^https?:\/\//.test(to)) { window.open(to, "_blank", "noopener,noreferrer"); return; }
  if (opts.replace) history.replaceState(null, "", to); else history.pushState(null, "", to);
  listeners.forEach((l) => l());
  const hash = to.split("#")[1];
  if (hash) setTimeout(() => document.getElementById(hash)?.scrollIntoView({ behavior: "smooth" }), 120);
  else window.scrollTo(0, 0);
}
window.addEventListener("popstate", () => listeners.forEach((l) => l()));

export function useLocation() {
  const [loc, setLoc] = useState(() => ({ path: location.pathname, search: location.search, hash: location.hash }));
  useEffect(() => {
    const l = () => setLoc({ path: location.pathname, search: location.search, hash: location.hash });
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return loc;
}

export function Link({ to, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) {
  return (
    <a
      href={to}
      {...rest}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 || rest.target) return;
        e.preventDefault();
        navigate(to);
      }}
    />
  );
}
