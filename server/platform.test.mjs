import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./index.mjs";

// Never call the real AI API from tests (it costs money); Gemma must use the offline guide here.
process.env.ANTHROPIC_API_KEY = "";

async function boot() {
  const app = createApp({ persist: false, secret: "x".repeat(40), publicUrl: "http://localhost:5173", dataDir: "/tmp/venushq-test-" + process.pid, databaseUrl: process.env.VENUSHQ_TEST_DATABASE_URL });
  await new Promise((r) => app.server.listen(0, r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const jar = {};
  const call = async (who, method, path, body, headers = {}) => {
    const res = await fetch(base + path, {
      method, headers: { "content-type": "application/json", "x-venushq": "1", ...(jar[who] ? { cookie: jar[who] } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    const sc = res.headers.get("set-cookie"); if (sc) jar[who] = sc.split(";")[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  return { app, call, close: () => new Promise((r) => app.server.close(r)) };
}

test("roles, bootstrap boundary, invites, enquiries and audit", async () => {
  const { app, call, close } = await boot();
  try {
    // Seeded content
    const site = await call("anon", "GET", "/api/site");
    assert.equal(site.body.contacts.email, "jarkpruden@gmail.com");
    assert.equal(site.body.contacts.whatsapp, "+254 180 574 470");
    const svc = await call("anon", "GET", "/api/services");
    assert.equal(svc.body.services.length, 11);
    assert.equal(svc.body.services[0].packages[0].priceKes, 45000);
    const mv = await call("anon", "GET", "/api/movies");
    assert.equal(mv.body.purchasesOpen, false);
    assert.ok(mv.body.movies.length > 0 && !("rightsConfirmed" in mv.body.movies[0]));

    // CSRF header required
    const noHdr = await call("anon", "POST", "/api/auth/register", { name: "A", email: "a@x.co", password: "abc" }, { "x-venushq": "" });
    assert.equal(noHdr.status, 403);
    const xsite = await call("anon", "POST", "/api/enquiries", {}, { origin: "https://evil.example" });
    assert.equal(xsite.status, 403);

    // Registration always makes a client, even if a role is requested
    const reg = await call("client", "POST", "/api/auth/register", { name: "Wanjiru", email: "wanjiru@example.com", password: "goodpass123", role: "ceo" });
    assert.equal(reg.status, 200); assert.equal(reg.body.user.role, "client");
    assert.equal((await call("client", "GET", "/api/admin/overview")).status, 403);
    assert.equal((await call("client", "GET", "/api/staff/workspace")).status, 403);
    assert.equal((await call("anon", "GET", "/api/admin/overview")).status, 401);
    assert.equal((await call("client", "POST", "/api/auth/register", { name: "Weak", email: "weak@example.com", password: "short" })).status, 400);

    // CEO only via bootstrap (direct createUser, as the CLI does)
    app.platform.auth.createUser({ email: "ceo@venus.test", name: "The CEO", password: "ceopass12345", role: "ceo" });
    const bad = await call("ceo", "POST", "/api/auth/login", { email: "ceo@venus.test", password: "wrongpass999" });
    assert.equal(bad.status, 401);
    const login = await call("ceo", "POST", "/api/auth/login", { email: "ceo@venus.test", password: "ceopass12345" });
    assert.equal(login.body.user.role, "ceo"); assert.equal(login.body.user.persona.preset, "ceo"); assert.equal(login.body.user.persona.aura, true);
    // Control Centre cannot promote anyone to CEO
    const promote = await call("ceo", "PATCH", `/api/admin/users/${reg.body.user.id}`, { role: "ceo" });
    assert.equal(promote.body.user.role, "client");

    // Invites: create, use once, revoke
    const inv = await call("ceo", "POST", "/api/admin/invites", { department: "Design & Creative", title: "Designer", days: 3 });
    const code = inv.body.invite.code;
    const join = await call("emp", "POST", "/api/auth/join", { code, name: "Otieno", email: "otieno@example.com", password: "employee123" });
    assert.equal(join.body.user.role, "employee"); assert.equal(join.body.user.department, "Design & Creative");
    assert.equal((await call("emp2", "POST", "/api/auth/join", { code, name: "Again", email: "again@example.com", password: "employee123" })).status, 400);
    const inv2 = await call("ceo", "POST", "/api/admin/invites", { days: 1 });
    assert.equal((await call("ceo", "POST", `/api/admin/invites/${inv2.body.invite.code}/revoke`)).status, 200);
    assert.equal((await call("emp3", "POST", "/api/auth/join", { code: inv2.body.invite.code, name: "Rev", email: "rev@example.com", password: "employee123" })).status, 400);
    assert.equal((await call("emp", "GET", "/api/admin/users")).status, 403);

    // Enquiry by signed-in client -> visible in portal; consent required
    assert.equal((await call("client", "POST", "/api/enquiries", { name: "Wanjiru", email: "wanjiru@example.com", details: "Need a shop with M-Pesa", serviceKey: "ecommerce" })).status, 400);
    const enq = await call("client", "POST", "/api/enquiries", { name: "Wanjiru", email: "wanjiru@example.com", details: "Need a shop with M-Pesa", serviceKey: "ecommerce", package: "Core", budget: "KES 50,000 – 150,000", consent: true });
    assert.match(enq.body.ref, /^VHQ-/);
    const portal = await call("client", "GET", "/api/portal/enquiries");
    assert.equal(portal.body.enquiries.length, 1);
    const id = portal.body.enquiries[0].id;
    // Employee cannot see unassigned enquiries; CEO assigns, employee posts internal + client updates
    const ws1 = await call("emp", "GET", "/api/staff/workspace");
    assert.equal(ws1.body.enquiries.length, 0);
    assert.equal((await call("emp", "PATCH", `/api/staff/enquiries/${id}`, { status: "reviewing" })).status, 404);
    await call("ceo", "PATCH", `/api/staff/enquiries/${id}`, { assignedTo: join.body.user.id, status: "reviewing" });
    await call("emp", "POST", `/api/staff/enquiries/${id}/updates`, { body: "Internal note", visibility: "internal" });
    await call("emp", "POST", `/api/staff/enquiries/${id}/updates`, { body: "We will send a quote shortly.", visibility: "client" });
    const cons = await call("emp", "POST", `/api/staff/enquiries/${id}/consultation`, { when: "Friday 10am" });
    assert.ok(cons.body.url.includes("/meeting/"));
    const portal2 = await call("client", "GET", "/api/portal/enquiries");
    const ups = portal2.body.enquiries[0].updates.map((u) => u.body);
    assert.ok(ups.some((b) => b.includes("send a quote")));
    assert.ok(!ups.some((b) => b.includes("Internal note")));
    assert.ok(ups.some((b) => b.includes("Consultation scheduled for Friday 10am")));
    // Another client cannot read it
    await call("other", "POST", "/api/auth/register", { name: "Other", email: "other@example.com", password: "otherpass123" });
    assert.equal((await call("other", "POST", `/api/portal/enquiries/${id}/messages`, { body: "hi" })).status, 404);

    // Content management + theme validation
    const ann = await call("ceo", "POST", "/api/admin/announcements", { title: "Welcome team", body: "Staff only", audience: "staff" });
    assert.equal(ann.status, 200);
    assert.ok(!(await call("anon", "GET", "/api/site")).body.announcements.some((a) => a.title === "Welcome team"));
    assert.ok((await call("emp", "GET", "/api/site")).body.announcements.some((a) => a.title === "Welcome team"));
    const th = await call("ceo", "PUT", "/api/admin/settings/theme", { blue: "#0044ff", red: "javascript:alert(1)" });
    assert.equal(th.body.theme.blue, "#0044ff"); assert.equal(th.body.theme.red, "#e0263a");
    const bb = await call("ceo", "POST", "/api/admin/billboards", { title: "Hi", body: "x", url: "javascript:alert(1)" });
    assert.equal(bb.body.item.url, null);

    // Gemma offline fallback (no key in tests)
    const g = await call("anon", "POST", "/api/gemma", { messages: [{ role: "user", content: "How much is a website?" }] });
    assert.equal(g.body.mode, "offline");
    assert.match(g.body.text, /KES 45,000/);
    assert.ok(g.body.actions.some((a) => a.id === "enquiry"));

    // Audit trail
    const audit = await call("ceo", "GET", "/api/admin/audit");
    const actions = audit.body.entries.map((e) => e.action);
    for (const a of ["auth.register", "invite.create", "invite.revoke", "auth.join_with_invite", "enquiry.create", "auth.login_failed", "settings.theme"]) assert.ok(actions.includes(a), a);

    // Logout clears the session
    await call("client", "POST", "/api/auth/logout");
    assert.equal((await call("client", "GET", "/api/auth/me")).body.user, null);
  } finally { await close(); }
});
