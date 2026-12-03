import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Edit3,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Users,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, apiRequest } from "../lib/api.js";
import WorkspaceNav from "./WorkspaceNav.jsx";

const EMPTY_FORM = {
  patientRef: "",
  displayName: "",
  age: "",
  admissionDate: "",
  admissionReason: "",
  assignedDoctorId: "",
  assignedNurseIds: [],
  bedLabel: "",
};

function formFromPatient(patient, staff, currentUser) {
  return {
    patientRef: patient?.patientRef || "",
    displayName: patient?.displayName || "",
    age: patient?.age === undefined ? "" : String(patient.age),
    admissionDate: patient?.admissionDate ? new Date(patient.admissionDate).toISOString().slice(0, 10) : "",
    admissionReason: patient?.admissionReason || "",
    assignedDoctorId: patient?.assignedDoctorId || (currentUser?.role === "doctor" ? currentUser.id : staff.find((person) => person.role === "doctor")?.id || ""),
    assignedNurseIds: patient?.assignedNurseIds || [],
    bedLabel: patient?.bedLabel || "",
  };
}

function formatDate(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date) : "Unknown date";
}

function SummaryField({ label, children }) {
  return <div className="rounded-xl bg-slate-50 p-3"><p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500">{label}</p><p className="mt-1 text-sm text-slate-800">{children || "Not recorded"}</p></div>;
}

