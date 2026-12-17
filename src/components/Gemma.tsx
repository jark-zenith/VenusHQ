import { useEffect, useRef, useState } from "react";
import { navigate } from "../lib/router";
import { post, useSite, type GemmaReply } from "../lib/platform";

type Msg = { role: "user" | "assistant"; content: string; actions?: GemmaReply["actions"]; mode?: GemmaReply["mode"]; notice?: string };
const KEY = "venushq.gemma";
const ACTION_LABEL: Record<string, string> = { services: "View services", reception: "Go to reception", directory: "Open directory", movies: "Movie Shop", enquiry: "Request a quote", meeting: "Create a meeting", join: "Join a meeting", portal: "Client portal", login: "Sign in", city: "Explore Nairobi", uber: "Call Deon Uber", account: "My account" };

function load(): Msg[] { try { return JSON.parse(sessionStorage.getItem(KEY) || "[]"); } catch { return []; } }

export function GemmaAvatar({ size = 40 }: { size?: number }) {
  return (
    <span className="relative inline-grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-blue to-[#0b2a6b] text-white shadow-[0_0_0_2px_var(--vhq-silver)]" style={{ width: size, height: size }} aria-hidden>
      <span className="display font-semibold" style={{ fontSize: size * 0.42 }}>G</span>
      <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-ink bg-signal" />
    </span>
  );
}

/** Chat with Gemma. `place` tells Gemma where the visitor is (reception, city, …). */
export function GemmaChat({ place, compact = false, onClose }: { place: string; compact?: boolean; onClose?: () => void }) {
  const site = useSite();
  const [msgs, setMsgs] = useState<Msg[]>(load);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-30))); end.current?.scrollIntoView({ block: "end" }); }, [msgs]);

  const send = async (q: string) => {
    const content = q.trim(); if (!content || busy) return;
    const next = [...msgs, { role: "user" as const, content }];
    setMsgs(next); setText(""); setBusy(true);
    try {
      const r = await post<GemmaReply>("/api/gemma", { place, messages: next.map(({ role, content }) => ({ role, content })) });
      setMsgs([...next, { role: "assistant", content: r.text, actions: r.actions, mode: r.mode, notice: r.notice }]);
    } catch (e) {
      setMsgs([...next, { role: "assistant", content: (e as Error).message, mode: "offline" }]);
    } finally { setBusy(false); }
  };

  const greeting = site?.gemma.greeting ?? "Hello, I'm Gemma, the AI receptionist at Venus Tower.";
  const offline = site && !site.gemma.aiConfigured;
  const suggestions = ["What services do you offer?", "How much is a website?", "How do payments work?", "Call Deon Uber"];

  return (
    <div className={`flex h-full flex-col ${compact ? "" : "panel"}`}>
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <GemmaAvatar size={36} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Gemma <span className="ml-1 rounded bg-blue/20 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-blue">AI assistant</span></p>
          <p className="truncate text-[11px] text-mist">{offline ? "Offline guide · answers from verified Venus info" : "Virtual receptionist · Venus Tower"}</p>
        </div>
        {msgs.length > 0 && <button className="text-[11px] text-mist hover:text-paper" onClick={() => setMsgs([])}>Clear</button>}
        {onClose && <button className="btn-ghost !px-2 !py-1 text-xs" onClick={onClose} aria-label="Close Gemma">✕</button>}
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm" aria-live="polite">
        <Bubble role="assistant" content={greeting} />
        {msgs.map((m, i) => (
          <div key={i}>
            <Bubble role={m.role} content={m.content} />
            {m.notice && <p className="mt-1 text-[11px] text-mist">{m.notice}</p>}
            {m.role === "assistant" && m.mode === "offline" && !m.notice && offline && i === msgs.length - 1 && <p className="mt-1 text-[11px] text-mist">Offline guide (no AI key configured on the server).</p>}
            {m.actions && m.actions.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {m.actions.map((a) => <button key={a.id} className="chip hover:border-brand hover:text-paper" onClick={() => { onClose?.(); navigate(a.href); }}>{ACTION_LABEL[a.id] ?? a.id} →</button>)}
              </div>
            )}
          </div>
        ))}
        {busy && <p className="text-xs text-mist">Gemma is typing…</p>}
        {msgs.length === 0 && (
          <div className="flex flex-wrap gap-2 pt-1">{suggestions.map((s) => <button key={s} className="chip hover:border-brand hover:text-paper" onClick={() => send(s)}>{s}</button>)}</div>
        )}
        <div ref={end} />
      </div>
      <form className="flex gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <input className="field" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask Gemma…" maxLength={1000} aria-label="Message Gemma" />
        <button className="btn-primary" disabled={busy || !text.trim()}>Send</button>
      </form>
      <p className="px-3 pb-2 text-[10px] text-mist">Gemma is an AI and can make mistakes. Quotes and prices are confirmed in writing by the Venus team.</p>
    </div>
  );
}

function Bubble({ role, content }: { role: "user" | "assistant"; content: string }) {
  return role === "user"
    ? <p className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-blue px-3 py-2 text-white">{content}</p>
    : <p className="w-fit max-w-[90%] whitespace-pre-wrap rounded-2xl rounded-bl-sm bg-ink-3 px-3 py-2">{content}</p>;
}

/** Floating "Ask Gemma" button available across VenusHQ. */
export function GemmaLauncher({ place = "VenusHQ" }: { place?: string }) {
  const [open, setOpen] = useState(false);
  const site = useSite();
  if (site && !site.gemma.enabled) return null;
  return (
    <>
      {open && (
        <div className="fixed inset-x-2 bottom-20 z-50 h-[min(560px,70vh)] sm:inset-x-auto sm:right-4 sm:w-[380px]">
          <div className="h-full overflow-hidden rounded-2xl border border-line bg-ink-2 shadow-2xl"><GemmaChat place={place} compact onClose={() => setOpen(false)} /></div>
        </div>
      )}
      <button onClick={() => setOpen(!open)} className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-full border border-line bg-ink-2/95 py-1.5 pl-1.5 pr-4 text-sm shadow-xl backdrop-blur hover:border-brand" aria-expanded={open}>
        <GemmaAvatar size={32} /> {open ? "Close" : "Ask Gemma"}
      </button>
    </>
  );
}
