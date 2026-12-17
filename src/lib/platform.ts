/** Client for the VenusHQ platform API (accounts, site content, enquiries, portal, staff, admin, Gemma). */
import { useEffect, useSyncExternalStore } from "react";
import { applyTheme, type Theme } from "./brand";

export type Role = "visitor" | "client" | "employee" | "ceo";
export interface Persona { preset: string; skin: string; outfit: string; accent: string; hair: string; aura?: boolean; badge?: string; }
export interface User { id: string; email: string; name: string; role: Exclude<Role, "visitor">; department: string | null; title: string | null; persona: Persona; status: string; createdAt: number; lastLogin?: number | null; }
export interface Package { name: string; priceKes: number; description: string; }
export interface Service { key: string; title: string; icon: string; billing: "one_time" | "monthly"; department: string; description: string; packages: Package[]; active?: boolean; }
export interface Billboard { id: string; kind: string; title: string; body: string; url: string | null; }
export interface Announcement { id: string; title: string; body: string; audience: string; pinned: number; createdAt: number; }
export interface Location { id: string; name: string; kind: string; x: number; z: number; description: string; }
export interface Contacts { email: string; whatsapp: string; whatsappLink: string; website: string; tiktok: string; tiktokHandle?: string; }
export interface Site {
  company: { name: string; tagline: string; operator: string; website: string; location: string };
  contacts: Contacts; theme: Theme; city: { traffic?: boolean; pedestrians?: boolean; deonUber?: boolean; defaultAtmosphere?: string };
  billboards: Billboard[]; announcements: Announcement[]; locations: Location[];
  gemma: { name: string; aiConfigured: boolean; enabled: boolean; greeting: string }; registration: boolean;
}
export interface ServicesPayload { services: Service[]; pricingNotes: string[]; paymentStages: { pct: number; when: string }[]; paymentNote: string; journey: { step: string; detail: string }[]; budgets: string[]; timelines: string[]; }
export interface EnquiryUpdate { id: string; author: string; body: string; visibility: string; meetingCode: string | null; createdAt: number; }
export interface Enquiry { id: string; ref: string; name: string; email: string; phone: string | null; company: string | null; serviceKey: string; serviceTitle?: string; package: string | null; budget: string | null; timeline: string | null; details: string; status: string; source: string; createdAt: number; updatedAt: number; assignedTo?: string | null; userId?: string | null; updates: EnquiryUpdate[]; }
export interface Movie { id: string; slug: string; title: string; type: "movie" | "season"; year: number | null; synopsis: string; genres: string[]; runtime: number | null; rating: string | null; trailerUrl: string | null; priceKes: number; episodes: number | null; visible?: boolean; testOnly?: boolean; rightsConfirmed?: boolean; }
export interface GemmaReply { text: string; actions: { id: string; href: string }[]; mode: "ai" | "offline" | "disabled"; notice?: string; }

export class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }

export async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { method, credentials: "same-origin", headers: { "content-type": "application/json", "x-venushq": "1" }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError("Can't reach the VenusHQ server. Is it running (npm run dev)?", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as { error?: string }).error || `Request failed (${res.status}).`, res.status);
  return data as T;
}
export const get = <T,>(p: string) => call<T>("GET", p);
export const post = <T,>(p: string, b?: unknown) => call<T>("POST", p, b ?? {});
export const put = <T,>(p: string, b?: unknown) => call<T>("PUT", p, b ?? {});
export const patch = <T,>(p: string, b?: unknown) => call<T>("PATCH", p, b ?? {});
export const del = <T,>(p: string) => call<T>("DELETE", p);

// ---------- tiny global stores ----------
function store<T>(initial: T) {
  let value = initial; const subs = new Set<() => void>();
  return {
    get: () => value,
    set(v: T) { value = v; subs.forEach((f) => f()); },
    subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
  };
}

const session = store<{ user: User | null; loaded: boolean }>({ user: null, loaded: false });
let sessionLoading: Promise<void> | null = null;
export function refreshSession() {
  sessionLoading = get<{ user: User | null }>("/api/auth/me").then((r) => session.set({ user: r.user, loaded: true })).catch(() => session.set({ user: null, loaded: true }));
  return sessionLoading;
}
export function setSessionUser(user: User | null) { session.set({ user, loaded: true }); siteLoading = null; loadSite(true); }
export function useSession() {
  const s = useSyncExternalStore(session.subscribe, session.get);
  useEffect(() => { if (!s.loaded && !sessionLoading) refreshSession(); }, [s.loaded]);
  return s;
}
export const roleRank: Record<Role, number> = { visitor: 0, client: 1, employee: 2, ceo: 3 };
export const can = (u: User | null, role: Role | "public") => roleRank[u?.role ?? "visitor"] >= roleRank[role === "public" ? "visitor" : role];
export async function logout() { await post("/api/auth/logout"); setSessionUser(null); }

const site = store<Site | null>(null);
let siteLoading: Promise<void> | null = null;
export function loadSite(force = false) {
  if (siteLoading && !force) return siteLoading;
  siteLoading = get<Site>("/api/site").then((s) => { site.set(s); applyTheme(s.theme); }).catch(() => { /* offline: keep defaults */ });
  return siteLoading;
}
export function useSite() {
  const s = useSyncExternalStore(site.subscribe, site.get);
  useEffect(() => { loadSite(); }, []);
  return s;
}

export const DEFAULT_CONTACTS: Contacts = { email: "jarkpruden@gmail.com", whatsapp: "+254 180 574 470", whatsappLink: "https://wa.me/254180574470", website: "https://venuswork.co.ke", tiktok: "https://www.tiktok.com/@teravex.ai", tiktokHandle: "@teravex.ai" };
export const useContacts = () => useSite()?.contacts ?? DEFAULT_CONTACTS;

export const kes = (n: number) => "KES " + n.toLocaleString("en-KE");
export const when = (t: number) => new Date(t).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" });
export const STATUS_LABEL: Record<string, string> = { new: "New", reviewing: "Reviewing", quoted: "Quoted", accepted: "Accepted", in_progress: "In progress", delivered: "Delivered", closed: "Closed", declined: "Declined" };
