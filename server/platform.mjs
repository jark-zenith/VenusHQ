// VenusHQ platform API: accounts, roles, invites, enquiries, client portal, staff workspace,
// CEO Control Centre, site content, Movie Shop catalogue and Gemma.
// Every permission check happens here on the server; the UI only hides what a role cannot use.
import { randomBytes } from "node:crypto";
import { readFileSync, statSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { newId } from "./db.mjs";
import { hashSecret } from "./meetings.mjs";
import { createAuth, DEFAULT_PERSONAS, publicUser, validatePassword, atLeast, roleOf, EMAIL_RE } from "./auth.mjs";
import { createGemma } from "./gemma.mjs";
import * as seed from "./seed/content.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);
const HEX = /^#[0-9a-fA-F]{6}$/;
const DEPARTMENTS = ["Executive", "Technology & Development", "Design & Creative", "Marketing", "Business Development", "Project Management", "Client Consultation", "Reception"];
const ENQ_STATUS = ["new", "reviewing", "quoted", "accepted", "in_progress", "delivered", "closed", "declined"];
const BUDGETS = ["Under KES 50,000", "KES 50,000 – 150,000", "KES 150,000 – 500,000", "KES 500,000 – 1,500,000", "Over KES 1,500,000", "Not sure yet"];
const TIMELINES = ["As soon as possible", "Within 1 month", "1–3 months", "3+ months", "Flexible"];

export function seedDb(db) {
  db.tx(() => {
    if (!db.get("select 1 from services limit 1")) seed.SERVICES.forEach((s, i) => db.run("insert into services(key,data,sort) values (?,?,?)", s.key, JSON.stringify(s), i));
    if (!db.get("select 1 from billboards limit 1")) seed.DEFAULT_BILLBOARDS.forEach((b) => db.run("insert into billboards(id,kind,title,body,url,sort,updated_at) values (?,?,?,?,?,?,?)", newId(), b.kind, b.title, b.body, b.url, b.sort, Date.now()));
    if (!db.get("select 1 from locations limit 1")) seed.DEFAULT_LOCATIONS.forEach((l) => db.run("insert into locations(id,name,kind,x,z,description) values (?,?,?,?,?,?)", l.id, l.name, l.kind, l.x, l.z, l.description));
    if (!db.get("select 1 from movies limit 1")) {
      const file = join(here, "seed", "movies.snapshot.json");
      if (existsSync(file)) {
        const snap = JSON.parse(readFileSync(file, "utf8"));
        snap.items.forEach((m, i) => db.run("insert into movies(id,slug,title,data,visible,sort) values (?,?,?,?,1,?)", m.id, m.slug, m.title, JSON.stringify(m), i));
        db.setSetting("movies.source", { source: snap.source, fetchedAt: snap.fetchedAt });
      }
    }
    if (!db.getSetting("theme")) db.setSetting("theme", seed.DEFAULT_THEME);
    if (!db.getSetting("contacts")) db.setSetting("contacts", seed.CONTACTS);
    if (!db.getSetting("gemma")) db.setSetting("gemma", seed.DEFAULT_GEMMA);
    if (!db.getSetting("city")) db.setSetting("city", { traffic: true, pedestrians: true, deonUber: true, defaultAtmosphere: "auto" });
    if (!db.getSetting("permissions")) db.setSetting("permissions", { clientRegistration: true, employeeCanSeeAllEnquiries: false });
  });
}

export function createPlatform({ db, store, meetings, realtime, cfg, startedAt = Date.now() }) {
  seedDb(db);
  const auth = createAuth(db, { secureCookies: cfg.publicUrl.startsWith("https://") });
  const gemma = createGemma({ db, cfg });
  setInterval(() => auth.purge(), 3600000).unref();

  const audit = (actor, action, target = null, detail = null, ip = null) =>
    db.run("insert into audit_log(at,actor_id,actor_role,action,target,detail,ip) values (?,?,?,?,?,?,?)", Date.now(), actor?.id ?? null, roleOf(actor), action, target, detail ? JSON.stringify(detail) : null, ip);

  const services = () => db.all("select data, active from services order by sort").map((r) => ({ ...JSON.parse(r.data), active: Boolean(r.active) }));
  const movie = (r) => ({ ...JSON.parse(r.data), visible: Boolean(r.visible) });

  const routes = [];
  const route = (method, path, role, handler) => {
    const keys = []; const re = new RegExp("^" + path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return "([^/]+)"; }) + "$");
    routes.push({ method, re, keys, role, handler });
  };
  const fail = (status, error) => Object.assign(new Error(error), { status, expose: true });

  // ---------- public site content ----------
  route("GET", "/api/site", "visitor", ({ user }) => ({
    company: seed.COMPANY,
    contacts: db.getSetting("contacts", seed.CONTACTS),
    theme: db.getSetting("theme", seed.DEFAULT_THEME),
    city: db.getSetting("city", {}),
    billboards: db.all("select id,kind,title,body,url from billboards where active = 1 order by sort"),
    announcements: db.all(`select id,title,body,audience,pinned,created_at as createdAt from announcements where published = 1 and (audience = 'public'${atLeast(user, "employee") ? " or audience = 'staff'" : ""}) order by pinned desc, created_at desc limit 20`),
    locations: db.all("select id,name,kind,x,z,description from locations where public = 1"),
    gemma: { ...gemma.publicInfo() },
    registration: db.getSetting("permissions", {}).clientRegistration !== false,
  }));
  route("GET", "/api/services", "visitor", () => ({ services: services().filter((s) => s.active), pricingNotes: seed.PRICING_NOTES, paymentStages: seed.PAYMENT_STAGES, paymentNote: seed.PAYMENT_NOTE, journey: seed.JOURNEY, budgets: BUDGETS, timelines: TIMELINES }));
  route("GET", "/api/movies", "visitor", () => ({
    movies: db.all("select data, visible from movies where visible = 1 order by sort").map(movie).map(({ testOnly, rightsConfirmed, ...m }) => m),
    purchasesOpen: false,
    note: "Browse only. Purchases are not open in VenusHQ.",
  }));

  // ---------- accounts ----------
  route("GET", "/api/auth/me", "visitor", ({ user }) => ({ user: publicUser(user) }));
  route("POST", "/api/auth/register", "visitor", ({ body, ip, limited, res }) => {
    if (limited(`register:${ip}`, 8, 3600000)) throw fail(429, "Too many sign-ups from this connection. Please try later.");
    if (db.getSetting("permissions", {}).clientRegistration === false) throw fail(403, "Client registration is currently closed.");
    const v = validateAccount(body);
    if (db.get("select 1 from users where email = ? collate nocase", v.email)) throw fail(409, "An account with that email already exists. Sign in instead.");
    // Ordinary registration can only ever create a client account.
    const u = auth.createUser({ ...v, role: "client" });
    audit(u, "auth.register", u.id, null, ip);
    res.setHeader("set-cookie", auth.cookieHeader(auth.startSession(u.id, ip)));
    return { user: publicUser(u) };
  });
  route("POST", "/api/auth/join", "visitor", ({ body, ip, limited, res }) => {
    if (limited(`join:${ip}`, 10, 3600000)) throw fail(429, "Too many attempts. Please try later.");
    const code = clean(body.code, 40).toUpperCase();
    const inv = db.get("select * from invites where code = ?", code);
    if (!inv || inv.revoked_at || inv.used_at || inv.expires_at < Date.now()) throw fail(400, "That invitation code is not valid. Ask the CEO for a new one.");
    const v = validateAccount(body);
    if (db.get("select 1 from users where email = ? collate nocase", v.email)) throw fail(409, "An account with that email already exists.");
    const u = db.tx(() => {
      const created = auth.createUser({ ...v, role: "employee", department: inv.department, title: inv.title });
      db.run("update invites set used_by = ?, used_at = ? where code = ?", created.id, Date.now(), code);
      return created;
    });
    audit(u, "auth.join_with_invite", code, { department: inv.department }, ip);
    res.setHeader("set-cookie", auth.cookieHeader(auth.startSession(u.id, ip)));
    return { user: publicUser(u) };
  });
  route("POST", "/api/auth/login", "visitor", ({ body, ip, limited, res }) => {
    if (limited(`login:${ip}`, 10, 600000)) throw fail(429, "Too many sign-in attempts. Please wait a few minutes.");
    const out = auth.login(body.email, body.password);
    if (out.error) { audit(null, "auth.login_failed", clean(body.email, 120), null, ip); throw fail(out.status, out.error); }
    audit(out.user, "auth.login", out.user.id, null, ip);
    res.setHeader("set-cookie", auth.cookieHeader(auth.startSession(out.user.id, ip)));
    return { user: publicUser(out.user) };
  });
  route("POST", "/api/auth/logout", "visitor", ({ req, res, user, ip }) => {
    auth.endSession(req);
    if (user) audit(user, "auth.logout", user.id, null, ip);
    res.setHeader("set-cookie", auth.cookieHeader(null));
    return { ok: true };
  });
  route("PATCH", "/api/auth/me", "client", ({ body, user }) => {
    const name = body.name !== undefined ? clean(body.name, 60) : user.name;
    if (name.length < 2) throw fail(400, "Please enter your name.");
    const persona = body.persona !== undefined ? sanitizePersona(body.persona, user.role) : JSON.parse(user.persona);
    db.run("update users set name = ?, persona = ? where id = ?", name, JSON.stringify(persona), user.id);
    return { user: publicUser(db.get("select * from users where id = ?", user.id)) };
  });
  route("POST", "/api/auth/password", "client", ({ body, user, ip, limited }) => {
    if (limited(`pw:${user.id}`, 6, 600000)) throw fail(429, "Too many attempts.");
    if (!auth.login(user.email, body.current).user) throw fail(401, "Your current password is incorrect.");
    const err = validatePassword(body.next); if (err) throw fail(400, err);
    db.run("update users set password_hash = ? where id = ?", hashPw(body.next), user.id);
    db.run("delete from sessions where user_id = ?", user.id);
    audit(user, "auth.password_changed", user.id, null, ip);
    return { ok: true, signedOut: true };
  });

  // ---------- enquiries (public submit) ----------
  route("POST", "/api/enquiries", "visitor", ({ body, user, ip, limited }) => {
    if (limited(`enquiry:${ip}`, 6, 3600000)) throw fail(429, "Too many enquiries from this connection. Please try later or email us.");
    if (body.website) throw fail(400, "Invalid request."); // honeypot field
    const name = clean(body.name, 80), email = clean(body.email, 190).toLowerCase(), details = clean(body.details, 4000);
    if (name.length < 2) throw fail(400, "Please enter your name.");
    if (!EMAIL_RE.test(email)) throw fail(400, "Please enter a valid email address.");
    if (details.length < 10) throw fail(400, "Please tell us a little about what you need (at least 10 characters).");
    if (body.consent !== true) throw fail(400, "Please confirm that Venus may contact you about this enquiry.");
    const svc = services().find((s) => s.key === body.serviceKey);
    const pkg = svc?.packages.find((p) => p.name === body.package)?.name ?? null;
    const id = newId(), ref = "VHQ-" + randomBytes(3).toString("hex").toUpperCase(), now = Date.now();
    db.run("insert into enquiries(id,ref,user_id,name,email,phone,company,service_key,package,budget,timeline,details,source,created_at,updated_at) values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      id, ref, user?.id ?? null, name, email, clean(body.phone, 30) || null, clean(body.company, 120) || null, svc?.key ?? "other", pkg,
      BUDGETS.includes(body.budget) ? body.budget : null, TIMELINES.includes(body.timeline) ? body.timeline : null, details, clean(body.source, 40) || "venushq", now, now);
    audit(user, "enquiry.create", ref, { service: svc?.key ?? "other" }, ip);
    return { ref, id, signedIn: Boolean(user) };
  });

  // ---------- client portal ----------
  const enquiryView = (e, { internal }) => ({
    id: e.id, ref: e.ref, name: e.name, email: e.email, phone: e.phone, company: e.company, serviceKey: e.service_key, serviceTitle: services().find((s) => s.key === e.service_key)?.title ?? "General enquiry", package: e.package,
    budget: e.budget, timeline: e.timeline, details: e.details, status: e.status, source: e.source, createdAt: e.created_at, updatedAt: e.updated_at,
    ...(internal ? { assignedTo: e.assigned_to, userId: e.user_id } : {}),
    updates: db.all(`select id,author_name as author,body,visibility,meeting_code as meetingCode,created_at as createdAt from enquiry_updates where enquiry_id = ?${internal ? "" : " and visibility = 'client'"} order by created_at`, e.id),
  });
  route("GET", "/api/portal/enquiries", "client", ({ user }) => ({ enquiries: db.all("select * from enquiries where user_id = ? order by created_at desc", user.id).map((e) => enquiryView(e, { internal: false })) }));
  route("POST", "/api/portal/enquiries/:id/messages", "client", ({ params, body, user, ip }) => {
    const e = db.get("select * from enquiries where id = ? and user_id = ?", params.id, user.id);
    if (!e) throw fail(404, "Enquiry not found.");
    const text = clean(body.body, 2000); if (text.length < 1) throw fail(400, "Write a message first.");
    addUpdate(e.id, user, text, "client");
    audit(user, "portal.message", e.ref, null, ip);
    return enquiryView(db.get("select * from enquiries where id = ?", e.id), { internal: false });
  });

  // ---------- staff workspace ----------
  route("GET", "/api/staff/workspace", "employee", ({ user }) => {
    const seeAll = user.role === "ceo" || db.getSetting("permissions", {}).employeeCanSeeAllEnquiries;
    return {
      me: publicUser(user),
      assignments: db.all("select id,title,detail,status,due,created_at as createdAt from assignments where user_id = ? order by status = 'done', created_at desc", user.id),
      announcements: db.all("select id,title,body,audience,pinned,created_at as createdAt from announcements where published = 1 order by pinned desc, created_at desc limit 30"),
      colleagues: db.all("select id,name,role,department,title,persona from users where role in ('employee','ceo') and status = 'active' order by role = 'ceo' desc, name").map((u) => ({ ...u, persona: JSON.parse(u.persona) })),
      enquiries: db.all(seeAll ? "select * from enquiries order by created_at desc limit 200" : "select * from enquiries where assigned_to = ? order by created_at desc", ...(seeAll ? [] : [user.id])).map((e) => enquiryView(e, { internal: true })),
      departments: DEPARTMENTS,
    };
  });
  route("PATCH", "/api/staff/assignments/:id", "employee", ({ params, body, user, ip }) => {
    const a = db.get("select * from assignments where id = ?", params.id);
    if (!a || (a.user_id !== user.id && user.role !== "ceo")) throw fail(404, "Assignment not found.");
    const status = ["open", "in_progress", "done"].includes(body.status) ? body.status : a.status;
    db.run("update assignments set status = ? where id = ?", status, a.id);
    audit(user, "assignment.status", a.id, { status }, ip);
    return { ok: true };
  });
  const staffEnquiry = (user, id) => {
    const e = db.get("select * from enquiries where id = ?", id);
    const seeAll = user.role === "ceo" || db.getSetting("permissions", {}).employeeCanSeeAllEnquiries;
    if (!e || (!seeAll && e.assigned_to !== user.id)) throw fail(404, "Enquiry not found.");
    return e;
  };
  route("POST", "/api/staff/enquiries/:id/updates", "employee", ({ params, body, user, ip }) => {
    const e = staffEnquiry(user, params.id);
    const text = clean(body.body, 4000); if (!text) throw fail(400, "Write an update first.");
    addUpdate(e.id, user, text, body.visibility === "internal" ? "internal" : "client");
    audit(user, "enquiry.update", e.ref, { visibility: body.visibility }, ip);
    return enquiryView(db.get("select * from enquiries where id = ?", e.id), { internal: true });
  });
  route("PATCH", "/api/staff/enquiries/:id", "employee", ({ params, body, user, ip }) => {
    const e = staffEnquiry(user, params.id);
    const status = ENQ_STATUS.includes(body.status) ? body.status : e.status;
    let assigned = e.assigned_to;
    if (body.assignedTo !== undefined) {
      if (user.role !== "ceo") throw fail(403, "Only the CEO can assign enquiries.");
      assigned = body.assignedTo ? db.get("select id from users where id = ? and role in ('employee','ceo')", body.assignedTo)?.id ?? null : null;
    }
    db.run("update enquiries set status = ?, assigned_to = ?, updated_at = ? where id = ?", status, assigned, Date.now(), e.id);
    if (status !== e.status) addUpdate(e.id, user, `Status changed to ${status.replace("_", " ")}.`, "client");
    audit(user, "enquiry.edit", e.ref, { status, assigned }, ip);
    return enquiryView(db.get("select * from enquiries where id = ?", e.id), { internal: true });
  });
  // Consultation: creates a real VenusHQ meeting (existing meeting system) and shares the link with the client.
  route("POST", "/api/staff/enquiries/:id/consultation", "employee", ({ params, body, user, ip }) => {
    const e = staffEnquiry(user, params.id);
    const password = randomBytes(6).toString("base64url");
    const out = meetings.create({ title: `Consultation · ${e.ref}`.slice(0, 120), roomId: "client-consultation", password, capacity: 8, lobby: true, atmosphere: "golden", entry: "individual" });
    if (out.error) throw fail(400, out.error);
    const when = clean(body.when, 60);
    addUpdate(e.id, user, `Consultation ${when ? "scheduled for " + when : "room ready"}. Join: ${out.url}  ·  Meeting password: ${password}`, "client", out.meeting.code);
    audit(user, "consultation.create", e.ref, { code: out.meeting.code }, ip);
    return { url: out.url, code: out.meeting.code, password, hostKey: out.hostKey };
  });

  // ---------- CEO Control Centre ----------
  route("GET", "/api/admin/overview", "ceo", () => ({
    counts: {
      users: db.get("select count(*) n from users").n,
      employees: db.get("select count(*) n from users where role = 'employee'").n,
      clients: db.get("select count(*) n from users where role = 'client'").n,
      enquiriesOpen: db.get("select count(*) n from enquiries where status not in ('closed','declined','delivered')").n,
      enquiriesNew: db.get("select count(*) n from enquiries where status = 'new'").n,
      invitesActive: db.get("select count(*) n from invites where used_at is null and revoked_at is null and expires_at > ?", Date.now()).n,
      meetings: Object.keys(store?.data.meetings ?? {}).length,
    },
    recentEnquiries: db.all("select id,ref,name,service_key as serviceKey,status,created_at as createdAt from enquiries order by created_at desc limit 6"),
    recentAudit: db.all("select at,actor_role as actorRole,action,target from audit_log order by id desc limit 8"),
  }));
  route("GET", "/api/admin/users", "ceo", () => ({ users: db.all("select * from users order by created_at desc").map((u) => ({ ...publicUser(u), lastLogin: u.last_login })), departments: DEPARTMENTS }));
  route("PATCH", "/api/admin/users/:id", "ceo", ({ params, body, user, ip }) => {
    const u = db.get("select * from users where id = ?", params.id);
    if (!u) throw fail(404, "User not found.");
    if (u.role === "ceo") throw fail(400, "The CEO account is managed with the bootstrap script, not from here.");
    // The Control Centre can move people between client and employee; it can never create another CEO.
    const role = ["client", "employee"].includes(body.role) ? body.role : u.role;
    const status = ["active", "suspended"].includes(body.status) ? body.status : u.status;
    const department = body.department !== undefined ? (DEPARTMENTS.includes(body.department) ? body.department : null) : u.department;
    const title = body.title !== undefined ? clean(body.title, 80) || null : u.title;
    db.run("update users set role = ?, status = ?, department = ?, title = ? where id = ?", role, status, department, title, u.id);
    if (status === "suspended") db.run("delete from sessions where user_id = ?", u.id);
    audit(user, "user.edit", u.id, { role, status, department }, ip);
    return { user: publicUser(db.get("select * from users where id = ?", u.id)) };
  });
  route("GET", "/api/admin/invites", "ceo", () => ({ invites: db.all("select i.*, u.name as used_by_name from invites i left join users u on u.id = i.used_by order by i.created_at desc limit 200") }));
  route("POST", "/api/admin/invites", "ceo", ({ body, user, ip }) => {
    const days = Math.min(30, Math.max(1, Math.round(Number(body.days) || 7)));
    const code = "VEN-" + randomBytes(5).toString("base64url").toUpperCase().replace(/[^A-Z0-9]/g, "X").slice(0, 4) + "-" + randomBytes(5).toString("base64url").toUpperCase().replace(/[^A-Z0-9]/g, "Y").slice(0, 4);
    const department = DEPARTMENTS.includes(body.department) ? body.department : null;
    db.run("insert into invites(code,role,department,title,note,created_by,created_at,expires_at) values (?,?,?,?,?,?,?,?)", code, "employee", department, clean(body.title, 80) || null, clean(body.note, 160) || null, user.id, Date.now(), Date.now() + days * 864e5);
    audit(user, "invite.create", code, { department, days }, ip);
    return { invite: db.get("select * from invites where code = ?", code) };
  });
  route("POST", "/api/admin/invites/:code/revoke", "ceo", ({ params, user, ip }) => {
    const r = db.run("update invites set revoked_at = ? where code = ? and used_at is null and revoked_at is null", Date.now(), params.code);
    if (!r.changes) throw fail(400, "That invite is already used, revoked or does not exist.");
    audit(user, "invite.revoke", params.code, null, ip);
    return { ok: true };
  });
  route("GET", "/api/admin/enquiries", "ceo", () => ({ enquiries: db.all("select * from enquiries order by created_at desc limit 500").map((e) => enquiryView(e, { internal: true })), statuses: ENQ_STATUS, staff: db.all("select id,name,department from users where role in ('employee','ceo') and status = 'active'") }));

  crud("announcements", { title: [3, 140], body: [1, 4000] }, (b) => ({ audience: b.audience === "staff" ? "staff" : "public", pinned: b.pinned ? 1 : 0, published: b.published === false ? 0 : 1 }), "created_at desc");
  crud("billboards", { title: [2, 60], body: [0, 120] }, (b) => ({ kind: ["services", "website", "announcement", "social", "custom"].includes(b.kind) ? b.kind : "custom", url: safeUrl(b.url), active: b.active === false ? 0 : 1, sort: Math.round(Number(b.sort) || 0) }), "sort");
  crud("locations", { name: [2, 80], description: [0, 300] }, (b) => ({ kind: ["entrance", "shop", "billboard", "landmark", "park", "custom"].includes(b.kind) ? b.kind : "custom", x: num(b.x, -6000, 6000), z: num(b.z, -6000, 6000), public: b.public === false ? 0 : 1 }), "name");
  crud("assignments", { title: [2, 140], detail: [0, 2000] }, (b) => {
    const target = db.get("select id from users where id = ? and role in ('employee','ceo')", b.userId);
    if (!target) throw fail(400, "Choose a team member for this assignment.");
    return { user_id: target.id, status: ["open", "in_progress", "done"].includes(b.status) ? b.status : "open", due: clean(b.due, 20) || null };
  }, "created_at desc");

  route("GET", "/api/admin/services", "ceo", () => ({ services: services() }));
  route("PUT", "/api/admin/services/:key", "ceo", ({ params, body, user, ip }) => {
    const row = db.get("select data from services where key = ?", params.key);
    if (!row) throw fail(404, "Service not found.");
    const cur = JSON.parse(row.data);
    const next = {
      ...cur,
      title: clean(body.title ?? cur.title, 80) || cur.title,
      description: clean(body.description ?? cur.description, 600) || cur.description,
      packages: Array.isArray(body.packages) ? body.packages.slice(0, 6).map((p) => ({ name: clean(p.name, 40), priceKes: Math.max(0, Math.round(Number(p.priceKes) || 0)), description: clean(p.description, 160) })).filter((p) => p.name) : cur.packages,
    };
    db.run("update services set data = ?, active = ? where key = ?", JSON.stringify(next), body.active === false ? 0 : 1, params.key);
    audit(user, "service.edit", params.key, null, ip);
    return { service: next };
  });
  route("GET", "/api/admin/movies", "ceo", () => ({ movies: db.all("select data, visible from movies order by sort").map(movie), source: db.getSetting("movies.source", null) }));
  route("PATCH", "/api/admin/movies/:id", "ceo", ({ params, body, user, ip }) => {
    const r = db.run("update movies set visible = ? where id = ?", body.visible ? 1 : 0, params.id);
    if (!r.changes) throw fail(404, "Title not found.");
    audit(user, "movie.visibility", params.id, { visible: Boolean(body.visible) }, ip);
    return { ok: true };
  });
  route("GET", "/api/admin/settings", "ceo", () => ({
    theme: db.getSetting("theme"), contacts: db.getSetting("contacts"), gemma: db.getSetting("gemma"), city: db.getSetting("city"), permissions: db.getSetting("permissions"),
    gemmaStatus: gemma.publicInfo(),
  }));
  route("PUT", "/api/admin/settings/:key", "ceo", ({ params, body, user, ip }) => {
    const k = params.key;
    let value;
    if (k === "theme") {
      const cur = db.getSetting("theme", seed.DEFAULT_THEME);
      value = { ...cur };
      for (const c of ["blue", "red", "silver", "white", "ink"]) if (HEX.test(body[c] ?? "")) value[c] = body[c];
      value.name = clean(body.name ?? cur.name, 40) || cur.name;
      value.accent = ["blue", "red"].includes(body.accent) ? body.accent : cur.accent;
      if (body.reset) value = seed.DEFAULT_THEME;
    } else if (k === "contacts") {
      const cur = db.getSetting("contacts", seed.CONTACTS);
      value = { ...cur, email: EMAIL_RE.test(body.email ?? "") ? body.email : cur.email, whatsapp: clean(body.whatsapp ?? cur.whatsapp, 30), website: safeUrl(body.website) ?? cur.website, tiktok: safeUrl(body.tiktok) ?? cur.tiktok };
      value.whatsappLink = "https://wa.me/" + value.whatsapp.replace(/\D/g, "");
    } else if (k === "gemma") {
      const cur = db.getSetting("gemma", seed.DEFAULT_GEMMA);
      value = { enabled: body.enabled !== undefined ? Boolean(body.enabled) : cur.enabled, greeting: clean(body.greeting ?? cur.greeting, 400) || cur.greeting, extraInstructions: clean(body.extraInstructions ?? cur.extraInstructions, 3000) };
    } else if (k === "city") {
      const cur = db.getSetting("city", {});
      value = { ...cur };
      for (const f of ["traffic", "pedestrians", "deonUber"]) if (body[f] !== undefined) value[f] = Boolean(body[f]);
      if (["auto", "morning", "golden", "night"].includes(body.defaultAtmosphere)) value.defaultAtmosphere = body.defaultAtmosphere;
    } else if (k === "permissions") {
      const cur = db.getSetting("permissions", {});
      value = { clientRegistration: body.clientRegistration !== undefined ? Boolean(body.clientRegistration) : cur.clientRegistration, employeeCanSeeAllEnquiries: body.employeeCanSeeAllEnquiries !== undefined ? Boolean(body.employeeCanSeeAllEnquiries) : cur.employeeCanSeeAllEnquiries };
    } else throw fail(404, "Unknown setting.");
    db.setSetting(k, value);
    audit(user, `settings.${k}`, k, null, ip);
    return { [k]: value };
  });
  route("GET", "/api/admin/audit", "ceo", ({ url }) => {
    const before = Number(url.searchParams.get("before")) || Number.MAX_SAFE_INTEGER;
    return { entries: db.all("select a.*, u.name as actor_name from audit_log a left join users u on u.id = a.actor_id where a.id < ? order by a.id desc limit 100", before) };
  });
  route("GET", "/api/admin/health", "ceo", () => {
    const dbFile = cfg.dataDir && cfg.persist !== false ? join(cfg.dataDir, "venushq.db") : null;
    const mem = process.memoryUsage();
    return {
      uptimeSec: Math.round((Date.now() - startedAt) / 1000), node: process.version,
      memoryMb: { rss: Math.round(mem.rss / 1048576), heap: Math.round(mem.heapUsed / 1048576) },
      dbSizeKb: dbFile && existsSync(dbFile) ? Math.round(statSync(dbFile).size / 1024) : 0,
      realtime: realtime ? { liveRooms: realtime.rooms.size, participants: [...realtime.rooms.values()].reduce((n, r) => n + r.participants.size, 0) } : null,
      turnConfigured: cfg.turnConfigured, gemma: gemma.publicInfo(),
      sessionsActive: db.get("select count(*) n from sessions where expires_at > ?", Date.now()).n,
      environment: process.env.NODE_ENV || "development",
    };
  });

  // ---------- Gemma ----------
  route("POST", "/api/gemma", "visitor", async ({ body, user, ip, limited }) => {
    if (limited(`gemma:${ip}`, 30, 600000)) throw fail(429, "Gemma needs a short break. Please try again in a few minutes.");
    const messages = Array.isArray(body.messages) ? body.messages.slice(-12) : [];
    return gemma.reply(messages, { user: publicUser(user), place: clean(body.place, 40) });
  });

  // ---------- helpers ----------
  function validateAccount(body) {
    const email = clean(body.email, 190).toLowerCase(), name = clean(body.name, 60);
    if (name.length < 2) throw fail(400, "Please enter your name.");
    if (!EMAIL_RE.test(email)) throw fail(400, "Please enter a valid email address.");
    const err = validatePassword(body.password); if (err) throw fail(400, err);
    return { email, name, password: body.password };
  }
  function addUpdate(enquiryId, author, body, visibility, meetingCode = null) {
    db.run("insert into enquiry_updates(id,enquiry_id,author_id,author_name,body,visibility,meeting_code,created_at) values (?,?,?,?,?,?,?,?)", newId(), enquiryId, author.id, author.role === "client" ? author.name : `${author.name} · Venus`, body, visibility, meetingCode, Date.now());
    db.run("update enquiries set updated_at = ? where id = ?", Date.now(), enquiryId);
  }
  function hashPw(pw) { return hashSecret(pw); }
  function crud(table, textFields, extra, order) {
    const view = (r) => r;
    route("GET", `/api/admin/${table}`, "ceo", () => ({ items: db.all(`select * from ${table} order by ${order}`).map(view) }));
    const build = (body) => {
      const row = {};
      for (const [f, [min, max]] of Object.entries(textFields)) { const v = clean(body[f], max); if (v.length < min) throw fail(400, `Please fill in ${f}.`); row[f] = v; }
      return { ...row, ...extra(body) };
    };
    route("POST", `/api/admin/${table}`, "ceo", ({ body, user, ip }) => {
      const row = { id: newId(), ...build(body) };
      if (table === "announcements" || table === "assignments") { row.created_by = user.id; row.created_at = Date.now(); }
      if (table === "billboards") row.updated_at = Date.now();
      const keys = Object.keys(row);
      db.run(`insert into ${table}(${keys.join(",")}) values (${keys.map(() => "?").join(",")})`, ...keys.map((k) => row[k]));
      audit(user, `${table}.create`, row.id, null, ip);
      return { item: db.get(`select * from ${table} where id = ?`, row.id) };
    });
    route("PUT", `/api/admin/${table}/:id`, "ceo", ({ params, body, user, ip }) => {
      if (!db.get(`select 1 from ${table} where id = ?`, params.id)) throw fail(404, "Not found.");
      const row = build(body);
      if (table === "billboards") row.updated_at = Date.now();
      const keys = Object.keys(row);
      db.run(`update ${table} set ${keys.map((k) => `${k} = ?`).join(", ")} where id = ?`, ...keys.map((k) => row[k]), params.id);
      audit(user, `${table}.edit`, params.id, null, ip);
      return { item: db.get(`select * from ${table} where id = ?`, params.id) };
    });
    route("DELETE", `/api/admin/${table}/:id`, "ceo", ({ params, user, ip }) => {
      const r = db.run(`delete from ${table} where id = ?`, params.id);
      if (!r.changes) throw fail(404, "Not found.");
      audit(user, `${table}.delete`, params.id, null, ip);
      return { ok: true };
    });
  }

  /** Handles /api/* platform routes. Returns false if no route matched. */
  async function handle(req, res, url, h) {
    const match = routes.find((r) => r.method === req.method && r.re.test(url.pathname));
    if (!match) return false;
    // CSRF: state-changing requests must carry the custom header (cross-site forms cannot set it)
    // and, when the browser sends an Origin, it must be our own.
    if (req.method !== "GET") {
      if (req.headers["x-venushq"] !== "1") throw fail(403, "Request blocked (missing VenusHQ header).");
      const origin = req.headers.origin;
      if (origin && !sameOrigin(origin, req, cfg.publicUrl)) throw fail(403, "Request blocked (cross-site).");
    }
    const user = auth.userFor(req);
    if (!atLeast(user, match.role)) throw fail(user ? 403 : 401, user ? "You do not have access to this area." : "Please sign in to continue.");
    const params = {}; const m = url.pathname.match(match.re); match.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
    const body = req.method === "GET" || req.method === "DELETE" ? {} : await h.readJson(req);
    const out = await match.handler({ req, res, url, params, body: body ?? {}, user, ip: h.ip(req), limited: h.limited });
    h.json(res, 200, out);
    return true;
  }

  return { handle, auth, db, gemma, audit };
}

