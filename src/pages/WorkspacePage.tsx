import { useEffect, useState } from "react";
import { Page, Breadcrumb } from "../components/Shell";
import { RequireRole } from "../components/RequireRole";
import { EnquiryManager } from "../components/EnquiryManager";
import { Link } from "../lib/router";
import { get, patch, when, type Announcement, type Enquiry, type User, type Persona } from "../lib/platform";
import { DEPARTMENT_ROOMS } from "../data/rooms";

interface Workspace {
  me: User;
  assignments: { id: string; title: string; detail: string; status: string; due: string | null; createdAt: number }[];
  announcements: Announcement[];
  colleagues: { id: string; name: string; role: string; department: string | null; title: string | null; persona: Persona }[];
  enquiries: Enquiry[];
}

export default function WorkspacePage() {
  return <RequireRole role="employee">{(u) => <WorkspaceView user={u} />}</RequireRole>;
}

function WorkspaceView({ user }: { user: User }) {
  const [w, setW] = useState<Workspace | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { get<Workspace>("/api/staff/workspace").then(setW).catch((e) => setErr(e.message)); }, []);
  const dept = DEPARTMENT_ROOMS.find((r) => r.department === user.department);
  const setStatus = async (id: string, status: string) => {
    await patch(`/api/staff/assignments/${id}`, { status });
    setW((x) => x && { ...x, assignments: x.assignments.map((a) => (a.id === id ? { ...a, status } : a)) });
  };

  return (
    <Page wide>
      <Breadcrumb items={[{ label: "Venus Tower", to: "/reception" }, { label: "My workspace" }]} />
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex-1">
          <p className="eyebrow">{user.department ?? "Venus team"}{user.title ? ` · ${user.title}` : ""}</p>
          <h1 className="display mt-2 text-3xl">Good to see you, {user.name.split(" ")[0]}</h1>
        </div>
        {dept && <Link to={`/rooms/${dept.id}`} className="btn-ghost">Go to {dept.name}</Link>}
        <Link to="/meetings/new" className="btn-primary">Start a meeting</Link>
      </div>
      {err && <p className="mt-4 text-sm text-danger">{err}</p>}
      {w && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-6">
            <section className="panel p-5">
              <h2 className="font-semibold">My assignments</h2>
              {w.assignments.length === 0 && <p className="mt-2 text-sm text-mist">No assignments yet.</p>}
              <ul className="mt-3 space-y-2">
                {w.assignments.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-line p-3">
                    <div className="flex-1"><p className={`font-medium ${a.status === "done" ? "line-through opacity-60" : ""}`}>{a.title}</p>{a.detail && <p className="text-xs text-mist">{a.detail}</p>}{a.due && <p className="text-xs text-mist">Due {a.due}</p>}</div>
                    <select className="field !w-auto !py-1 text-xs" value={a.status} onChange={(e) => setStatus(a.id, e.target.value)} aria-label="Assignment status">
                      <option value="open">Open</option><option value="in_progress">In progress</option><option value="done">Done</option>
                    </select>
                  </li>
                ))}
              </ul>
            </section>
            <section className="panel p-5">
              <h2 className="mb-3 font-semibold">{user.role === "ceo" ? "All enquiries" : "Enquiries assigned to me"}</h2>
              <EnquiryManager items={w.enquiries} isCeo={user.role === "ceo"} onChange={(n) => setW({ ...w, enquiries: w.enquiries.map((e) => (e.id === n.id ? n : e)) })} />
            </section>
          </div>
          <div className="space-y-6">
            <section className="panel p-5">
              <h2 className="font-semibold">Announcements</h2>
              <ul className="mt-3 space-y-3">
                {w.announcements.map((a) => <li key={a.id}><p className="text-sm font-medium">{a.pinned ? "📌 " : ""}{a.title} {a.audience === "staff" && <span className="ml-1 rounded bg-blue/20 px-1 text-[10px] text-blue">staff</span>}</p><p className="whitespace-pre-wrap text-xs text-mist">{a.body}</p><p className="text-[10px] text-mist">{when(a.createdAt)}</p></li>)}
                {!w.announcements.length && <li className="text-sm text-mist">Nothing posted yet.</li>}
              </ul>
            </section>
            <section className="panel p-5">
              <h2 className="font-semibold">Colleagues</h2>
              <ul className="mt-3 space-y-2">
                {w.colleagues.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 text-sm">
                    <span className="grid h-8 w-8 place-items-center rounded-full text-xs font-semibold text-white" style={{ background: c.persona.accent }}>{c.name[0]}</span>
                    <span className="flex-1"><span className="font-medium">{c.name}</span>{c.role === "ceo" && <span className="ml-1 rounded bg-red px-1 text-[9px] font-bold text-white">CEO</span>}<br /><span className="text-xs text-mist">{[c.department, c.title].filter(Boolean).join(" · ")}</span></span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      )}
    </Page>
  );
}
