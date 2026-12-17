// Accounts, sessions and role checks. Passwords use scrypt (via meetings.hashSecret).
// Sessions are random tokens in an httpOnly SameSite=Lax cookie; only a SHA-256 of the token is stored.
import { createHash, randomBytes } from "node:crypto";
import { hashSecret, verifySecret } from "./meetings.mjs";
import { newId } from "./db.mjs";

export const ROLES = ["visitor", "client", "employee", "ceo"];
export const ROLE_RANK = { visitor: 0, client: 1, employee: 2, ceo: 3 };
const SESSION_DAYS = 14;
export const COOKIE = "vhq_session";

const sha = (s) => createHash("sha256").update(s).digest("hex");
export const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

export function validatePassword(pw) {
  if (typeof pw !== "string" || pw.length < 10) return "Use a password of at least 10 characters.";
  if (pw.length > 200) return "That password is too long.";
  if (!/[a-zA-Z]/.test(pw) || !/[0-9]/.test(pw)) return "Use at least one letter and one number.";
  return null;
}

// Personas use the same shape as the meeting avatar (src/lib/prefs.ts Avatar) plus role styling.
export const DEFAULT_PERSONAS = {
  ceo: { preset: "ceo", skin: "#5a3825", hair: "#141414", hairStyle: "fade", outfit: "#10151f", accent: "#e0263a", build: "regular", attire: "suit", aura: true, badge: "CEO" },
  employee: { preset: "professional", skin: "#8d5524", hair: "#141414", hairStyle: "short", outfit: "#1f2a44", accent: "#1f6fff", build: "regular", attire: "blazer", aura: false, badge: "Staff" },
  client: { preset: "guest", skin: "#a86b3c", hair: "#2b1d14", hairStyle: "short", outfit: "#3a3f4b", accent: "#c3cad4", build: "regular", attire: "casual", aura: false, badge: "Client" },
};

export function publicUser(u) {
  if (!u) return null;
  return { id: u.id, email: u.email, name: u.name, role: u.role, department: u.department ?? null, title: u.title ?? null, persona: JSON.parse(u.persona || "{}"), status: u.status, createdAt: u.created_at };
}

export function createAuth(db, { secureCookies = false } = {}) {
  function createUser({ email, name, password, role, department = null, title = null }) {
    const id = newId();
    const persona = JSON.stringify(DEFAULT_PERSONAS[role] ?? DEFAULT_PERSONAS.client);
    db.run("insert into users(id,email,name,password_hash,role,department,title,persona,created_at) values (?,?,?,?,?,?,?,?,?)",
      id, email.trim().toLowerCase(), name.trim(), hashSecret(password), role, department, title, persona, Date.now());
    return db.get("select * from users where id = ?", id);
  }

  function startSession(userId, ip) {
    const token = randomBytes(32).toString("base64url");
    const now = Date.now();
    db.run("insert into sessions(id,user_id,created_at,expires_at,ip) values (?,?,?,?,?)", sha(token), userId, now, now + SESSION_DAYS * 864e5, ip);
    db.run("update users set last_login = ? where id = ?", now, userId);
    return token;
  }

  function cookieHeader(token) {
    const parts = [`${COOKIE}=${token ?? ""}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${token ? SESSION_DAYS * 86400 : 0}`];
    if (secureCookies) parts.push("Secure");
    return parts.join("; ");
  }

  function readToken(req) {
    const raw = req.headers.cookie ?? "";
    for (const part of raw.split(";")) {
      const [k, ...v] = part.trim().split("=");
      if (k === COOKIE) return v.join("=");
    }
    return null;
  }

  /** Returns the signed-in user row or null. Expired sessions and suspended users count as signed out. */
  function userFor(req) {
    const token = readToken(req);
    if (!token) return null;
    const s = db.get("select * from sessions where id = ?", sha(token));
    if (!s) return null;
    if (s.expires_at < Date.now()) { db.run("delete from sessions where id = ?", s.id); return null; }
    const u = db.get("select * from users where id = ?", s.user_id);
    return u && u.status === "active" ? u : null;
  }

  function endSession(req) {
    const token = readToken(req);
    if (token) db.run("delete from sessions where id = ?", sha(token));
  }

  function login(email, password) {
    const u = db.get("select * from users where email = ? collate nocase", String(email ?? "").trim());
    // Verify against a dummy hash when the account is missing so timing does not reveal which emails exist.
    const ok = verifySecret(String(password ?? ""), u?.password_hash ?? DUMMY);
    if (!u || !ok) return { error: "Email or password is incorrect.", status: 401 };
    if (u.status !== "active") return { error: "This account is suspended. Contact Venus for help.", status: 403 };
    return { user: u };
  }

  const DUMMY = hashSecret(randomBytes(16).toString("hex"));
  return { createUser, startSession, cookieHeader, userFor, endSession, login, purge: () => db.run("delete from sessions where expires_at < ?", Date.now()) };
}

export const roleOf = (u) => (u ? u.role : "visitor");
export const atLeast = (u, role) => ROLE_RANK[roleOf(u)] >= ROLE_RANK[role];