function sameOrigin(origin, req, publicUrl) {
  try {
    const o = new URL(origin);
    if (o.host === req.headers.host) return true;
    if (o.origin === new URL(publicUrl).origin) return true;
    return /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(o.host) && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(String(req.headers.host));
  } catch { return false; }
}
function safeUrl(v) {
  const s = String(v ?? "").trim();
  if (!s) return null;
  if (s.startsWith("/") && !s.startsWith("//")) return s.slice(0, 300);
  try { const u = new URL(s); return u.protocol === "https:" ? u.href.slice(0, 300) : null; } catch { return null; }
}
function num(v, min, max) { const n = Number(v); if (!Number.isFinite(n)) throw Object.assign(new Error("Enter valid coordinates."), { status: 400, expose: true }); return Math.min(max, Math.max(min, n)); }
function sanitizePersona(p, role) {
  const hex = (v, d) => (HEX.test(v ?? "") ? v : d);
  const pick = (v, list, d) => (list.includes(v) ? v : d);
  const base = DEFAULT_PERSONAS[role] ?? DEFAULT_PERSONAS.client;
  return {
    preset: role === "ceo" ? "ceo" : pick(p?.preset, ["professional", "creative", "casual", "guest"], base.preset),
    skin: hex(p?.skin, base.skin), hair: hex(p?.hair, base.hair), outfit: hex(p?.outfit, base.outfit), accent: hex(p?.accent, base.accent),
    hairStyle: pick(p?.hairStyle, ["short", "fade", "bun", "long", "braids", "bald"], base.hairStyle),
    build: pick(p?.build, ["slim", "regular", "broad"], base.build),
    attire: pick(p?.attire, ["suit", "blazer", "casual", "dress"], base.attire),
    aura: role === "ceo" ? p?.aura !== false : false,
    badge: role === "ceo" ? "CEO" : role === "employee" ? "Staff" : "Client",
  };
}
