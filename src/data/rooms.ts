/**
 * Room catalogue. Every room is generated in 3D from a reusable template + style, so new rooms
 * are added here (configuration) rather than by writing new 3D code.
 */
export type RoomTemplate = "oval" | "rect" | "round" | "u-shape" | "classroom" | "theatre" | "studio" | "lounge" | "interview" | "war-room";
export type RoomStyle = "glass" | "wood" | "tech" | "minimal" | "warm" | "theatre";

export interface RoomDef {
  id: string;
  name: string;
  floor: number;
  template: RoomTemplate;
  style: RoomStyle;
  capacity: number;
  /** Interior dimensions in metres (width x depth x height). */
  size: [number, number, number];
  tagline: string;
  features: string[];
  /** Who may enter. The server enforces data access; this gates the 3D space in the UI. Default public. */
  access?: "public" | "client" | "employee" | "ceo";
  /** Department offices only. */
  department?: string;
  kind?: "meeting" | "office" | "announcements";
}

export const ROOMS: RoomDef[] = [
  { id: "executive-boardroom", name: "Executive Boardroom", floor: 48, template: "oval", style: "wood", capacity: 14, size: [14, 10, 3.6], tagline: "Walnut, brass and a skyline view for decisions that matter.", features: ["Oval walnut table", "Twin 4K displays", "City-view glazing"] },
  { id: "glass-boardroom", name: "Modern Glass Boardroom", floor: 48, template: "rect", style: "glass", capacity: 12, size: [13, 8, 3.4], tagline: "A transparent, light-filled boardroom wrapped in glass.", features: ["Glass-walled", "Long rectangular table", "Ceiling light line"] },
  { id: "private-consultation", name: "Private Consultation Suite", floor: 48, template: "lounge", style: "warm", capacity: 4, size: [7, 6, 3.2], tagline: "Quiet, private and comfortable for one-to-one conversations.", features: ["Lounge seating", "Acoustic panels", "Wall display"] },
  { id: "innovation-room", name: "Innovation Room", floor: 24, template: "round", style: "tech", capacity: 8, size: [9, 9, 3.4], tagline: "A round table for open, equal ideation.", features: ["Round table", "Ideas wall", "Cool task lighting"] },
  { id: "tech-collab", name: "Technology Collaboration Room", floor: 24, template: "u-shape", style: "tech", capacity: 12, size: [12, 10, 3.4], tagline: "U-shaped layout built around a large shared display.", features: ["U-shape tables", "Video wall", "Engineering sessions"] },
  { id: "strategy-room", name: "Strategy Room", floor: 24, template: "rect", style: "warm", capacity: 10, size: [11, 8, 3.3], tagline: "Warm timber and focused lighting for long-range planning.", features: ["Timber slats", "Rectangular table", "Strategy board"] },
  { id: "war-room", name: "Project War Room", floor: 24, template: "war-room", style: "tech", capacity: 10, size: [12, 9, 3.4], tagline: "Status walls on every side for delivery-critical work.", features: ["Wall-to-wall screens", "Central table", "Live status boards"] },
  { id: "conference-room", name: "Conference Room", floor: 18, template: "rect", style: "minimal", capacity: 16, size: [15, 9, 3.4], tagline: "Clean, flexible and ready for the weekly meeting.", features: ["16 seats", "Main display", "Neutral palette"] },
  { id: "training-room", name: "Training Room", floor: 18, template: "classroom", style: "minimal", capacity: 24, size: [15, 13, 3.6], tagline: "Desk rows facing the presenter for workshops and onboarding.", features: ["Classroom rows", "Presenter lectern", "Large display"] },
  { id: "client-consultation", name: "Client Consultation Room", floor: 18, template: "round", style: "warm", capacity: 6, size: [8, 7, 3.2], tagline: "A welcoming space to meet clients and plan their project.", features: ["Round table", "Soft lighting", "Presentation display"] },
  { id: "interview-room", name: "Interview Room", floor: 18, template: "interview", style: "minimal", capacity: 4, size: [7, 6, 3.2], tagline: "Calm and neutral for interviews and assessments.", features: ["Panel table", "Candidate seat", "Quiet acoustics"] },
  { id: "creative-studio", name: "Creative Collaboration Studio", floor: 8, template: "studio", style: "warm", capacity: 12, size: [14, 11, 3.8], tagline: "Pods, lounge seating and pin-up walls for creative work.", features: ["Workshop pods", "Pin-up wall", "Lounge zone"] },
  { id: "private-discussion", name: "Private Discussion Room", floor: 8, template: "lounge", style: "minimal", capacity: 4, size: [6, 6, 3.1], tagline: "A small, closed room for focused conversations.", features: ["Sofas", "Wall display", "Privacy glass"] },
  { id: "presentation-hall", name: "Presentation Hall", floor: 32, template: "theatre", style: "theatre", capacity: 60, size: [20, 18, 6], tagline: "Tiered seating and a cinema-scale screen.", features: ["Tiered seating", "Stage", "Cinema screen"] },
  { id: "virtual-auditorium", name: "Virtual Auditorium", floor: 32, template: "theatre", style: "tech", capacity: 120, size: [28, 24, 8], tagline: "Venus's largest venue for launches and town halls.", features: ["120 seats", "Stage lighting", "Panoramic screen"] },
  { id: "conference-hall", name: "Large Conference Hall", floor: 32, template: "classroom", style: "glass", capacity: 48, size: [24, 18, 5], tagline: "A large, bright hall for conferences and panels.", features: ["Rows of desks", "Panel stage", "Dual screens"] },
];

