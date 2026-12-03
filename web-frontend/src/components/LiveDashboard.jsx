import {
  Activity,
  AlertTriangle,
  Camera,
  CheckCircle2,
  CircleDot,
  Clock3,
  Eye,
  LogOut,
  Play,
  RefreshCw,
  ShieldCheck,
  Square,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";

const apiOrigin = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

function dateTime(value) {
  if (!value) return "Not received";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Unknown time";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" }).format(date);
}

function elapsedLabel(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(Number(seconds))) return "Not received";
  const value = Math.max(0, Math.floor(Number(seconds)));
  if (value < 60) return `${value}s ago`;
  return `${Math.floor(value / 60)}m ${value % 60}s ago`;
}

function scoreLabel(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "Unavailable";
  return `${Number(value.toFixed(1))}`;
}

function roleLabel(role) {
  return role ? role.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()) : "Staff";
}

function initials(user) {
  const value = (user?.displayName || user?.email || "FE").trim();
  return value.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "FE";
}

function StatusPill({ tone = "neutral", children }) {
  const tones = {
    neutral: "border-slate-200 bg-slate-50 text-slate-600",
    good: "border-emerald-200 bg-emerald-50 text-emerald-800",
    warn: "border-amber-200 bg-amber-50 text-amber-900",
    bad: "border-rose-200 bg-rose-50 text-rose-800",
    blue: "border-cyan-200 bg-cyan-50 text-cyan-900",
  };
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

function LiveVideo({ sessionId, token }) {
  const [frameUrl, setFrameUrl] = useState(null);
  const [frameReceivedAt, setFrameReceivedAt] = useState(null);
  const [status, setStatus] = useState("Connecting");

  useEffect(() => {
    let active = true;
    let timer;
    let currentUrl = null;
    let lastFrameAt = null;
    const controller = new AbortController();

    async function pollFrame() {
      try {
        const response = await fetch(`${apiOrigin}/api/v1/sessions/${encodeURIComponent(sessionId)}/video/latest`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "image/jpeg" },
          cache: "no-store",
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(3000)]),
        });
        if (!active) return;
        if (response.ok && (response.headers.get("content-type") || "").toLowerCase().startsWith("image/jpeg")) {
          const receivedAt = response.headers.get("x-frame-received-at");
          if (receivedAt && receivedAt !== lastFrameAt) {
            const nextUrl = URL.createObjectURL(await response.blob());
            if (!active) {
              URL.revokeObjectURL(nextUrl);
              return;
            }
            if (currentUrl) URL.revokeObjectURL(currentUrl);
            currentUrl = nextUrl;
            lastFrameAt = receivedAt;
            setFrameUrl(nextUrl);
            setFrameReceivedAt(receivedAt);
          }
          setStatus("Receiving frames");
        } else {
          if (currentUrl) URL.revokeObjectURL(currentUrl);
          currentUrl = null;
          lastFrameAt = null;
          setFrameUrl(null);
          setFrameReceivedAt(null);
          setStatus(response.status === 404 ? "Waiting for a fresh frame" : "Video unavailable");
        }
      } catch (error) {
        if (!active || error?.name === "AbortError") return;
        if (currentUrl) URL.revokeObjectURL(currentUrl);
        currentUrl = null;
        lastFrameAt = null;
        setFrameUrl(null);
        setFrameReceivedAt(null);
        setStatus("Video connection unavailable");
      } finally {
        if (active) timer = window.setTimeout(pollFrame, 1000);
      }
    }

    pollFrame();
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [sessionId, token]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h3 className="text-sm font-semibold text-slate-950">Local camera video</h3><p className="mt-1 text-xs text-slate-500">JPEG frames relayed from the local FastAPI stream; not recorded.</p></div>
        <StatusPill tone={status === "Receiving frames" ? "good" : "warn"}><Camera size={12} aria-hidden="true" />{status}</StatusPill>
      </div>
      {frameUrl ? <img src={frameUrl} alt="Latest fresh frame from the authorized local monitoring session" className="mt-4 aspect-video w-full rounded-xl bg-slate-950 object-contain" /> : <div className="mt-4 flex aspect-video items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 text-center text-sm text-slate-500">{status === "Waiting for a fresh frame" ? "Waiting for an actual frame from the local camera pipeline." : "No current video frame is available."}</div>}
      <p className="mt-2 text-[11px] text-slate-400">{frameReceivedAt ? `Last relayed ${dateTime(frameReceivedAt)}` : "Frame receipt time unavailable"}. A stale frame is removed rather than shown as live.</p>
    </section>
  );
}

