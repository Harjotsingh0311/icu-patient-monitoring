import {
  AlertTriangle,
  CalendarClock,
  ChevronDown,
  Clock3,
  Download,
  FileText,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import WorkspaceNav from "./WorkspaceNav.jsx";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ApiError, apiRequest } from "../lib/api.js";

const METRICS = [
  ["global_distress", "Global distress"],
  ["pain_index", "Pain"],
  ["fear_index", "Fear"],
  ["fatigue_index", "Fatigue"],
  ["agitation_index", "Agitation"],
  ["tension_index", "Tension"],
  ["respiratory_index", "Respiratory proxy"],
];
const EVENT_LABELS = {
  PAIN: "Pain",
  AGITATION: "Agitation",
  EYE_CLOSURE: "Eye closure",
  FATIGUE: "Fatigue",
  FEAR: "Fear",
};

function dateTime(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date)
    : "Unknown time";
}

function formatNumber(value, suffix = "") {
  return typeof value === "number" && Number.isFinite(value) ? `${Number(value.toFixed(1))}${suffix}` : "—";
}

function formatDuration(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "In progress";
  const seconds = Math.max(0, Math.floor(value));
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}

function queryString(range, limit = 100, cursor = null) {
  const query = new URLSearchParams({ limit: String(limit) });
  if (range?.from) query.set("from", range.from);
  if (range?.to) query.set("to", range.to);
  if (cursor) query.set("cursor", cursor);
  return query.toString();
}

