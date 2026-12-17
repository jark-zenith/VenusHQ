import { useState } from "react";
import { Page, Breadcrumb } from "../components/Shell";
import { Link } from "../lib/router";
import { clearHistory, getHistory } from "../lib/prefs";
import { roomById } from "../data/rooms";
import { meetingUrl } from "../config";
import { CopyButton } from "../components/Invitation";

export default function MyMeetingsPage() {
  const [items, setItems] = useState(getHistory);
  return (
    <Page>
      <Breadcrumb items={[{ label: "Reception", to: "/reception" }, { label: "My meetings" }]} />
      <p className="eyebrow">On this device</p>
      <h1 className="display mt-2 text-3xl">My meetings</h1>
      <p className="mt-2 text-mist">Meetings you've hosted or joined from this browser. VenusHQ doesn't need an account; this history stays on your device.</p>
      {items.length === 0 ? (
        <div className="panel mt-8 p-6 text-center"><p className="text-mist">No meetings yet.</p><Link to="/meetings/new" className="btn-primary mt-4">Host your first meeting</Link></div>
      ) : (
        <>
          <ul className="mt-8 space-y-2">
            {items.map((h) => (
              <li key={h.code + h.role} className="panel flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{h.title}</p>
                  <p className="text-xs text-mist">{roomById(h.roomId)?.name ?? h.roomId} · {h.role === "host" ? "Hosted" : "Joined"} {new Date(h.at).toLocaleString()} · <code>{h.code}</code></p>
                </div>
                <CopyButton text={meetingUrl(h.code)} label="Copy link" />
                <Link to={`/meeting/${h.code}`} className="btn-primary !py-1.5 text-xs">Open</Link>
              </li>
            ))}
          </ul>
          <button className="mt-6 text-xs text-mist underline" onClick={() => { clearHistory(); setItems([]); }}>Clear history on this device</button>
        </>
      )}
    </Page>
  );
}
