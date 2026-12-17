/**
 * Live brand palette (Venus blue, red, silver, white). Defaults match the server's default theme;
 * applyTheme() updates CSS variables and the values 3D scenes read when they build textures.
 */
export interface Theme { name: string; blue: string; red: string; silver: string; white: string; ink: string; accent: "blue" | "red"; }

export const brand: Theme = { name: "Venus Signature", blue: "#1f6fff", red: "#e0263a", silver: "#c3cad4", white: "#f6f8fb", ink: "#070b14", accent: "blue" };

const HEX = /^#[0-9a-fA-F]{6}$/;
export function applyTheme(t: Partial<Theme> | null | undefined) {
  if (!t) return;
  for (const k of ["blue", "red", "silver", "white", "ink"] as const) if (HEX.test(t[k] ?? "")) brand[k] = t[k]!;
  if (t.accent === "red" || t.accent === "blue") brand.accent = t.accent;
  if (t.name) brand.name = t.name;
  const root = document.documentElement.style;
  root.setProperty("--vhq-blue", brand.blue);
  root.setProperty("--vhq-red", brand.red);
  root.setProperty("--vhq-silver", brand.silver);
  root.setProperty("--vhq-white", brand.white);
  root.setProperty("--vhq-ink", brand.ink);
  root.setProperty("--vhq-accent", brand.accent === "red" ? brand.red : brand.blue);
  try { localStorage.setItem("venushq.theme", JSON.stringify(brand)); } catch { /* storage unavailable */ }
}

/** Restore the last theme instantly on load (before the API answers). */
export function restoreTheme() {
  try { const raw = localStorage.getItem("venushq.theme"); if (raw) applyTheme(JSON.parse(raw)); } catch { /* ignore */ }
}
