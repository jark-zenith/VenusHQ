// Verified Venus Digital Solutions content used to seed the local database.
// Source: https://venuswork.co.ke/pages/digital-solutions and /pages/project-catalog (read 2026-12-17).
// Wording is quoted from the public site. Prices are the site's published indicative starting prices.
// The CEO can edit all of this in the Control Centre; edits stay in the local database only.

export const COMPANY = {
  name: "Venus Digital Solutions",
  tagline: "Digital solutions for businesses across Kenya.",
  operator: "Operated by an individual sole proprietor.",
  website: "https://venuswork.co.ke",
  location: "Nairobi, Kenya",
};

export const CONTACTS = {
  email: "jarkpruden@gmail.com",
  whatsapp: "+254 180 574 470",
  whatsappLink: "https://wa.me/254180574470",
  website: "https://venuswork.co.ke",
  tiktok: "https://www.tiktok.com/@teravex.ai",
  tiktokHandle: "@teravex.ai",
};

export const PRICING_NOTES = [
  "Core, Growth and Advanced are indicative scope levels, not fixed quotes.",
  "Except Digital Marketing & SEO, prices are one-off project starting prices. Digital Marketing & SEO prices are monthly service starting prices.",
  "Hosting, domains, paid advertising, third-party subscriptions, usage fees and payment-provider charges are separate unless your quote says otherwise.",
  "We confirm the deliverables, timeline and final price in writing before work begins.",
  "Requesting a quote is free.",
];

export const PAYMENT_STAGES = [
  { pct: 40, when: "Deposit before work begins" },
  { pct: 40, when: "When the agreed project is completed" },
  { pct: 20, when: "After you receive the service" },
];
export const PAYMENT_NOTE = "Do not send payment before accepting the quote. Venus sends a secure payment link for each milestone.";

export const JOURNEY = [
  { step: "Request a quote", detail: "Tell us what you need using the enquiry form. Requesting a quote is free." },
  { step: "Quote and timeline", detail: "Venus replies by email with the deliverables, timeline and final price in writing." },
  { step: "Build", detail: "Work starts after you accept the quote and pay the 40% deposit." },
  { step: "Launch and handover", detail: "Your project is delivered, launched and handed over." },
];

const P = (core, coreD, growth, growthD, adv, advD) => [
  { name: "Core", priceKes: core, description: coreD },
  { name: "Growth", priceKes: growth, description: growthD },
  { name: "Advanced", priceKes: adv, description: advD },
];

export const SERVICES = [
  { key: "web", title: "Website design & development", icon: "◰", billing: "one_time", department: "Technology & Development",
    description: "Fast, mobile-friendly business and personal websites, from landing pages to full company sites.",
    packages: P(45000, "Focused landing page", 120000, "Multi-page business site", 250000, "Custom, feature-rich site") },
  { key: "webapps", title: "Web apps & dashboards", icon: "▦", billing: "one_time", department: "Technology & Development",
    description: "Custom systems, portals and admin dashboards connected to your data.",
    packages: P(150000, "Focused portal or dashboard", 400000, "Multi-workflow web app", 900000, "Complex connected system") },
  { key: "mobile", title: "Mobile apps (Android/iOS)", icon: "▯", billing: "one_time", department: "Technology & Development",
    description: "Android and iOS apps for your customers or your team.",
    packages: P(250000, "Simple app experience", 650000, "Accounts and integrations", 1500000, "Complex app ecosystem") },
  { key: "ecommerce", title: "E-commerce & payments", icon: "◫", billing: "one_time", department: "Technology & Development",
    description: "Online shops with M-Pesa and card payments built in.",
    packages: P(120000, "Essential online store", 300000, "Store with richer workflows", 650000, "Custom commerce experience") },
  { key: "uiux", title: "UI/UX design", icon: "◎", billing: "one_time", department: "Design & Creative",
    description: "Clear, modern interfaces designed around your users.",
    packages: P(40000, "Focused page or flow", 120000, "Multi-screen experience", 250000, "Full product design system") },
  { key: "branding", title: "Branding & logos", icon: "✦", billing: "one_time", department: "Design & Creative",
    description: "Logos, colour palettes and brand guides that look professional everywhere.",
    packages: P(25000, "Logo direction", 60000, "Logo and visual identity", 120000, "Extended brand guidelines") },
  { key: "ai", title: "AI chatbots & automation", icon: "◇", billing: "one_time", department: "Technology & Development",
    description: "Smart assistants and workflow automation that save your team time.",
    packages: P(80000, "Focused chatbot or workflow", 200000, "Connected business automation", 500000, "Multi-system AI solution") },
  { key: "marketing", title: "Digital marketing & SEO", icon: "↗", billing: "monthly", department: "Marketing",
    description: "Search optimisation, content and social campaigns that bring in customers.",
    packages: P(35000, "Focused channel support", 75000, "Ongoing multi-activity plan", 150000, "Broader growth programme") },
  { key: "cloud", title: "Cloud & DevOps", icon: "☁", billing: "one_time", department: "Technology & Development",
    description: "Reliable hosting, deployment pipelines, backups and monitoring.",
    packages: P(50000, "Initial setup and launch", 150000, "Automated delivery and backups", 350000, "Resilient multi-service setup") },
  { key: "security", title: "Cybersecurity", icon: "⛨", billing: "one_time", department: "Technology & Development",
    description: "Security reviews and hardening for your websites, apps and networks.",
    packages: P(60000, "Focused security review", 180000, "Review and hardening plan", 450000, "Broader systems assessment") },
  { key: "it", title: "Networking & IT support", icon: "⌁", billing: "one_time", department: "Technology & Development",
    description: "Office networks, setup and ongoing technical support.",
    packages: P(25000, "Focused setup or support", 80000, "Broader office setup", 180000, "Multi-area IT engagement") },
];