/** Department offices and executive spaces added in the Master Vision upgrade. */
export const DEPARTMENT_ROOMS: RoomDef[] = [
  { id: "ceo-office", name: "CEO Office", floor: 50, template: "lounge", style: "wood", capacity: 6, size: [12, 9, 3.8], tagline: "The founder's office at the top of Venus Tower, with the whole city below.", features: ["Private office", "Skyline glazing", "Lounge meeting corner"], access: "ceo", department: "Executive", kind: "office" },
  { id: "tech-dev", name: "Technology & Development", floor: 44, template: "studio", style: "tech", capacity: 16, size: [16, 12, 3.6], tagline: "Where Venus websites, apps, AI, cloud and security work is built.", features: ["Engineering pods", "Build status wall", "Pairing stations"], access: "employee", department: "Technology & Development", kind: "office" },
  { id: "design-creative", name: "Design & Creative", floor: 40, template: "studio", style: "warm", capacity: 12, size: [14, 11, 3.8], tagline: "UI/UX, branding and visual identity work.", features: ["Pin-up walls", "Review screen", "Material library"], access: "employee", department: "Design & Creative", kind: "office" },
  { id: "marketing", name: "Marketing", floor: 36, template: "u-shape", style: "glass", capacity: 10, size: [12, 10, 3.4], tagline: "SEO, content and campaign planning.", features: ["Campaign wall", "Content calendar", "Analytics display"], access: "employee", department: "Marketing", kind: "office" },
  { id: "business-dev", name: "Business Development", floor: 36, template: "rect", style: "minimal", capacity: 10, size: [11, 8, 3.3], tagline: "Partnerships, proposals and new client conversations.", features: ["Proposal desk", "Pipeline board", "Call booths"], access: "employee", department: "Business Development", kind: "office" },
  { id: "project-management", name: "Project Management Office", floor: 28, template: "war-room", style: "tech", capacity: 10, size: [12, 9, 3.4], tagline: "Timelines, milestones and delivery tracking for every client project.", features: ["Milestone walls", "Delivery board", "Stand-up table"], access: "employee", department: "Project Management", kind: "office" },
  { id: "announcements", name: "Announcements Hall", floor: 1, template: "theatre", style: "glass", capacity: 40, size: [18, 14, 5], tagline: "Company news and notices on the big screen, open to every visitor.", features: ["Live announcements screen", "Tiered seating", "Open to all"], access: "public", kind: "announcements" },
];

export const ALL_ROOMS: RoomDef[] = [...ROOMS, ...DEPARTMENT_ROOMS];
export const roomById = (id: string) => ALL_ROOMS.find((r) => r.id === id);

export interface FloorDef { level: number; name: string; summary: string; spaces: string[]; }

export const FLOORS: FloorDef[] = [
  { level: 50, name: "CEO Suite", summary: "The founder's private office. By appointment only.", spaces: ["CEO office", "Private terrace"] },
  { level: 48, name: "Executive Floor", summary: "Executive offices, boardrooms and private consultation.", spaces: ["Executive offices", "Executive lounge", "Private meeting rooms"] },
  { level: 44, name: "Technology & Development", summary: "Engineering for websites, apps, AI, cloud and security. Team members only.", spaces: ["Engineering pods", "Server lab"] },
  { level: 40, name: "Design & Creative", summary: "UI/UX, branding and creative production. Team members only.", spaces: ["Design studio", "Review room"] },
  { level: 36, name: "Marketing & Business Development", summary: "Growth, campaigns, proposals and partnerships. Team members only.", spaces: ["Campaign room", "Call booths"] },
  { level: 32, name: "Events Level", summary: "Presentation hall, auditorium and conference hall.", spaces: ["Pre-function foyer", "Green room"] },
  { level: 28, name: "Project Management", summary: "Milestones and delivery for every client project. Team members only.", spaces: ["PMO", "Stand-up area"] },
  { level: 24, name: "Meeting Floor — Innovation", summary: "Innovation, technology and strategy rooms.", spaces: ["Breakout lounge", "Digital noticeboard"] },
  { level: 18, name: "Meeting Floor — Conference", summary: "Conference, training, client and interview rooms.", spaces: ["Waiting area", "Coffee point"] },
  { level: 8, name: "Collaboration Commons", summary: "Shared lounges, creative studio and quiet rooms.", spaces: ["Shared lounge", "Informal discussion booths", "Digital noticeboards"] },
  { level: 2, name: "Venus Service Centre", summary: "Explore Venus Digital Solutions services.", spaces: ["Service displays", "Consultation desks"] },
  { level: 1, name: "Announcements Hall", summary: "Company news on the big screen. Open to all visitors.", spaces: ["Announcements screen", "Seating"] },
  { level: 0, name: "Reception & Lobby", summary: "Welcome, visitor information and building directory.", spaces: ["Reception desk", "Waiting lounge", "Lift lobby"] },
];

export const floorLabel = (level: number) => (level === 0 ? "G" : `L${level}`);
