import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { useStage } from "../components/useStage";
import { Fallback3D } from "../components/Fallback3D";
import { TopBar } from "../components/Shell";
import { GemmaLauncher } from "../components/Gemma";
import { EnquiryForm } from "../components/EnquiryForm";
import { Link, navigate, useLocation } from "../lib/router";
import { SERVICE_AREAS } from "../data/services";
import { buildServiceCentre } from "../three/rooms/ServiceCentre";
import { createRig } from "../three/rig";
import { get, kes, useContacts, type ServicesPayload } from "../lib/platform";

export default function ServicesPage({ serviceKey }: { serviceKey?: string }) {
  const { hash } = useLocation();
  const contacts = useContacts();
  const [data, setData] = useState<ServicesPayload | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [enquire, setEnquire] = useState<{ pkg?: string } | null>(hash === "#enquire" ? {} : null);
  const sel = serviceKey ? SERVICE_AREAS.findIndex((s) => s.key === serviceKey) : -1;
  const api = useRef<{ select: (i: number | null) => void }>({ select() {} });

  useEffect(() => { get<ServicesPayload>("/api/services").then(setData).catch((e) => setLoadErr(e.message)); }, []);
  useEffect(() => { if (hash === "#enquire") setEnquire({}); }, [hash]);
  useEffect(() => { api.current.select(sel >= 0 ? sel : null); }, [sel]);

  const { ref, error } = useStage((stage) => {
    const sc = buildServiceCentre(SERVICE_AREAS, { shadows: stage.profile.shadows });
    stage.scene.add(sc.group); stage.scene.background = new THREE.Color("#070b14");
    stage.camera.near = 0.1; stage.camera.updateProjectionMatrix();
    const rig = createRig(stage.camera, stage.renderer.domElement, { maxDistance: 18 });
    stage.camera.position.set(0, 5, 14); rig.controls.target.copy(sc.home.look); rig.flyTo(sc.home, 1.6);
    api.current.select = (i) => { sc.select(i ?? -1); rig.flyTo(i === null ? sc.home : sc.viewFor(i)); };
    if (sel >= 0) api.current.select(sel);
    const ray = new THREE.Raycaster(), v = new THREE.Vector2();
    let down = { x: 0, y: 0 };
    const dom = stage.renderer.domElement;
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
    const onUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
      const r = dom.getBoundingClientRect(); v.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(v, stage.camera);
      const hit = ray.intersectObjects(sc.panels)[0];
      if (hit) navigate(`/services/${SERVICE_AREAS[hit.object.userData.index as number].key}`);
    };
    dom.addEventListener("pointerdown", onDown); dom.addEventListener("pointerup", onUp);
    stage.onFrame((dt) => rig.update(dt));
    return () => { rig.dispose(); dom.removeEventListener("pointerdown", onDown); dom.removeEventListener("pointerup", onUp); };
  });

  const svc = data?.services.find((s) => s.key === serviceKey) ?? null;
  const fallback = sel >= 0 ? SERVICE_AREAS[sel] : null;
  const list: { key: string; title: string; icon: string; packages?: { priceKes: number }[] }[] = data?.services ?? SERVICE_AREAS;

  return (
    <div className="fixed inset-0 bg-ink">
      <div ref={ref} className="absolute inset-0 md:right-[440px]" role="img" aria-label="Venus service centre display gallery" />
      {error && <Fallback3D message={error} title="Venus Service Centre" />}
      <TopBar overlay />
      <aside className="absolute inset-x-0 bottom-0 max-h-[60vh] overflow-y-auto border-t border-line bg-ink-2/95 p-5 backdrop-blur md:inset-y-0 md:left-auto md:top-14 md:max-h-none md:w-[440px] md:border-l md:border-t-0">
        <p className="eyebrow">Level 2 · Service Centre</p>
        {!serviceKey && !enquire && (
          <>
            <h1 className="display mt-1.5 text-2xl">Venus Digital Solutions</h1>
            <p className="mt-1 text-sm text-mist">Digital solutions for businesses across Kenya. Tap a display or pick a service.</p>
            {loadErr && <p className="mt-3 rounded-lg border border-line p-2 text-xs text-mist">Live service details are unavailable ({loadErr}). Showing the service list only.</p>}
            <ul className="mt-4 space-y-1">
              {list.map((s) => (
                <li key={s.key}><Link to={`/services/${s.key}`} className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-ink-3"><span className="w-6 text-center text-brand">{s.icon}</span><span className="flex-1">{s.title}</span>{s.packages && <span className="text-xs text-mist">from {kes(Math.min(...s.packages.map((p) => p.priceKes)))}</span>}</Link></li>
              ))}
            </ul>
            <button className="btn-ghost mt-4 w-full" onClick={() => setEnquire({})}>Something else? Tell us what you need</button>
            {data && <Journey data={data} />}
          </>
        )}
        {serviceKey && !enquire && (
          <div className="fade-in mt-2">
            <Link to="/services" className="text-xs text-mist hover:text-paper">← All services</Link>
            <h1 className="display mt-3 text-2xl"><span className="mr-2 text-brand">{svc?.icon ?? fallback?.icon}</span>{svc?.title ?? fallback?.title ?? "Service"}</h1>
            <p className="mt-2 text-sm text-mist">{svc?.description ?? fallback?.scope}</p>
            {svc && <p className="mt-2 text-xs text-mist">Delivered by: <span className="text-paper">{svc.department}</span></p>}
            {svc && (
              <div className="mt-5">
                <p className="text-xs uppercase tracking-widest text-mist">What you can choose · indicative starting prices</p>
                <div className="mt-2 space-y-2">
                  {svc.packages.map((p) => (
                    <div key={p.name} className="flex items-center gap-3 rounded-xl border border-line p-3">
                      <div className="flex-1"><p className="font-medium">{p.name}</p><p className="text-xs text-mist">{p.description}</p></div>
                      <div className="text-right"><p className="text-sm font-semibold text-brand">{kes(p.priceKes)}</p><p className="text-[10px] text-mist">{svc.billing === "monthly" ? "per month, from" : "one-off, from"}</p></div>
                      <button className="btn-ghost !px-2.5 !py-1 text-xs" onClick={() => setEnquire({ pkg: p.name })}>Request</button>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-mist">Core, Growth and Advanced are indicative scope levels, not fixed quotes. The deliverables, timeline and final price are confirmed in writing before work begins.</p>
              </div>
            )}
            <div className="mt-5 flex flex-col gap-2">
              <button className="btn-primary" onClick={() => setEnquire({})}>Request this service</button>
              <Link to="/meetings/new?room=client-consultation" className="btn-ghost">Book a consultation room</Link>
            </div>
            {data && <Journey data={data} />}
          </div>
        )}
        {enquire && (
          <div className="fade-in mt-2" id="enquire">
            <button className="text-xs text-mist hover:text-paper" onClick={() => { setEnquire(null); if (hash) navigate(location.pathname, { replace: true }); }}>← Back</button>
            <h2 className="display mt-3 text-xl">Request a quote</h2>
            <p className="mb-4 mt-1 text-sm text-mist">Tell us about your project. We reply by email, or reach us on WhatsApp {contacts.whatsapp}.</p>
            <EnquiryForm data={data} serviceKey={serviceKey} packageName={enquire.pkg} />
          </div>
        )}
      </aside>
      <GemmaLauncher place="Service Centre" />
    </div>
  );
}

function Journey({ data }: { data: ServicesPayload }) {
  return (
    <div className="mt-6 space-y-4 border-t border-line pt-5">
      <div>
        <p className="eyebrow">How it works</p>
        <ol className="mt-2 space-y-2">
          {data.journey.map((j, i) => <li key={j.step} className="flex gap-3 text-sm"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-blue/20 text-xs text-blue">{i + 1}</span><span><span className="font-medium">{j.step}.</span> <span className="text-mist">{j.detail}</span></span></li>)}
        </ol>
      </div>
      <div>
        <p className="eyebrow">Payments</p>
        <div className="mt-2 flex overflow-hidden rounded-lg border border-line text-center text-xs">
          {data.paymentStages.map((p) => <div key={p.when} className="flex-1 border-r border-line p-2 last:border-r-0" style={{ flexGrow: p.pct }}><p className="text-base font-semibold text-brand">{p.pct}%</p><p className="text-mist">{p.when}</p></div>)}
        </div>
        <p className="mt-2 text-[11px] text-mist">{data.paymentNote}</p>
      </div>
      <ul className="list-disc space-y-1 pl-4 text-[11px] text-mist">{data.pricingNotes.slice(1, 3).map((n) => <li key={n}>{n}</li>)}</ul>
    </div>
  );
}
