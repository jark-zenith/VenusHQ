/**
 * Venus Digital Solutions services as published on https://venuswork.co.ke (read 2026-12-17).
 * The server (/api/services) is the source of truth and the CEO can edit it; this list is the
 * offline fallback and feeds the 3D Service Centre displays.
 */
export interface ServiceArea { key: string; title: string; scope: string; icon: string; }

export const SERVICE_AREAS: ServiceArea[] = [
  { key: "web", title: "Website design & development", scope: "Fast, mobile-friendly business and personal websites, from landing pages to full company sites.", icon: "◰" },
  { key: "webapps", title: "Web apps & dashboards", scope: "Custom systems, portals and admin dashboards connected to your data.", icon: "▦" },
  { key: "mobile", title: "Mobile apps (Android/iOS)", scope: "Android and iOS apps for your customers or your team.", icon: "▯" },
  { key: "ecommerce", title: "E-commerce & payments", scope: "Online shops with M-Pesa and card payments built in.", icon: "◫" },
  { key: "uiux", title: "UI/UX design", scope: "Clear, modern interfaces designed around your users.", icon: "◎" },
  { key: "branding", title: "Branding & logos", scope: "Logos, colour palettes and brand guides that look professional everywhere.", icon: "✦" },
  { key: "ai", title: "AI chatbots & automation", scope: "Smart assistants and workflow automation that save your team time.", icon: "◇" },
  { key: "marketing", title: "Digital marketing & SEO", scope: "Search optimisation, content and social campaigns that bring in customers.", icon: "↗" },
  { key: "cloud", title: "Cloud & DevOps", scope: "Reliable hosting, deployment pipelines, backups and monitoring.", icon: "☁" },
  { key: "security", title: "Cybersecurity", scope: "Security reviews and hardening for your websites, apps and networks.", icon: "⛨" },
  { key: "it", title: "Networking & IT support", scope: "Office networks, setup and ongoing technical support.", icon: "⌁" },
];