function MetricCard({ label, value, hint, icon: Icon, accent = "cyan" }) {
  const accentClass = accent === "amber" ? "bg-amber-50 text-amber-700" : "bg-cyan-50 text-cyan-800";
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.11em] text-slate-500">{label}</p>
          <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">{value}</p>
          <p className="mt-1 text-xs text-slate-500">{hint}</p>
        </div>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${accentClass}`}>
          <Icon size={17} aria-hidden="true" />
        </span>
      </div>
    </article>
  );
}

function GazePlot({ snapshot, isFresh }) {
  const ambiguousZeroPair = snapshot?.gaze_yaw === 0 && snapshot?.gaze_pitch === 0;
  const point = useMemo(() => {
    const yaw = snapshot?.gaze_yaw;
    const pitch = snapshot?.gaze_pitch;
    if (!isFresh || ambiguousZeroPair || typeof yaw !== "number" || typeof pitch !== "number" || !Number.isFinite(yaw) || !Number.isFinite(pitch)) return null;
    const span = 1.4;
    return {
      x: 90 + (Math.max(-span, Math.min(span, yaw)) / span) * 58,
      y: 90 - (Math.max(-span, Math.min(span, pitch)) / span) * 58,
    };
  }, [snapshot, isFresh, ambiguousZeroPair]);

  return (
    <div className="flex flex-col items-center">
      <svg className="h-44 w-44" viewBox="0 0 180 180" role="img" aria-label={point ? "Fresh L2CS yaw and pitch sample plotted in radians" : "No fresh gaze sample to plot"}>
        <circle cx="90" cy="90" r="69" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
        <circle cx="90" cy="90" r="44" fill="none" stroke="#e2e8f0" strokeDasharray="3 5" />
        <line x1="21" y1="90" x2="159" y2="90" stroke="#cbd5e1" strokeWidth="1" />
        <line x1="90" y1="21" x2="90" y2="159" stroke="#cbd5e1" strokeWidth="1" />
        {point && <g><circle cx={point.x} cy={point.y} r="8" fill="#0891b2" fillOpacity="0.18" /><circle cx={point.x} cy={point.y} r="4.5" fill="#0e7490" stroke="white" strokeWidth="2" /></g>}
      </svg>
      <p className="mt-1 text-[11px] text-slate-400">Horizontal: yaw · Vertical: pitch · ±1.4 rad display range</p>
      {isFresh && ambiguousZeroPair && <p className="mt-2 max-w-xs text-center text-[11px] leading-5 text-amber-800">The legacy logger can use 0/0 when gaze data is unavailable. Its payload has no validity flag, so this ambiguous pair is not plotted or shown as a measurement.</p>}
    </div>
  );
}

function DataMetric({ label, value, unit, fresh, note }) {
  const displayed = value === null || value === undefined ? "—" : `${scoreLabel(value)}${unit || ""}`;
  return (
    <div className="rounded-xl bg-slate-50 px-3.5 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">{label}</p>
      <p className={`mt-1 text-lg font-semibold tabular-nums ${fresh ? "text-slate-900" : "text-slate-500"}`}>{displayed}</p>
      <p className="mt-0.5 text-[11px] text-slate-400">{note || (fresh ? "Latest feature sample" : "Last received value; sample is stale")}</p>
    </div>
  );
}

export default function LiveDashboard({
  user,
  token,
  patients,
  patientsLoading,
  patientsError,
  selectedPatientId,
  onSelectPatient,
  live,
  liveLoading,
  liveError,
  apiAvailable,
  onRefresh,
  onRefreshPatients,
  onLogout,
  onStartSession,
  onEndSession,
  sessionAction,
}) {
  const [sourceId, setSourceId] = useState("camera-pc-01");
  const [patientFilter, setPatientFilter] = useState("");
  const [clientClock, setClientClock] = useState(() => performance.now());
  useEffect(() => {
    const interval = window.setInterval(() => setClientClock(performance.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);
  const selectedPatient = patients.find((patient) => patient.id === selectedPatientId) || null;
  const session = live?.activeSession || null;
  const state = live?.latestState || null;
  const snapshot = state?.snapshot || null;
  const ambiguousGazeZeroPair = snapshot?.gaze_yaw === 0 && snapshot?.gaze_pitch === 0;
  const elapsedSinceResponse = live?.clientReceivedAt === undefined
    ? 0
    : Math.max(0, (clientClock - live.clientReceivedAt) / 1000);
  const snapshotAgeSeconds = state?.snapshotAgeSeconds === null || state?.snapshotAgeSeconds === undefined
    ? null
    : state.snapshotAgeSeconds + elapsedSinceResponse;
  const freshnessLimit = live?.snapshotFreshnessSeconds ?? 5;
  const snapshotIsStale = !snapshot || !state || state.snapshotIsStale || snapshotAgeSeconds === null || snapshotAgeSeconds > freshnessLimit;
  const snapshotFresh = Boolean(snapshot && !snapshotIsStale);
  const featureReportFresh = snapshotFresh;
  const canMonitor = user?.role === "doctor" || user?.role === "nurse";
  const filteredPatients = patients.filter((patient) => {
    const search = patientFilter.trim().toLowerCase();
    return !search || `${patient.patientRef} ${patient.displayName} ${patient.bedLabel || ""}`.toLowerCase().includes(search);
  });

  const sessionTone = session?.status === "offline" ? "bad" : session?.status === "active" ? (featureReportFresh ? "good" : snapshot ? "warn" : "neutral") : "neutral";
  const sessionStatusLabel = session?.status === "active"
    ? featureReportFresh ? "OPEN · RECEIVING FEATURES" : snapshot ? "OPEN · LAST FEATURE STALE" : "OPEN · AWAITING FEATURES"
    : session?.status ? session.status.toUpperCase() : "NO OPEN SESSION";
  const featureMessage = !session
    ? "Select an assigned patient to see whether an open monitoring session exists."
    : !snapshot
      ? "No feature snapshot has been received for this session yet. No measurements are available to display."
      : snapshotIsStale
        ? `The last feature sample was received ${elapsedLabel(snapshotAgeSeconds)}. Values below are historical and are not current.`
        : `Last feature sample received ${elapsedLabel(snapshotAgeSeconds)}.`;

  function handleStart() {
    if (!selectedPatient || !sourceId.trim()) return;
    const confirmed = window.confirm(`Start a monitoring session for ${selectedPatient.patientRef} using CV source “${sourceId.trim()}”? This will create a session record.`);
    if (confirmed) onStartSession(sourceId.trim());
  }

  function handleEnd() {
    if (!session || !selectedPatient) return;
    onEndSession(session.id);
  }

  return (
    <div className="clinical-shell min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[252px] flex-col bg-[#102b46] text-white lg:flex">
        <div className="flex h-[82px] items-center gap-3 border-b border-white/10 px-6">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-300 text-[#102b46]"><Activity size={21} strokeWidth={2.5} aria-hidden="true" /></span>
          <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-100">Face + Eye</p><p className="mt-0.5 text-[11px] text-slate-400">ICU monitoring</p></div>
        </div>
        <div className="px-4 pt-7">
          <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Workspace</p>
          <nav className="mt-3 space-y-1" aria-label="Workspace">
            {user?.role !== "admin" && <NavLink to="/monitoring" className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${isActive ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"}`}><Activity size={17} className="text-cyan-200" aria-hidden="true" />{user?.role === "family" ? "Family summary" : "Live monitoring"}</NavLink>}
            {user?.role !== "family" && <NavLink to="/patients" className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${isActive ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"}`}><Users size={17} className="text-cyan-200" aria-hidden="true" />Patient records</NavLink>}
            {["doctor", "nurse"].includes(user?.role) && <NavLink to="/history" className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${isActive ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"}`}><Clock3 size={17} className="text-cyan-200" aria-hidden="true" />History & reports</NavLink>}
            {user?.role === "admin" && <NavLink to="/admin/users" className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${isActive ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"}`}><ShieldCheck size={17} className="text-cyan-200" aria-hidden="true" />User management</NavLink>}
          </nav>
        </div>
        <div className="mt-auto border-t border-white/10 p-4">
          <div className="flex items-center gap-3 px-2 py-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-cyan-100 text-xs font-bold text-[#102b46]">{initials(user)}</span>
            <div className="min-w-0"><p className="truncate text-sm font-semibold">{user?.displayName || user?.email}</p><p className="mt-0.5 text-[11px] capitalize text-slate-400">{roleLabel(user?.role)}</p></div>
          </div>
          <button className="mt-2 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-300 transition hover:bg-white/10 hover:text-white" onClick={onLogout} type="button"><LogOut size={16} aria-hidden="true" /> Sign out</button>
        </div>
      </aside>

      <main className="min-w-0 lg:ml-[252px]">
        <header className="sticky top-0 z-10 flex min-h-[82px] items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-7 xl:px-9">
          <div className="flex items-center gap-3 lg:hidden">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#102b46] text-cyan-200"><Activity size={18} aria-hidden="true" /></span>
            <div><p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-700">Face + Eye</p><p className="text-[10px] text-slate-500">{roleLabel(user?.role)}</p></div>
          </div>
          <div className="hidden sm:block"><p className="text-xs font-medium text-slate-500">Clinical workspace</p><h1 className="mt-0.5 text-lg font-semibold tracking-tight">Live monitoring</h1></div>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            {user?.role !== "family" && <NavLink to="/patients" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 lg:hidden"><Users size={14} aria-hidden="true" />Patients</NavLink>}
            {["doctor", "nurse"].includes(user?.role) && <NavLink to="/history" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 lg:hidden"><Clock3 size={14} aria-hidden="true" />History</NavLink>}
            <StatusPill tone={apiAvailable ? "good" : "bad"}>{apiAvailable ? <Wifi size={13} aria-hidden="true" /> : <WifiOff size={13} aria-hidden="true" />}{apiAvailable ? "API reachable" : "API unavailable"}</StatusPill>
            <button onClick={onRefresh} type="button" className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-cyan-100" aria-label="Refresh current monitoring data"><RefreshCw size={14} aria-hidden="true" /><span className="hidden sm:inline">Refresh</span></button>
            <button onClick={onLogout} type="button" className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 lg:hidden" aria-label="Sign out"><LogOut size={16} aria-hidden="true" /></button>
          </div>
        </header>

        <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-7 xl:px-9">
          <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-cyan-800">Patient overview</p><h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Monitoring workspace</h2><p className="mt-1 text-sm text-slate-500">Clinical live access is limited to assigned doctors and nurses; values come only from the API.</p></div>
            <div className="flex items-center gap-2 text-xs text-slate-500"><ShieldCheck size={15} className="text-cyan-700" aria-hidden="true" /> Authenticated access</div>
          </div>

          {patientsError && <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{patientsError}</div>}
          {liveError && selectedPatient && <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">Live status could not be refreshed: {liveError}</div>}
          {sessionAction?.error && <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{sessionAction.error}</div>}
          {sessionAction?.success && <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{sessionAction.success}</div>}

          {patientsLoading && patients.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500"><RefreshCw className="mx-auto mb-3 animate-spin text-cyan-700" size={20} aria-hidden="true" />Loading assigned patient records…</div>
          ) : patients.length === 0 ? (
            <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center shadow-sm">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500"><Users size={21} aria-hidden="true" /></span>
              <h3 className="mt-4 text-lg font-semibold text-slate-900">{user?.role === "family" ? "Family summary view is not available yet" : "No patient records available"}</h3>
              <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-500">{user?.role === "family" ? "This phase does not include family-limited patient summaries. No clinical data is exposed to this role by the live-monitoring view." : "This account has no active patient records to display. No monitoring values are simulated. Ask an administrator to provision records and assignments, then refresh."}</p>
              {user?.role !== "family" && <button type="button" onClick={onRefreshPatients} className="mt-5 inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"><RefreshCw size={15} aria-hidden="true" /> Refresh patient list</button>}
            </section>
          ) : (
            <div className="grid min-w-0 gap-5 xl:grid-cols-[280px_minmax(0,1fr)]">
              <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between gap-2"><div><h3 className="text-sm font-semibold text-slate-900">Assigned patients</h3><p className="mt-0.5 text-xs text-slate-500">{patients.length} record{patients.length === 1 ? "" : "s"}</p></div><button type="button" onClick={onRefreshPatients} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Refresh patient list"><RefreshCw size={15} aria-hidden="true" /></button></div>
                <label className="mt-4 block"><span className="sr-only">Filter patients</span><input value={patientFilter} onChange={(event) => setPatientFilter(event.target.value)} placeholder="Search ref, name, bed" className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100" /></label>
                <div className="mt-3 space-y-1.5" role="list">
                  {filteredPatients.map((patient) => {
                    const selected = patient.id === selectedPatientId;
                    return <button type="button" key={patient.id} onClick={() => onSelectPatient(patient.id)} className={`w-full rounded-xl border px-3 py-3 text-left transition ${selected ? "border-cyan-200 bg-cyan-50" : "border-transparent hover:bg-slate-50"}`} aria-current={selected ? "true" : undefined}>
                      <span className="flex items-center justify-between gap-2"><span className={`text-sm font-semibold ${selected ? "text-cyan-950" : "text-slate-800"}`}>{patient.patientRef}</span>{patient.bedLabel && <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-500">{patient.bedLabel}</span>}</span>
                      <span className="mt-1 block truncate text-xs text-slate-500">{patient.displayName}</span>
                    </button>;
                  })}
                  {filteredPatients.length === 0 && <p className="px-2 py-4 text-xs text-slate-500">No assigned patients match this filter.</p>}
                </div>
              </aside>

              <section className="min-w-0 space-y-5">
                <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:p-5">
                  <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="text-lg font-semibold text-slate-950">{selectedPatient?.displayName || "Select a patient"}</h3>{selectedPatient && <StatusPill>{selectedPatient.patientRef}</StatusPill>}</div><p className="mt-1 text-xs text-slate-500">{selectedPatient ? `Age ${selectedPatient.age} · ${selectedPatient.bedLabel || "Bed not recorded"}` : "Choose an assigned patient from the list."}</p></div>
                  {canMonitor && selectedPatient && (session ? <button type="button" onClick={handleEnd} disabled={sessionAction?.pending} className="inline-flex items-center justify-center gap-2 rounded-lg border border-rose-200 px-3.5 py-2.5 text-sm font-semibold text-rose-800 transition hover:bg-rose-50 disabled:cursor-wait disabled:opacity-60"><Square size={14} aria-hidden="true" />{sessionAction?.pending ? "Ending session…" : "End session"}</button> : <div className="flex flex-col gap-2 sm:flex-row sm:items-center"><label className="sr-only" htmlFor="cv-source-id">CV source ID</label><input id="cv-source-id" value={sourceId} maxLength={80} onChange={(event) => setSourceId(event.target.value)} placeholder="camera-pc-01" className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-xs outline-none focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100 sm:w-48" /><button type="button" onClick={handleStart} disabled={sessionAction?.pending || !sourceId.trim()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#113554] px-3.5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0c2942] disabled:cursor-not-allowed disabled:opacity-60"><Play size={14} aria-hidden="true" />{sessionAction?.pending ? "Starting…" : "Start session"}</button></div>)}
                </div>

                {!canMonitor && <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">This role can manage accounts but does not have clinical live-session access. A doctor or nurse assigned to the patient may open the live view.</div>}
                {canMonitor && selectedPatient && <>
                  {session && <div className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${session.status === "offline" ? "border-rose-200 bg-rose-50/70" : featureReportFresh ? "border-emerald-200 bg-emerald-50/70" : snapshot ? "border-amber-200 bg-amber-50/70" : "border-slate-200 bg-slate-50"}`}>
                    <div className="flex items-start gap-3"><span className={`mt-0.5 flex h-9 w-9 items-center justify-center rounded-xl ${session.status === "offline" ? "bg-rose-100 text-rose-800" : featureReportFresh ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{session.status === "offline" ? <AlertTriangle size={17} aria-hidden="true" /> : <Activity size={17} aria-hidden="true" />}</span><div><p className="text-sm font-semibold text-slate-900">{session.status === "offline" ? "Session open · no recent feature payload" : featureReportFresh ? "Session open · receiving recent feature data" : snapshot ? "Session open · last feature sample is stale" : "Session open · awaiting first feature sample"}</p><p className="mt-0.5 text-xs leading-5 text-slate-600">Source {session.cvSourceId} · started {dateTime(session.startedAt)} · last server payload {dateTime(session.lastPayloadAt)}</p></div></div>
                    <StatusPill tone={sessionTone}><CircleDot size={12} aria-hidden="true" />{sessionStatusLabel}</StatusPill>
                  </div>}

                  <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
                    <MetricCard label="Session record" value={session ? session.status === "active" ? "Open" : session.status : "—"} hint={session ? snapshot ? `Feature sample ${elapsedLabel(snapshotAgeSeconds)}` : "Awaiting actual feature data" : "No open session"} icon={Activity} accent={session?.status === "offline" ? "amber" : "cyan"} />
                    <MetricCard label="Video channel" value="Separate" hint="Fresh frame availability is shown in the video panel." icon={Camera} />
                    <MetricCard label="Feature sample" value={snapshot ? elapsedLabel(snapshotAgeSeconds) : "—"} hint={snapshot ? `Captured ${dateTime(state?.snapshotCapturedAt)}` : "No feature snapshot received"} icon={Clock3} accent={snapshotIsStale ? "amber" : "cyan"} />
                    <MetricCard label="Pipeline status" value={snapshotFresh ? "Feature data recent" : snapshot ? "No recent feature data" : "Unknown"} hint="No separate camera or pipeline health signal is available." icon={Activity} accent={snapshotFresh ? "cyan" : "amber"} />
                  </div>

                  {snapshot && snapshotIsStale && <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950" role="status"><AlertTriangle className="mt-0.5 shrink-0" size={17} aria-hidden="true" /><p>{featureMessage}</p></div>}
                  {snapshot && !snapshotIsStale && <div className="flex items-start gap-3 rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm leading-6 text-cyan-950" role="status"><CheckCircle2 className="mt-0.5 shrink-0" size={17} aria-hidden="true" /><p>{featureMessage}</p></div>}
                  {!snapshot && <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-600" role="status">{session ? featureMessage : "No open monitoring session. Start a session only when the assigned local pipeline and source ID are ready."}</div>}

                  {session && <LiveVideo sessionId={session.id} token={token} />}

                  <div className="grid min-w-0 gap-5 2xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.65fr)]">
                    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-semibold text-slate-950">Algorithmic indices</h3><p className="mt-1 text-xs text-slate-500">Values from the latest real feature payload; scale 0–100.</p></div><StatusPill tone="blue"><ShieldCheck size={12} aria-hidden="true" />Not a diagnosis</StatusPill></div>
                      {snapshot ? <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                        <DataMetric label="Global distress" value={snapshot.global_distress} unit=" / 100" fresh={snapshotFresh} />
                        <DataMetric label="Pain index" value={snapshot.pain_index} unit=" / 100" fresh={snapshotFresh} />
                        <DataMetric label="Fear index" value={snapshot.fear_index} unit=" / 100" fresh={snapshotFresh} />
                        <DataMetric label="Fatigue index" value={snapshot.fatigue_index} unit=" / 100" fresh={snapshotFresh} />
                        <DataMetric label="Agitation index" value={snapshot.agitation_index} unit=" / 100" fresh={snapshotFresh} />
                        <DataMetric label="Tension index" value={snapshot.tension_index} unit=" / 100" fresh={snapshotFresh} />
                        <DataMetric label="Respiratory proxy" value={snapshot.respiratory_index} unit=" / 100" fresh={snapshotFresh} />
                      </div> : <div className="mt-4 flex min-h-40 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 px-5 text-center text-sm text-slate-500">No feature sample available. Index values are intentionally blank.</div>}
                      {snapshot?.behavior_state && <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4"><span className="text-xs font-semibold text-slate-500">Pipeline behavior state</span><StatusPill tone={snapshotFresh ? "blue" : "warn"}>{snapshot.behavior_state}{snapshotFresh ? "" : " · stale"}</StatusPill></div>}
                      <p className="mt-4 text-[11px] leading-5 text-slate-400">These are algorithm-generated indicators. The respiratory index is a visual proxy, not a measured respiratory rate.</p>
                    </section>

                    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                      <div className="flex items-start justify-between gap-2"><div><h3 className="text-sm font-semibold text-slate-950">L2CS gaze estimate</h3><p className="mt-1 text-xs text-slate-500">Yaw and pitch in radians</p></div><Eye size={17} className="text-cyan-800" aria-hidden="true" /></div>
                      {snapshot ? <><GazePlot snapshot={snapshot} isFresh={snapshotFresh} /><div className="mt-2 grid grid-cols-2 gap-2"><DataMetric label="Yaw" value={ambiguousGazeZeroPair ? null : snapshot.gaze_yaw} unit=" rad" fresh={snapshotFresh} note={ambiguousGazeZeroPair ? "Legacy 0/0 fallback; availability unknown" : undefined} /><DataMetric label="Pitch" value={ambiguousGazeZeroPair ? null : snapshot.gaze_pitch} unit=" rad" fresh={snapshotFresh} note={ambiguousGazeZeroPair ? "Legacy 0/0 fallback; availability unknown" : undefined} /></div></> : <div className="mt-4 flex min-h-56 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 px-5 text-center"><Eye size={22} className="text-slate-300" aria-hidden="true" /><p className="mt-3 text-sm font-medium text-slate-600">No gaze sample yet</p><p className="mt-1 text-xs text-slate-400">Only a fresh, non-null L2CS estimate can be plotted. The legacy 0/0 fallback is withheld.</p></div>}
                      <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-4">
                        <DataMetric label="Gaze variance" value={snapshot?.gaze_variance === 0 ? null : snapshot?.gaze_variance} fresh={snapshotFresh} note={snapshot?.gaze_variance === 0 ? "Legacy zero fallback; availability unknown" : undefined} />
                        <DataMetric label="Fixation duration" value={snapshot?.fixation_duration === 0 ? null : snapshot?.fixation_duration} fresh={snapshotFresh} note={snapshot?.fixation_duration === 0 ? "Legacy zero fallback; availability unknown" : undefined} />
                        <DataMetric label="Recent saccades" value={snapshot?.recent_saccades === 0 ? null : snapshot?.recent_saccades} fresh={snapshotFresh} note={snapshot?.recent_saccades === 0 ? "Legacy zero fallback; availability unknown" : undefined} />
                        <DataMetric label="Eye-contact ratio" value={snapshot?.eye_contact_ratio === 0 ? null : snapshot?.eye_contact_ratio} fresh={snapshotFresh} note={snapshot?.eye_contact_ratio === 0 ? "Legacy zero fallback; availability unknown" : undefined} />
                        <DataMetric label="Face confidence" value={snapshot?.face_confidence} fresh={snapshotFresh} />
                      </div>
                      <p className="mt-3 text-[11px] leading-5 text-slate-400">The legacy logger writes zero when gaze-dynamics inputs are absent and does not mark availability; zero values are therefore withheld as ambiguous. Face confidence is a ratio from 0 to 1.</p>
                    </section>
                  </div>

                  <div className="grid gap-5 lg:grid-cols-2">
                    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><div className="flex items-start justify-between"><div><h3 className="text-sm font-semibold text-slate-950">Feature source status</h3><p className="mt-1 text-xs text-slate-500">Status reflects actual feature payloads only.</p></div><Activity size={17} className="text-cyan-800" aria-hidden="true" /></div><div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-xl bg-slate-50 p-3"><p className="text-[11px] uppercase tracking-wider text-slate-500">Last received payload</p><p className="mt-1 text-sm font-semibold text-slate-800">{dateTime(session?.lastPayloadAt)}</p></div><div className="rounded-xl bg-slate-50 p-3"><p className="text-[11px] uppercase tracking-wider text-slate-500">Sample freshness</p><p className="mt-1 text-sm font-semibold text-slate-800">{snapshotFresh ? "Recent" : snapshot ? "Stale" : "No sample"}</p></div><div className="rounded-xl bg-slate-50 p-3"><p className="text-[11px] uppercase tracking-wider text-slate-500">CV source</p><p className="mt-1 truncate text-sm font-semibold text-slate-800">{session?.cvSourceId || "Unknown"}</p></div><div className="rounded-xl bg-slate-50 p-3"><p className="text-[11px] uppercase tracking-wider text-slate-500">Pipeline version</p><p className="mt-1 truncate text-sm font-semibold text-slate-800">{state?.pipelineVersion || session?.pipelineVersion || "Not reported"}</p></div></div><p className="mt-3 text-[11px] leading-5 text-slate-400">This does not confirm camera availability or pipeline health. Video frames are reported separately.</p></section>

                    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><div className="flex items-start justify-between"><div><h3 className="text-sm font-semibold text-slate-950">Episode flags</h3><p className="mt-1 text-xs text-slate-500">Flags on the latest received feature sample</p></div><AlertTriangle size={17} className="text-amber-700" aria-hidden="true" /></div>{snapshot ? <div className="mt-4 flex flex-wrap gap-2">{[["episode_pain", "Pain"], ["episode_agitation", "Agitation"], ["episode_fatigue", "Fatigue"], ["episode_fear", "Fear"], ["episode_eye_closure", "Eye closure"]].map(([key, label]) => <StatusPill key={key} tone={snapshot[key] === true ? "warn" : "neutral"}>{snapshot[key] === true ? <AlertTriangle size={12} aria-hidden="true" /> : <CircleDot size={12} aria-hidden="true" />}{label}: {snapshot[key] === true ? "active" : snapshot[key] === false ? "inactive" : "unavailable"}{snapshotIsStale ? " · stale" : ""}</StatusPill>)}</div> : <p className="mt-4 rounded-xl bg-slate-50 px-3.5 py-4 text-sm text-slate-500">No episode flags received. No event state is inferred.</p>}<p className="mt-4 text-[11px] leading-5 text-slate-400">Flags are pipeline outputs, not clinical diagnoses. Historical event intervals are available in the History &amp; reports workspace.</p></section>
                  </div>
                </>}
                {canMonitor && !selectedPatient && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">Select an assigned patient to inspect live session state.</div>}
                {liveLoading && selectedPatient && <p className="text-center text-xs text-slate-400" role="status">Refreshing live state…</p>}
                <footer className="flex flex-col gap-1 border-t border-slate-200 pt-4 text-[11px] leading-5 text-slate-400 sm:flex-row sm:items-center sm:justify-between"><span>Research/software prototype · Not a diagnostic system or substitute for clinical judgment.</span><span>API reachability does not indicate camera or pipeline health.</span></footer>
              </section>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