export const DEFAULT_THEME = {
  name: "Venus Signature",
  blue: "#1f6fff", red: "#e0263a", silver: "#c3cad4", white: "#f6f8fb",
  ink: "#070b14", accent: "blue",
};

export const DEFAULT_BILLBOARDS = [
  { kind: "services", title: "VENUS DIGITAL SOLUTIONS", body: "Websites · Apps · AI · Cloud · Security", url: "/services", sort: 0 },
  { kind: "website", title: "VISIT VENUSWORK.CO.KE", body: "Digital solutions for businesses across Kenya.", url: "https://venuswork.co.ke", sort: 1 },
  { kind: "social", title: "FOLLOW @TERAVEX.AI", body: "On TikTok", url: "https://www.tiktok.com/@teravex.ai", sort: 2 },
  { kind: "announcement", title: "VENUSHQ IS OPEN", body: "Walk in, meet Gemma at reception.", url: "/reception", sort: 3 },
];

export const DEFAULT_GEMMA = {
  enabled: true,
  greeting: "Hello, I'm Gemma, the AI receptionist at Venus Tower. I can explain our services, help you start an enquiry, or show you around.",
  extraInstructions: "",
};

// Points of interest in city coordinates (metres; x = east, z = south of the CBD origin).
// The Venus Tower site centre is (-645.5, 586); landmark positions come from public/city/nairobi.json.
export const DEFAULT_LOCATIONS = [
  { id: "venus-entrance", name: "Venus Tower entrance", kind: "entrance", x: -645, z: 640, description: "Walk in to reception and meet Gemma." },
  { id: "service-centre", name: "Venus Service Centre", kind: "shop", x: -600, z: 650, description: "Browse every Venus service and request a quote." },
  { id: "movie-shop", name: "Venus Movie Shop", kind: "shop", x: -690, z: 650, description: "Browse the movie catalogue (browse only)." },
  { id: "billboard", name: "Venus billboard", kind: "billboard", x: -700, z: 660, description: "Services, website, announcements and @teravex.ai." },
  { id: "kicc", name: "KICC", kind: "landmark", x: 365, z: -209, description: "Kenyatta International Convention Centre." },
  { id: "times-tower", name: "Times Tower", kind: "landmark", x: 435, z: 2, description: "One of Nairobi's tallest towers." },
  { id: "cbk-pension", name: "CBK Pension Towers", kind: "landmark", x: 347, z: -17, description: "Twin towers beside Times Tower." },
  { id: "parliament", name: "Parliament Buildings", kind: "landmark", x: 0, z: -66, description: "Kenya's Parliament with its clock tower." },
  { id: "britam", name: "Britam Tower", kind: "landmark", x: -759, z: 1051, description: "Upper Hill's tallest tower." },
];