function csvCell(value) {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

function downloadCsv(filename, rows) {
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function SummaryCard({ label, value, hint }) {
  return <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums text-slate-950">{value}</p>{hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}</article>;
}

export default function HistoryPage({
  user,
  token,
  patients,
  patientsLoading,
  patientsError,
  selectedPatientId,
  onSelectPatient,
  onLogout,
  onSessionExpired,
  apiAvailable,
}) {
  const [sessions, setSessions] = useState([]);
  const [sessionsCursor, setSessionsCursor] = useState(null);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState("");
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [snapshotItems, setSnapshotItems] = useState([]);
  const [eventItems, setEventItems] = useState([]);
  const [snapshotCursor, setSnapshotCursor] = useState(null);
  const [eventCursor, setEventCursor] = useState(null);
  const [summary, setSummary] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [moreLoading, setMoreLoading] = useState(false);
  const [draftFrom, setDraftFrom] = useState("");
  const [draftTo, setDraftTo] = useState("");
  const [range, setRange] = useState({});
  const [rangeError, setRangeError] = useState("");
  const canView = user?.role === "doctor" || user?.role === "nurse";
  const selectedPatient = patients.find((patient) => patient.id === selectedPatientId) || null;
  const selectedSession = sessions.find((session) => session.id === selectedSessionId) || null;

  useEffect(() => {
    if (!token || !selectedPatientId || !canView) {
      setSessions([]);
      setSessionsCursor(null);
      setSelectedSessionId(null);
      setSessionsLoading(false);
      return undefined;
    }

    let active = true;
    const controller = new AbortController();
    setSessions([]);
    setSessionsCursor(null);
    setSelectedSessionId(null);
    setSessionsError("");
    setSessionsLoading(true);
    apiRequest(`/api/v1/patients/${encodeURIComponent(selectedPatientId)}/sessions?limit=50`, { token, signal: controller.signal })
      .then((result) => {
        if (!active) return;
        const items = Array.isArray(result.items) ? result.items : [];
        setSessions(items);
        setSessionsCursor(result.nextCursor || null);
        setSelectedSessionId(items[0]?.id ?? null);
      })
      .catch((error) => {
        if (!active || error?.name === "AbortError") return;
        setSessionsError(error.message || "Session history could not be loaded.");
        if (error instanceof ApiError && error.status === 401) onSessionExpired();
      })
      .finally(() => { if (active) setSessionsLoading(false); });

    return () => { active = false; controller.abort(); };
  }, [token, selectedPatientId, canView, onSessionExpired]);

  useEffect(() => {
    if (!token || !selectedSessionId || !canView) {
      setSnapshotItems([]);
      setEventItems([]);
      setSnapshotCursor(null);
      setEventCursor(null);
      setSummary(null);
      setHistoryLoading(false);
      return undefined;
    }

    let active = true;
    const controller = new AbortController();
    setSnapshotItems([]);
    setEventItems([]);
    setSnapshotCursor(null);
    setEventCursor(null);
    setSummary(null);
    setHistoryError("");
    setHistoryLoading(true);
    const qs = queryString(range, 100);
    const sessionPath = `/api/v1/sessions/${encodeURIComponent(selectedSessionId)}`;
    Promise.all([
      apiRequest(`${sessionPath}/history?${qs}`, { token, signal: controller.signal }),
      apiRequest(`${sessionPath}/events?${qs}`, { token, signal: controller.signal }),
      apiRequest(`${sessionPath}/summary${range.from || range.to ? `?${new URLSearchParams(Object.entries(range).filter(([, value]) => Boolean(value))).toString()}` : ""}`, { token, signal: controller.signal }),
    ])
      .then(([history, events, report]) => {
        if (!active) return;
        setSnapshotItems(Array.isArray(history.items) ? history.items : []);
        setEventItems(Array.isArray(events.items) ? events.items : []);
        setSnapshotCursor(history.nextCursor || null);
        setEventCursor(events.nextCursor || null);
        setSummary(report);
      })
      .catch((error) => {
        if (!active || error?.name === "AbortError") return;
        setHistoryError(error.message || "Historical records could not be loaded.");
        if (error instanceof ApiError && error.status === 401) onSessionExpired();
      })
      .finally(() => { if (active) setHistoryLoading(false); });

    return () => { active = false; controller.abort(); };
  }, [token, selectedSessionId, canView, range, onSessionExpired]);

  const chartData = useMemo(() => [...snapshotItems]
    .sort((left, right) => new Date(left.capturedAt).getTime() - new Date(right.capturedAt).getTime())
    .map((item) => ({
      label: new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(item.capturedAt)),
      capturedAt: item.capturedAt,
      global_distress: item.payload?.global_distress ?? null,
      pain_index: item.payload?.pain_index ?? null,
      fatigue_index: item.payload?.fatigue_index ?? null,
    })), [snapshotItems]);

  async function loadMore(kind) {
    const cursor = kind === "telemetry" ? snapshotCursor : eventCursor;
    if (!cursor || !selectedSessionId) return;
    setMoreLoading(true);
    setHistoryError("");
    const path = kind === "telemetry" ? "history" : "events";
    try {
      const result = await apiRequest(`/api/v1/sessions/${encodeURIComponent(selectedSessionId)}/${path}?${queryString(range, 100, cursor)}`, { token });
      if (kind === "telemetry") {
        setSnapshotItems((current) => [...current, ...(Array.isArray(result.items) ? result.items : [])]);
        setSnapshotCursor(result.nextCursor || null);
      } else {
        setEventItems((current) => [...current, ...(Array.isArray(result.items) ? result.items : [])]);
        setEventCursor(result.nextCursor || null);
      }
    } catch (error) {
      setHistoryError(error.message || "Older records could not be loaded.");
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
    } finally {
      setMoreLoading(false);
    }
  }

  async function loadMoreSessions() {
    if (!sessionsCursor || !selectedPatientId) return;
    setSessionsLoading(true);
    try {
      const result = await apiRequest(`/api/v1/patients/${encodeURIComponent(selectedPatientId)}/sessions?limit=50&cursor=${encodeURIComponent(sessionsCursor)}`, { token });
      setSessions((current) => [...current, ...(Array.isArray(result.items) ? result.items : [])]);
      setSessionsCursor(result.nextCursor || null);
    } catch (error) {
      setSessionsError(error.message || "More sessions could not be loaded.");
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
    } finally {
      setSessionsLoading(false);
    }
  }

  function applyRange(event) {
    event.preventDefault();
    setRangeError("");
    const from = draftFrom ? new Date(draftFrom) : null;
    const to = draftTo ? new Date(draftTo) : null;
    if ((from && !Number.isFinite(from.getTime())) || (to && !Number.isFinite(to.getTime()))) {
      setRangeError("Choose valid start and end times.");
      return;
    }
    if (from && to && from > to) {
      setRangeError("Start time must be before end time.");
      return;
    }
    setRange({ ...(from ? { from: from.toISOString() } : {}), ...(to ? { to: to.toISOString() } : {}) });
  }

  function clearRange() {
    setDraftFrom("");
    setDraftTo("");
    setRangeError("");
    setRange({});
  }

  function exportSummary() {
    if (!summary || !selectedSessionId) return;
    const rows = [
      ["Face + Eye session report"],
      ["Session ID", selectedSessionId],
      ["Session started", selectedSession?.startedAt || ""],
      ["Range start", summary.range?.from || "Full session"],
      ["Range end", summary.range?.to || "Full session"],
      ["Persisted telemetry sample count", summary.sampleCount],
      ["First sample", summary.firstSampleAt || ""],
      ["Last sample", summary.lastSampleAt || ""],
      [],
      ["Metric", "Mean", "Minimum", "Maximum"],
      ...METRICS.map(([key, label]) => [label, summary.metrics?.[key]?.mean, summary.metrics?.[key]?.min, summary.metrics?.[key]?.max]),
      [],
      ["Pipeline episode type", "Event intervals", "Currently active"],
      ...Object.entries(EVENT_LABELS).map(([key, label]) => [label, summary.eventCounts?.[key]?.count ?? 0, summary.eventCounts?.[key]?.activeCount ?? 0]),
      [],
      ["Scope note", "Summary is calculated from persisted pipeline samples and event intervals returned by the API; it is not a diagnosis."],
    ];
    downloadCsv(`face-eye-session-report-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  }

  const reportRowsAvailable = (summary?.sampleCount ?? 0) > 0 || Object.values(summary?.eventCounts || {}).some((item) => (item?.count ?? 0) > 0);

  return (
    <div className="clinical-shell min-h-screen">
      <WorkspaceNav user={user} onLogout={onLogout} />
      <main className="min-w-0 lg:ml-[252px]">
        <header className="sticky top-0 z-10 flex min-h-[82px] items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-7 xl:px-9">
          <div><p className="text-xs font-medium text-slate-500">Clinical workspace</p><h1 className="mt-0.5 text-lg font-semibold tracking-tight">History & reports</h1></div>
          <div className="flex items-center gap-2"><div className="flex items-center gap-2 rounded-full border border-slate-200 px-2.5 py-1 text-xs font-semibold"><span className={`h-2 w-2 rounded-full ${apiAvailable ? "bg-emerald-500" : "bg-rose-500"}`} />{apiAvailable ? <><Wifi size={13} aria-hidden="true" />API reachable</> : <><WifiOff size={13} aria-hidden="true" />API unavailable</>}</div><button type="button" onClick={onLogout} className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 lg:hidden" aria-label="Sign out"><LogOut size={16} aria-hidden="true" /></button></div>
        </header>
        <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-7 xl:px-9">
          <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-cyan-800">Persisted records only</p><h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Session history</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">Review retained feature samples and pipeline event intervals for assigned patients. Missing data stays blank; this report is not a diagnosis.</p></div>
            <button type="button" onClick={exportSummary} disabled={!reportRowsAvailable} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#113554] px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-[#0c2942] disabled:cursor-not-allowed disabled:opacity-50"><Download size={15} aria-hidden="true" />Download session summary CSV</button>
          </div>

          {patientsError && <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{patientsError}</div>}
          {sessionsError && <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{sessionsError}</div>}
          {historyError && <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{historyError}</div>}

          {!canView ? (
            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm leading-6 text-amber-950">Historical clinical records are available only to assigned doctors and nurses. No record query was made for this role.</section>
          ) : patientsLoading && patients.length === 0 ? (
            <section className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500"><RefreshCw className="mx-auto mb-3 animate-spin text-cyan-700" size={20} aria-hidden="true" />Loading assigned patients…</section>
          ) : patients.length === 0 ? (
            <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><Users className="mx-auto text-slate-400" size={24} aria-hidden="true" /><h3 className="mt-3 text-base font-semibold">No assigned patient records</h3><p className="mt-1 text-sm text-slate-500">No historical data is simulated. Ask an administrator to provision and assign a patient record.</p></section>
          ) : (
            <>
              <section className="mb-5 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-[minmax(220px,0.7fr)_1fr] sm:items-end">
                <label className="block text-sm font-medium text-slate-700">Assigned patient<select value={selectedPatientId || ""} onChange={(event) => onSelectPatient(event.target.value || null)} className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100"><option value="">Choose a patient</option>{patients.map((patient) => <option key={patient.id} value={patient.id}>{patient.patientRef} · {patient.displayName}</option>)}</select></label>
                <form onSubmit={applyRange} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
                  <label className="block text-xs font-medium text-slate-600">From (local time)<input type="datetime-local" value={draftFrom} onChange={(event) => setDraftFrom(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs outline-none focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100" /></label>
                  <label className="block text-xs font-medium text-slate-600">To (local time)<input type="datetime-local" value={draftTo} onChange={(event) => setDraftTo(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs outline-none focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100" /></label>
                  <button type="submit" className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Apply range</button>
                  <button type="button" onClick={clearRange} className="rounded-lg px-2 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-50">Clear</button>
                  {rangeError && <p className="text-xs text-rose-700 sm:col-span-4" role="alert">{rangeError}</p>}
                </form>
              </section>

              <div className="grid min-w-0 gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
                <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between gap-2"><div><h3 className="text-sm font-semibold text-slate-950">Monitoring sessions</h3><p className="mt-1 text-xs text-slate-500">{selectedPatient ? selectedPatient.patientRef : "No patient selected"}</p></div><CalendarClock size={17} className="text-cyan-800" aria-hidden="true" /></div>
                  {sessionsLoading && sessions.length === 0 ? <p className="mt-5 text-sm text-slate-500">Loading session history…</p> : sessions.length === 0 ? <p className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No monitoring sessions have been persisted for this patient.</p> : <div className="mt-4 max-h-[560px] space-y-2 overflow-auto">
                    {sessions.map((session) => {
                      const selected = session.id === selectedSessionId;
                      return <button type="button" key={session.id} onClick={() => setSelectedSessionId(session.id)} className={`w-full rounded-xl border p-3 text-left transition ${selected ? "border-cyan-300 bg-cyan-50" : "border-slate-200 hover:bg-slate-50"}`} aria-current={selected ? "true" : undefined}>
                        <span className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-slate-800">{dateTime(session.startedAt)}</span><span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${session.status === "ended" ? "bg-slate-100 text-slate-600" : session.status === "offline" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>{session.status}</span></span>
                        <span className="mt-1 block text-[11px] text-slate-500">Source {session.cvSourceId} · {session.eventCounts ? Object.values(session.eventCounts).reduce((sum, count) => sum + Number(count || 0), 0) : 0} event record(s)</span>
                      </button>;
                    })}
                    {sessionsCursor && <button type="button" onClick={loadMoreSessions} disabled={sessionsLoading} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">{sessionsLoading ? "Loading…" : "Load older sessions"}</button>}
                  </div>}
                </aside>

                <section className="min-w-0 space-y-5">
                  {!selectedSession ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">Select a persisted monitoring session to review its retained records.</div> : <>
                    <div className="flex flex-col justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-cyan-800">Selected session</p><h3 className="mt-1 text-base font-semibold">{dateTime(selectedSession.startedAt)}</h3><p className="mt-1 text-xs text-slate-500">Source {selectedSession.cvSourceId} · {selectedSession.status} · started by assigned staff</p></div><span className="inline-flex items-center gap-2 text-xs text-slate-500"><ShieldCheck size={14} className="text-cyan-700" aria-hidden="true" />Read-only historical review</span></div>

                    {historyLoading && !summary ? <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500"><RefreshCw className="mx-auto mb-3 animate-spin text-cyan-700" size={19} aria-hidden="true" />Loading saved telemetry and events…</div> : <>
                      <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
                        <SummaryCard label="Persisted samples" value={summary?.sampleCount ?? "—"} hint="Actual retained feature records" />
                        <SummaryCard label="First sample" value={summary?.firstSampleAt ? dateTime(summary.firstSampleAt) : "—"} />
                        <SummaryCard label="Latest sample" value={summary?.lastSampleAt ? dateTime(summary.lastSampleAt) : "—"} />
                        <SummaryCard label="Event intervals" value={summary ? Object.values(summary.eventCounts || {}).reduce((sum, value) => sum + Number(value?.count || 0), 0) : "—"} hint="From persisted pipeline flags" />
                      </div>

                      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start"><div><h3 className="text-sm font-semibold text-slate-950">Historical index trend</h3><p className="mt-1 text-xs text-slate-500">Actual persisted samples currently loaded: {snapshotItems.length}. Gaps reflect sampling/retention, not interpolated values.</p></div><span className="text-[11px] text-slate-400">Scale 0–100 · algorithmic, not diagnostic</span></div>
                        {chartData.length ? <div className="mt-4 h-[280px] w-full" role="img" aria-label="Historical pipeline index chart from persisted records"><ResponsiveContainer width="100%" height="100%"><LineChart data={chartData} margin={{ top: 8, right: 18, bottom: 0, left: -14 }}><CartesianGrid stroke="#e2e8f0" strokeDasharray="4 4" vertical={false} /><XAxis dataKey="label" minTickGap={26} tick={{ fill: "#64748b", fontSize: 10 }} axisLine={{ stroke: "#cbd5e1" }} tickLine={false} /><YAxis domain={[0, 100]} tick={{ fill: "#64748b", fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip labelFormatter={(_, entries) => dateTime(entries?.[0]?.payload?.capturedAt)} formatter={(value, name) => [formatNumber(value), name === "global_distress" ? "Global distress" : name === "pain_index" ? "Pain" : "Fatigue"]} contentStyle={{ borderRadius: 12, borderColor: "#e2e8f0", fontSize: 12 }} /><Line type="monotone" dataKey="global_distress" name="Global distress" stroke="#0e7490" strokeWidth={2.2} dot={false} connectNulls={false} isAnimationActive={false} /><Line type="monotone" dataKey="pain_index" name="Pain" stroke="#d97706" strokeWidth={1.8} dot={false} connectNulls={false} isAnimationActive={false} /><Line type="monotone" dataKey="fatigue_index" name="Fatigue" stroke="#64748b" strokeWidth={1.8} dot={false} connectNulls={false} isAnimationActive={false} /></LineChart></ResponsiveContainer></div> : <div className="mt-4 flex min-h-48 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 px-5 text-center text-sm text-slate-500">No telemetry samples are available in this session/range. No chart data is generated.</div>}
                        {snapshotCursor && <button type="button" onClick={() => loadMore("telemetry")} disabled={moreLoading} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50"><ChevronDown size={14} aria-hidden="true" />{moreLoading ? "Loading…" : "Load older telemetry samples"}</button>}
                      </section>

                      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                        <div className="flex items-center justify-between gap-3"><div><h3 className="text-sm font-semibold text-slate-950">Persisted index summary</h3><p className="mt-1 text-xs text-slate-500">Calculated from stored samples in the selected session/range.</p></div><FileText size={17} className="text-cyan-800" aria-hidden="true" /></div>
                        {summary?.sampleCount ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[540px] border-collapse text-left text-xs"><thead><tr className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500"><th className="py-2 pr-3 font-semibold">Pipeline index</th><th className="px-3 py-2 font-semibold">Mean</th><th className="px-3 py-2 font-semibold">Min</th><th className="px-3 py-2 font-semibold">Max</th></tr></thead><tbody>{METRICS.map(([key, label]) => <tr key={key} className="border-b border-slate-100 last:border-0"><th className="py-2.5 pr-3 font-medium text-slate-700">{label}</th><td className="px-3 py-2.5 tabular-nums text-slate-600">{formatNumber(summary.metrics?.[key]?.mean)}</td><td className="px-3 py-2.5 tabular-nums text-slate-600">{formatNumber(summary.metrics?.[key]?.min)}</td><td className="px-3 py-2.5 tabular-nums text-slate-600">{formatNumber(summary.metrics?.[key]?.max)}</td></tr>)}</tbody></table></div> : <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No persisted sample values are available for summary statistics.</p>}
                      </section>

                      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                        <div className="flex items-start justify-between gap-3"><div><h3 className="text-sm font-semibold text-slate-950">Pipeline event intervals</h3><p className="mt-1 text-xs text-slate-500">Only persisted transitions of the five supported pipeline flags are listed.</p></div><AlertTriangle size={17} className="text-amber-700" aria-hidden="true" /></div>
                        {eventItems.length ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[620px] border-collapse text-left text-xs"><thead><tr className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500"><th className="py-2 pr-3 font-semibold">Flag type</th><th className="px-3 py-2 font-semibold">Start</th><th className="px-3 py-2 font-semibold">End / state</th><th className="px-3 py-2 font-semibold">Duration</th><th className="px-3 py-2 font-semibold">Peak index</th></tr></thead><tbody>{eventItems.map((item) => <tr key={item.id} className="border-b border-slate-100 last:border-0"><td className="py-2.5 pr-3 font-medium text-slate-800">{EVENT_LABELS[item.eventType] || item.eventType}</td><td className="px-3 py-2.5 text-slate-600">{dateTime(item.startedAt)}</td><td className="px-3 py-2.5 text-slate-600">{item.endedAt ? dateTime(item.endedAt) : item.status === "active" ? "Active" : "Not recorded"}</td><td className="px-3 py-2.5 tabular-nums text-slate-600">{formatDuration(item.durationSeconds)}</td><td className="px-3 py-2.5 tabular-nums text-slate-600">{formatNumber(item.peakValue)}</td></tr>)}</tbody></table><p className="mt-3 text-[11px] text-slate-400">Event flags are algorithmic outputs, not clinical diagnoses. Events whose start time falls outside the selected date range are not included.</p></div> : <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No persisted event intervals are available in this session/range.</p>}
                        {eventCursor && <button type="button" onClick={() => loadMore("events")} disabled={moreLoading} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50"><ChevronDown size={14} aria-hidden="true" />{moreLoading ? "Loading…" : "Load older events"}</button>}
                      </section>

                      <section className="flex flex-col gap-2 rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-xs leading-5 text-cyan-950 sm:flex-row sm:items-start"><ShieldCheck size={15} className="mt-0.5 shrink-0" aria-hidden="true" /><p>Reports summarize retained, sampled payloads and event intervals received by the API. They are not complete raw-frame logs, diagnostic conclusions, or substitutes for clinical review.</p></section>
                    </>}
                  </>}
                </section>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
