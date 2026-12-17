import { lazy, Suspense, useEffect } from "react";
import { useLocation } from "./lib/router";

const HomePage = lazy(() => import("./pages/HomePage"));
const ReceptionPage = lazy(() => import("./pages/ReceptionPage"));
const DirectoryPage = lazy(() => import("./pages/DirectoryPage"));
const RoomPage = lazy(() => import("./pages/RoomPage"));
const ServicesPage = lazy(() => import("./pages/ServicesPage"));
const CreateMeetingPage = lazy(() => import("./pages/CreateMeetingPage"));
const JoinPage = lazy(() => import("./pages/JoinPage"));
const MeetingPage = lazy(() => import("./pages/MeetingPage"));
const MyMeetingsPage = lazy(() => import("./pages/MyMeetingsPage"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const AccountPage = lazy(() => import("./pages/AccountPage"));
const PortalPage = lazy(() => import("./pages/PortalPage"));
const WorkspacePage = lazy(() => import("./pages/WorkspacePage"));
const AdminPage = lazy(() => import("./pages/AdminPage"));
const MoviesPage = lazy(() => import("./pages/MoviesPage"));

const TITLES: [RegExp, string][] = [
  [/^\/$/, "VenusHQ — Visit Venus Digital Solutions"], [/^\/reception/, "Reception · VenusHQ"], [/^\/directory/, "Directory · VenusHQ"],
  [/^\/rooms\//, "Room · VenusHQ"], [/^\/services/, "Service centre · VenusHQ"], [/^\/meetings\/new/, "Host a meeting · VenusHQ"],
  [/^\/join/, "Join a meeting · VenusHQ"], [/^\/meeting\//, "Meeting · VenusHQ"], [/^\/meetings/, "My meetings · VenusHQ"],
  [/^\/login/, "Sign in · VenusHQ"], [/^\/account/, "Account · VenusHQ"], [/^\/portal/, "Client portal · VenusHQ"], [/^\/workspace/, "Workspace · VenusHQ"],
  [/^\/admin/, "CEO Control Centre · VenusHQ"], [/^\/movies/, "Movie Shop · VenusHQ"],
];

function route(path: string) {
  let m: RegExpMatchArray | null;
  if (path === "/") return <HomePage />;
  if (path === "/reception") return <ReceptionPage />;
  if (path === "/directory") return <DirectoryPage />;
  if ((m = path.match(/^\/rooms\/([a-z0-9-]+)\/?$/))) return <RoomPage id={m[1]} />;
  if (path === "/services") return <ServicesPage />;
  if ((m = path.match(/^\/services\/([a-z0-9-]+)\/?$/))) return <ServicesPage serviceKey={m[1]} />;
  if (path === "/login") return <LoginPage />;
  if (path === "/account") return <AccountPage />;
  if (path === "/portal") return <PortalPage />;
  if (path === "/workspace") return <WorkspacePage />;
  if (path === "/admin") return <AdminPage />;
  if (path === "/movies") return <MoviesPage />;
  if (path === "/meetings/new") return <CreateMeetingPage />;
  if (path === "/meetings") return <MyMeetingsPage />;
  if (path === "/join") return <JoinPage />;
  if ((m = path.match(/^\/meeting\/([a-z]{3}-[a-z]{4}-[a-z]{3})\/?$/i))) return <MeetingPage key={m[1]} code={m[1].toLowerCase()} />;
  return <NotFoundPage />;
}

export default function App() {
  const { path } = useLocation();
  useEffect(() => { document.title = TITLES.find(([re]) => re.test(path))?.[1] ?? "VenusHQ"; }, [path]);
  return (
    <Suspense fallback={<div className="grid h-full place-items-center text-sm text-mist"><span className="display tracking-[0.3em]">VENUS<span className="text-brand">HQ</span></span></div>}>
      {route(path)}
    </Suspense>
  );
}