export default function PatientManagementPage({
  user,
  token,
  patients,
  patientsLoading,
  patientsError,
  selectedPatientId,
  onSelectPatient,
  onPatientSaved,
  onPatientArchived,
  onRefreshPatients,
  onLogout,
  onSessionExpired,
  apiAvailable,
}) {
  const canView = ["admin", "doctor", "nurse"].includes(user?.role);
  const canEdit = user?.role === "admin" || user?.role === "doctor";
  const isClinicalStaff = user?.role === "doctor" || user?.role === "nurse";
  const selectedPatient = patients.find((patient) => patient.id === selectedPatientId) || null;
  const [mode, setMode] = useState("view");
  const [form, setForm] = useState(EMPTY_FORM);
  const [query, setQuery] = useState("");
  const [staff, setStaff] = useState([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffError, setStaffError] = useState("");
  const [liveRecord, setLiveRecord] = useState(null);
  const [liveLoading, setLiveLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const live = liveRecord?.patientId === selectedPatientId ? liveRecord.data ?? null : null;
  const liveError = liveRecord?.patientId === selectedPatientId ? liveRecord.error ?? "" : "";

  const filteredPatients = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return patients;
    return patients.filter((patient) => [patient.patientRef, patient.displayName, patient.bedLabel].some((value) => String(value || "").toLowerCase().includes(needle)));
  }, [patients, query]);

  useEffect(() => {
    if (!token || !canView) {
      setStaff([]);
      setStaffLoading(false);
      return undefined;
    }
    let active = true;
    const controller = new AbortController();
    setStaffLoading(true);
    setStaffError("");
    apiRequest("/api/v1/auth/staff-directory", { token, signal: controller.signal })
      .then((result) => { if (active) setStaff(Array.isArray(result.items) ? result.items : []); })
      .catch((loadError) => {
        if (!active || loadError?.name === "AbortError") return;
        setStaffError(loadError.message || "Staff assignments could not be loaded.");
        if (loadError instanceof ApiError && loadError.status === 401) onSessionExpired();
      })
      .finally(() => { if (active) setStaffLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [token, canView, onSessionExpired]);

  useEffect(() => {
    if (mode === "view") setForm(formFromPatient(selectedPatient, staff, user));
  }, [selectedPatient, staff, user, mode]);

  useEffect(() => {
    if (!token || !selectedPatient || !isClinicalStaff) {
      setLiveRecord(null);
      setLiveLoading(false);
      return undefined;
    }
    let active = true;
    const controller = new AbortController();
    setLiveLoading(true);
    setLiveRecord(null);
    apiRequest(`/api/v1/patients/${encodeURIComponent(selectedPatient.id)}/live`, { token, signal: controller.signal })
      .then((result) => { if (active) setLiveRecord({ patientId: selectedPatient.id, data: result }); })
      .catch((loadError) => {
        if (!active || loadError?.name === "AbortError") return;
        setLiveRecord({ patientId: selectedPatient.id, error: loadError.message || "Current session status is unavailable." });
        if (loadError instanceof ApiError && loadError.status === 401) onSessionExpired();
      })
      .finally(() => { if (active) setLiveLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [token, selectedPatient?.id, isClinicalStaff, onSessionExpired]);

  function startCreate() {
    onSelectPatient(null);
    setForm(formFromPatient(null, staff, user));
    setMode("create");
    setError("");
    setNotice("");
  }

  function startEdit() {
    if (!selectedPatient || !canEdit) return;
    setForm(formFromPatient(selectedPatient, staff, user));
    setMode("edit");
    setError("");
    setNotice("");
  }

  function cancelEdit() {
    setMode("view");
    setError("");
    if (mode === "create") setForm(formFromPatient(selectedPatient, staff, user));
  }

  function updateField(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  function toggleNurse(id) {
    setForm((current) => ({
      ...current,
      assignedNurseIds: current.assignedNurseIds.includes(id)
        ? current.assignedNurseIds.filter((value) => value !== id)
        : [...current.assignedNurseIds, id],
    }));
  }

  async function submitForm(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const body = {
      patientRef: form.patientRef.trim().toUpperCase(),
      displayName: form.displayName.trim(),
      age: Number(form.age),
      admissionDate: form.admissionDate,
      admissionReason: form.admissionReason.trim() || null,
      assignedDoctorId: form.assignedDoctorId,
      assignedNurseIds: form.assignedNurseIds,
      bedLabel: form.bedLabel.trim() || null,
    };
    try {
      const saved = mode === "create"
        ? await apiRequest("/api/v1/patients", { token, method: "POST", body })
        : await apiRequest(`/api/v1/patients/${encodeURIComponent(selectedPatient.id)}`, {
          token,
          method: "PATCH",
          body: Object.fromEntries(Object.entries(body).filter(([key]) => key !== "patientRef")),
        });
      const patient = saved.patient;
      onPatientSaved(patient);
      setMode("view");
      setNotice(mode === "create" ? "Patient record created and assigned." : "Patient record updated.");
    } catch (saveError) {
      setError(saveError.message || "Patient record could not be saved.");
      if (saveError instanceof ApiError && saveError.status === 401) onSessionExpired();
    } finally {
      setSaving(false);
    }
  }

  async function archivePatient() {
    if (!selectedPatient || user?.role !== "admin") return;
    const confirmed = window.confirm(`Archive patient ${selectedPatient.patientRef}? This is a soft archive; saved monitoring history is retained.`);
    if (!confirmed) return;
    setArchiving(true);
    setError("");
    setNotice("");
    try {
      await apiRequest(`/api/v1/patients/${encodeURIComponent(selectedPatient.id)}`, { token, method: "DELETE" });
      onPatientArchived(selectedPatient.id);
      setNotice(`Patient ${selectedPatient.patientRef} archived. Historical records are retained.`);
    } catch (archiveError) {
      setError(archiveError.message || "Patient could not be archived.");
      if (archiveError instanceof ApiError && archiveError.status === 401) onSessionExpired();
    } finally {
      setArchiving(false);
    }
  }

  const assignmentName = (id) => staff.find((person) => person.id === id)?.displayName || "Assigned staff record";

  return (
    <div className="clinical-shell min-h-screen">
      <WorkspaceNav user={user} onLogout={onLogout} />
      <main className="min-w-0 lg:ml-[252px]">
        <header className="sticky top-0 z-10 flex min-h-[82px] items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-7 xl:px-9">
          <div><p className="text-xs font-medium text-slate-500">Workspace</p><h1 className="mt-0.5 text-lg font-semibold tracking-tight">Patient records</h1></div>
          <div className="flex items-center gap-2"><span className="hidden items-center gap-2 rounded-full border border-slate-200 px-2.5 py-1 text-xs font-semibold sm:inline-flex">{apiAvailable ? <><Wifi size={13} aria-hidden="true" />API reachable</> : <><WifiOff size={13} aria-hidden="true" />API unavailable</>}</span><button type="button" onClick={onLogout} className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 lg:hidden" aria-label="Sign out"><LogOut size={16} aria-hidden="true" /></button></div>
        </header>
        <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-7 xl:px-9">
          <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-cyan-800">Role-scoped directory</p><h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Patient management</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">Only minimum patient fields are collected. Doctors and administrators can edit; nurses have read-only patient-record access.</p></div>{canEdit && <button type="button" onClick={startCreate} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#113554] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0c2942]"><Plus size={16} aria-hidden="true" />Add patient</button>}</div>
          {patientsError && <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{patientsError}</div>}
          {staffError && <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="alert">Staff assignment options unavailable: {staffError}</div>}
          {error && <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</div>}
          {notice && <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{notice}</div>}
          {!canView ? <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950">Patient records are not available to this account role. No patient query was made.</section> : (
            <div className="grid min-w-0 gap-5 xl:grid-cols-[330px_minmax(0,1fr)]">
              <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between gap-2"><div><h3 className="text-sm font-semibold text-slate-950">Visible patient records</h3><p className="mt-1 text-xs text-slate-500">{patients.length} assigned/active record{patients.length === 1 ? "" : "s"}</p></div><button type="button" onClick={onRefreshPatients} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Refresh patient records"><RefreshCw size={15} aria-hidden="true" /></button></div>
                <label className="mt-4 block"><span className="sr-only">Search patient records</span><div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3"><Search size={14} className="text-slate-400" aria-hidden="true" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search ref, alias, bed" className="min-w-0 flex-1 bg-transparent py-2.5 text-xs outline-none" /></div></label>
                {patientsLoading && patients.length === 0 ? <p className="mt-5 text-sm text-slate-500">Loading records…</p> : filteredPatients.length === 0 ? <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">{patients.length ? "No records match this search." : "No patient records are available for this account."}</div> : <div className="mt-3 max-h-[650px] space-y-1.5 overflow-auto">{filteredPatients.map((patient) => {
                  const selected = patient.id === selectedPatientId;
                  return <button type="button" key={patient.id} onClick={() => { onSelectPatient(patient.id); setMode("view"); setError(""); setNotice(""); }} className={`w-full rounded-xl border px-3 py-3 text-left transition ${selected ? "border-cyan-200 bg-cyan-50" : "border-transparent hover:bg-slate-50"}`} aria-current={selected ? "true" : undefined}><span className="flex items-center justify-between gap-2"><span className="text-sm font-semibold text-slate-850">{patient.patientRef}</span>{patient.bedLabel && <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] text-slate-500">{patient.bedLabel}</span>}</span><span className="mt-1 block truncate text-xs text-slate-500">{patient.displayName} · age {patient.age}</span></button>;
                })}</div>}
              </aside>

              <section className="min-w-0">
                {mode === "create" || mode === "edit" ? (
                  <form onSubmit={submitForm} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                    <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4"><div><p className="text-xs font-semibold uppercase tracking-[0.13em] text-cyan-800">Minimum patient fields</p><h3 className="mt-1 text-lg font-semibold">{mode === "create" ? "Add patient record" : `Edit ${selectedPatient?.patientRef}`}</h3></div><button type="button" onClick={cancelEdit} className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50" aria-label="Cancel editing"><X size={16} aria-hidden="true" /></button></div>
                    <div className="mt-5 grid gap-4 sm:grid-cols-2">
                      <label className="text-sm font-medium text-slate-700">Patient reference<input value={form.patientRef} onChange={(event) => updateField("patientRef", event.target.value)} required maxLength={32} readOnly={mode === "edit"} pattern="[A-Za-z0-9][A-Za-z0-9_-]*" title="Use letters, digits, underscore or hyphen; must match patient_id in the pipeline payload." className={`mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100 ${mode === "edit" ? "bg-slate-100 text-slate-500" : "bg-white"}`} /><span className="mt-1 block text-[11px] font-normal text-slate-500">Must match the CV payload's patient_id; it cannot be changed after creation.</span></label>
                      <label className="text-sm font-medium text-slate-700">Display name or alias<input value={form.displayName} onChange={(event) => updateField("displayName", event.target.value)} required maxLength={120} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100" /></label>
                      <label className="text-sm font-medium text-slate-700">Age (years)<input type="number" min="0" max="120" step="1" value={form.age} onChange={(event) => updateField("age", event.target.value)} required className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100" /></label>
                      <label className="text-sm font-medium text-slate-700">Admission date<input type="date" value={form.admissionDate} onChange={(event) => updateField("admissionDate", event.target.value)} required className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100" /></label>
                      <label className="text-sm font-medium text-slate-700 sm:col-span-2">Admission reason (optional)<textarea value={form.admissionReason} onChange={(event) => updateField("admissionReason", event.target.value)} maxLength={500} rows={2} className="mt-1.5 w-full resize-y rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100" /></label>
                      <label className="text-sm font-medium text-slate-700">Assigned doctor<select value={form.assignedDoctorId} onChange={(event) => updateField("assignedDoctorId", event.target.value)} required disabled={staffLoading} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100 disabled:opacity-60"><option value="">Select an active doctor</option>{staff.filter((person) => person.role === "doctor").map((person) => <option key={person.id} value={person.id}>{person.displayName}</option>)}</select></label>
                      <label className="text-sm font-medium text-slate-700">Bed label (optional)<input value={form.bedLabel} onChange={(event) => updateField("bedLabel", event.target.value)} maxLength={50} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100" /></label>
                      <fieldset className="sm:col-span-2"><legend className="text-sm font-medium text-slate-700">Assigned nurses (optional, up to 20)</legend><div className="mt-2 grid gap-2 sm:grid-cols-2">{staff.filter((person) => person.role === "nurse").map((person) => <label key={person.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"><input type="checkbox" checked={form.assignedNurseIds.includes(person.id)} onChange={() => toggleNurse(person.id)} className="h-4 w-4 accent-cyan-800" />{person.displayName}</label>)}{!staffLoading && staff.filter((person) => person.role === "nurse").length === 0 && <p className="text-xs text-slate-500">No active nurse accounts are available for assignment.</p>}</div></fieldset>
                    </div>
                    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4"><p className="text-[11px] leading-5 text-slate-500">No government ID, address, photograph, insurance, or unsupported medical measurement is collected here.</p><div className="flex gap-2"><button type="button" onClick={cancelEdit} className="rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button><button type="submit" disabled={saving || staffLoading || !form.assignedDoctorId} className="inline-flex items-center gap-2 rounded-lg bg-[#113554] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0c2942] disabled:cursor-not-allowed disabled:opacity-50"><Save size={15} aria-hidden="true" />{saving ? "Saving…" : "Save patient"}</button></div></div>
                  </form>
                ) : selectedPatient ? (
                  <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                    <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start"><div><p className="text-xs font-semibold uppercase tracking-[0.13em] text-cyan-800">Patient record</p><h3 className="mt-1 text-xl font-semibold tracking-tight text-slate-950">{selectedPatient.patientRef} · {selectedPatient.displayName}</h3><p className="mt-1 text-sm text-slate-500">Record updated {formatDate(selectedPatient.updatedAt)}</p></div><div className="flex flex-wrap gap-2">{isClinicalStaff && <><Link to="/monitoring" className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Open live monitor</Link><Link to="/history" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"><CalendarClock size={14} aria-hidden="true" />History</Link></>}{canEdit && <button type="button" onClick={startEdit} className="inline-flex items-center gap-1.5 rounded-lg bg-[#113554] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0c2942]"><Edit3 size={14} aria-hidden="true" />Edit</button>}{user?.role === "admin" && <button type="button" onClick={archivePatient} disabled={archiving} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-50 disabled:opacity-50"><AlertTriangle size={14} aria-hidden="true" />{archiving ? "Archiving…" : "Archive"}</button>}</div></div>
                    <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3"><SummaryField label="Age">{selectedPatient.age} years</SummaryField><SummaryField label="Admission date">{formatDate(selectedPatient.admissionDate)}</SummaryField><SummaryField label="Bed">{selectedPatient.bedLabel}</SummaryField><SummaryField label="Assigned doctor">{assignmentName(selectedPatient.assignedDoctorId)}</SummaryField><SummaryField label="Assigned nurses">{selectedPatient.assignedNurseIds?.length ? selectedPatient.assignedNurseIds.map(assignmentName).join(", ") : "None assigned"}</SummaryField><SummaryField label="Admission reason">{selectedPatient.admissionReason}</SummaryField></div>
                    {isClinicalStaff && <section className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4"><div className="flex items-start justify-between gap-3"><div><h4 className="text-sm font-semibold text-slate-900">Current monitoring session</h4><p className="mt-1 text-xs text-slate-500">Status is requested from the assigned-patient live API; no status is inferred from this record.</p></div><span className="inline-flex items-center gap-1.5 text-xs text-slate-500"><ShieldCheck size={14} className="text-cyan-700" aria-hidden="true" />{liveLoading ? "Checking…" : liveError ? "Unavailable" : "API response"}</span></div>{liveError ? <p className="mt-3 text-sm text-rose-800">{liveError}</p> : liveLoading ? <p className="mt-3 text-sm text-slate-500">Checking current session state…</p> : live?.activeSession ? <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm"><span className="font-semibold capitalize text-slate-900">{live.activeSession.status}</span><span className="text-slate-600">Source: {live.activeSession.cvSourceId}</span><span className="text-slate-600">Started: {formatDate(live.activeSession.startedAt)}</span><span className="text-slate-600">Feature data: {live.latestState?.snapshotIsStale === false ? "fresh" : live.latestState?.snapshot ? "stale" : "not received"}</span></div> : <p className="mt-3 text-sm text-slate-500">No active monitoring-session record was returned.</p>}</section>}
                    <div className="mt-5 rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-xs leading-5 text-cyan-950"><CheckCircle2 size={14} className="mr-2 inline" aria-hidden="true" />Patient access is enforced by the backend. A nurse may view assigned records but cannot create, edit, assign, or archive them.</div>
                  </article>
                ) : <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm"><Users size={23} className="mx-auto text-slate-400" aria-hidden="true" /><h3 className="mt-3 text-base font-semibold">Choose a patient record</h3><p className="mt-1 text-sm text-slate-500">Select an assigned patient, or create a record if your role permits it.</p>{canEdit && <button type="button" onClick={startCreate} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#113554] px-4 py-2.5 text-sm font-semibold text-white"><Plus size={15} aria-hidden="true" />Add patient</button>}</section>}
              </section>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
