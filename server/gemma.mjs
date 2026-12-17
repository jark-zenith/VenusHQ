// Gemma, the VenusHQ AI receptionist. Runs only on the server; the API key never reaches the browser.
// With ANTHROPIC_API_KEY set, replies come from Claude. Without it, a clearly labelled offline
// guide answers from verified company facts so the experience still works locally.
import Anthropic from "@anthropic-ai/sdk";
import * as seed from "./seed/content.mjs";

const ACTIONS = {
  services: "/services", reception: "/reception", directory: "/directory", movies: "/movies", enquiry: "/services#enquire",
  meeting: "/meetings/new", join: "/join", account: "/account", portal: "/portal", login: "/login", city: "/?explore=1", uber: "/?explore=1&uber=1",
};
const fmtKes = (n) => "KES " + n.toLocaleString("en-KE");

export function createGemma({ db, cfg }) {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  const model = process.env.GEMMA_MODEL?.trim() || "claude-opus-5-5";
  const client = key ? new Anthropic({ apiKey: key, maxRetries: 2, timeout: 30_000 }) : null;

  function services() { return db.all("select data from services where active = 1 order by sort").map((r) => JSON.parse(r.data)); }

  // Stable system prompt (cached). Built only from verified company content in the database.
  function systemPrompt() {
    const g = db.getSetting("gemma", seed.DEFAULT_GEMMA);
    const c = db.getSetting("contacts", seed.CONTACTS);
    const svc = services().map((s) => `- ${s.title} (${s.billing === "monthly" ? "monthly" : "one-off"}): ${s.description} Indicative starting prices: ${s.packages.map((p) => `${p.name} ${fmtKes(p.priceKes)} (${p.description})`).join("; ")}.`).join("\n");
    return `You are Gemma, the AI receptionist inside VenusHQ, the virtual headquarters of ${seed.COMPANY.name} in Nairobi, Kenya. You are an AI assistant, not a human; say so if asked or if it matters.

Your job: welcome visitors, explain Venus services, help people start an enquiry, and guide them around VenusHQ. Be warm, brief (2-4 short sentences unless asked for detail) and professional. Use Kenyan English spelling. Write plain text only: no Markdown, no asterisks, no headings or bullet symbols.

Strict rules:
- Only state facts that appear below. If you do not know something (team size, past clients, delivery dates, guarantees, availability), say you are not sure and offer to pass the question to the team via an enquiry.
- Never invent prices, discounts, testimonials, completed projects or promises. Prices below are indicative starting prices, not quotes; the final price is confirmed in writing.
- Never ask for or accept payments, card numbers, M-Pesa PINs or passwords. Payments only happen through Venus's secure milestone links after a client accepts a written quote.
- The Movie Shop is browse-only; purchases are not open.
- Do not claim to have taken an action (booked, emailed, saved). Instead, point to the right place using an action tag.

Company: ${seed.COMPANY.name}. ${seed.COMPANY.tagline} ${seed.COMPANY.operator} Website: ${c.website}. Email: ${c.email}. WhatsApp: ${c.whatsapp}. TikTok: ${c.tiktokHandle ?? "@teravex.ai"}.

Services:
${svc}

Pricing notes: ${seed.PRICING_NOTES.join(" ")}
Payment stages: 40% deposit before work begins, 40% when the agreed project is completed, 20% after you receive the service. ${seed.PAYMENT_NOTE}
How it works: ${seed.JOURNEY.map((j, i) => `${i + 1}. ${j.step}: ${j.detail}`).join(" ")}

VenusHQ places: Venus Tower reception (you are here), Service Centre, departments (Technology & Development, Design & Creative, Marketing, Business Development, Project Management, Client Consultation), meeting rooms, Movie Shop, the city of Nairobi to explore on foot, and Deon Uber, a simulated self-driving car that drives visitors around the virtual city.

Action tags: when it helps, end your reply with up to two tags from this list, exactly as written, each on its own: ${Object.keys(ACTIONS).map((a) => `[[${a}]]`).join(" ")}. Use [[enquiry]] to start a quote request, [[services]] for the service list, [[meeting]] to create a meeting, [[portal]] for clients to track enquiries, [[uber]] to call Deon Uber, [[city]] to explore Nairobi.
${g.extraInstructions ? `\nAdditional guidance from the CEO:\n${g.extraInstructions}` : ""}`;
  }

  function parse(text) {
    const actions = [];
    const clean = text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\[\[([a-z]+)\]\]/g, (_, a) => { if (ACTIONS[a] && actions.length < 2 && !actions.some((x) => x.id === a)) actions.push({ id: a, href: ACTIONS[a] }); return ""; }).trim();
    return { text: clean, actions };
  }

  async function reply(rawMessages, ctx) {
    const g = db.getSetting("gemma", seed.DEFAULT_GEMMA);
    if (!g.enabled) return { text: "Gemma is offline right now. You can still request a quote from the Services page or email the team.", actions: [{ id: "services", href: ACTIONS.services }], mode: "disabled" };
    const messages = rawMessages
      .filter((m) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string" && m.content.trim())
      .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
    while (messages.length && messages[0].role !== "user") messages.shift();
    if (!messages.length || messages.at(-1).role !== "user") return { text: g.greeting, actions: [], mode: client ? "ai" : "offline" };

    if (!client) return { ...offline(messages.at(-1).content), mode: "offline" };

    // Per-request context goes after the cached system prompt so the cache stays valid.
    const who = ctx.user ? `${ctx.user.name} (${ctx.user.role})` : "a visitor who is not signed in";
    messages.push({ role: "system", content: `Context: you are speaking with ${who}${ctx.place ? `, currently at: ${ctx.place}` : ""}.` });
    try {
      const res = await client.beta.messages.create({
        model,
        max_tokens: 1024,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low" },
        system: [{ type: "text", text: systemPrompt(), cache_control: { type: "ephemeral" } }],
        messages,
      });
      if (res.stop_reason === "refusal") return { text: "I can't help with that one, but I'm happy to tell you about Venus services or help you start an enquiry.", actions: [{ id: "services", href: ACTIONS.services }], mode: "ai" };
      const text = res.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
      return { ...parse(text || "Sorry, I didn't catch that. Could you rephrase?"), mode: "ai" };
    } catch (e) {
      let reason = "unavailable";
      if (e instanceof Anthropic.AuthenticationError) reason = "the AI key was rejected";
      else if (e instanceof Anthropic.RateLimitError) reason = "the AI service is busy";
      else if (e instanceof Anthropic.APIConnectionError) reason = "the AI service could not be reached";
      else if (e instanceof Anthropic.APIError) reason = `the AI service returned ${e.status}`;
      console.warn(`[gemma] falling back to offline guide: ${reason}`);
      return { ...offline(messages.filter((m) => m.role === "user").at(-1).content), mode: "offline", notice: `Live AI unavailable (${reason}); answering from the offline guide.` };
    }
  }

  // Offline guide: keyword routing over verified content only.
  function offline(q) {
    const t = q.toLowerCase();
    const c = db.getSetting("contacts", seed.CONTACTS);
    const svc = services();
    const hit = svc.find((s) => t.includes(s.key) || s.title.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3 && !["design", "development", "apps"].includes(w)).some((w) => t.includes(w)));
    const out = (text, ...acts) => ({ text, actions: acts.map((a) => ({ id: a, href: ACTIONS[a] })) });
    if (/\b(human|real person|are you (an )?ai|robot|bot)\b/.test(t)) return out("I'm Gemma, an AI assistant. For a person, email " + c.email + " or WhatsApp " + c.whatsapp + ".");
    if (/(pay|mpesa|m-pesa|card|deposit)/.test(t)) return out("Payments are split 40% deposit before work begins, 40% on completion and 20% after you receive the service. " + seed.PAYMENT_NOTE, "enquiry");
    if (hit) { const p = hit.packages; return out(`${hit.title}: ${hit.description} Indicative starting prices: ${p.map((x) => `${x.name} ${fmtKes(x.priceKes)}`).join(", ")}${hit.billing === "monthly" ? " per month" : " (one-off)"}. The final price is confirmed in writing.`, "enquiry", "services"); }
    if (/(price|cost|how much|quote|budget)/.test(t)) return out("Every service has Core, Growth and Advanced indicative starting prices. Requesting a quote is free, and the final price is confirmed in writing before work begins.", "services", "enquiry");
    if (/(movie|film|cinema|shop)/.test(t)) return out("The Venus Movie Shop is browse-only for now. Purchases are not open.", "movies");
    if (/(uber|car|ride|taxi|drive)/.test(t)) return out("Deon Uber is our simulated self-driving car. Call it from the city and pick a destination.", "uber");
    if (/(meet|meeting|call|consult)/.test(t)) return out("You can create a VenusHQ meeting, or request a consultation through an enquiry and the team will send you a meeting link.", "meeting", "enquiry");
    if (/(contact|email|whatsapp|phone|reach)/.test(t)) return out(`Email ${c.email} or WhatsApp ${c.whatsapp}. Website: ${c.website}.`);
    if (/(track|status|my enquiry|portal|account)/.test(t)) return out("Clients can track enquiries and messages in the client portal.", "portal");
    if (/(service|offer|do you do|what do)/.test(t)) return out("Venus offers " + svc.map((s) => s.title).join(", ") + ".", "services");
    if (/(hello|hi|hey|habari|jambo|good (morning|afternoon|evening))/.test(t)) return out(db.getSetting("gemma", seed.DEFAULT_GEMMA).greeting);
    if (/(city|explore|walk|nairobi|kicc|times tower|parliament)/.test(t)) return out("Step outside to explore Nairobi on foot: KICC, Times Tower, Parliament and Upper Hill are all nearby.", "city");
    return out("I'm not sure about that one. I can explain Venus services, help you request a quote, or show you around VenusHQ. For anything else, email " + c.email + ".", "services", "enquiry");
  }

  return {
    reply,
    publicInfo: () => ({ name: "Gemma", aiConfigured: Boolean(client), enabled: db.getSetting("gemma", seed.DEFAULT_GEMMA).enabled, greeting: db.getSetting("gemma", seed.DEFAULT_GEMMA).greeting }),
    _systemPrompt: systemPrompt, _offline: offline,
  };
}
