import { KeyRound, LogOut, Plus, RefreshCw, ShieldCheck, UserPlus, Users, Wifi, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { ApiError, apiRequest } from "../lib/api.js";
import WorkspaceNav from "./WorkspaceNav.jsx";

const EMPTY_FORM = { displayName: "", email: "", password: "", confirmPassword: "", role: "doctor" };
const ROLE_LABELS = { admin: "Administrator", doctor: "Doctor", nurse: "Nurse", family: "Family" };

export default function AdminUsersPage({ user, token, apiAvailable, onLogout, onSessionExpired }) {
  const [users, setUsers] = useState([]);
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!token || user?.role !== "admin") return undefined;
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    apiRequest("/api/v1/auth/users", { token, signal: controller.signal })
      .then((result) => {
        if (!active) return;
        setUsers(Array.isArray(result.items) ? result.items : []);
        setTruncated(Boolean(result.truncated));
      })
      .catch((loadError) => {
        if (!active || loadError?.name === "AbortError") return;
        setError(loadError.message || "Account list could not be loaded.");
        if (loadError instanceof ApiError && loadError.status === 401) onSessionExpired();
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [token, user?.role, onSessionExpired, refreshKey]);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (form.password !== form.confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    setSaving(true);
    try {
      const result = await apiRequest("/api/v1/auth/register", {
        token,
        method: "POST",
        body: {
          displayName: form.displayName,
          email: form.email,
          password: form.password,
          role: form.role,
        },
      });
      const created = result.user;
      setUsers((current) => [created, ...current.filter((account) => account.id !== created.id)].slice(0, 200));
      setForm(EMPTY_FORM);
      setNotice(`Provisioned ${ROLE_LABELS[created.role] || created.role} account for ${created.displayName}.`);
    } catch (saveError) {
      setError(saveError.message || "The account could not be created.");
      if (saveError instanceof ApiError && saveError.status === 401) onSessionExpired();
    } finally {
      setSaving(false);
    }
  }

  function change(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  return (
    <div className="clinical-shell min-h-screen">
      <WorkspaceNav user={user} onLogout={onLogout} />
      <main className="min-w-0 lg:ml-[252px]">
        <header className="sticky top-0 z-10 flex min-h-[82px] items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-7 xl:px-9">
          <div><p className="text-xs font-medium text-slate-500">Administrator workspace</p><h1 className="mt-0.5 text-lg font-semibold tracking-tight">User management</h1></div>
          <div className="flex items-center gap-2"><span className="hidden items-center gap-2 rounded-full border border-slate-200 px-2.5 py-1 text-xs font-semibold sm:inline-flex">{apiAvailable ? <><Wifi size={13} aria-hidden="true" />API reachable</> : <><WifiOff size={13} aria-hidden="true" />API unavailable</>}</span><button type="button" onClick={onLogout} className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 lg:hidden" aria-label="Sign out"><LogOut size={16} aria-hidden="true" /></button></div>
        </header>
        <div className="mx-auto max-w-[1450px] px-4 py-6 sm:px-7 xl:px-9">
          <div className="mb-6"><p className="text-xs font-semibold uppercase tracking-[0.15em] text-cyan-800">Restricted to administrators</p><h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Provision accounts</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">There is no public self-registration. Passwords are sent once to the authenticated API for hashing and are not shown in the account list or saved in this page after submission.</p></div>
          {error && <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</div>}
          {notice && <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{notice}</div>}
          <div className="grid gap-5 xl:grid-cols-[minmax(320px,0.8fr)_minmax(0,1.2fr)]">
            <form onSubmit={submit} className="h-fit rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-4"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-50 text-cyan-800"><UserPlus size={18} aria-hidden="true" /></span><div><h3 className="text-sm font-semibold text-slate-950">Create account</h3><p className="mt-0.5 text-xs text-slate-500">Administrator provisioned</p></div></div>
              <div className="mt-5 space-y-4">
                <label className="block text-sm font-medium text-slate-700">Display name<input value={form.displayName} onChange={(event) => change("displayName", event.target.value)} required minLength={2} maxLength={80} autoComplete="name" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100" /></label>
                <label className="block text-sm font-medium text-slate-700">Email address<input type="email" value={form.email} onChange={(event) => change("email", event.target.value)} required maxLength={254} autoComplete="email" autoCapitalize="none" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100" /></label>
                <label className="block text-sm font-medium text-slate-700">Role<select value={form.role} onChange={(event) => change("role", event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100">{Object.entries(ROLE_LABELS).map(([role, label]) => <option key={role} value={role}>{label}</option>)}</select></label>
                <label className="block text-sm font-medium text-slate-700">Temporary password<input type="password" value={form.password} onChange={(event) => change("password", event.target.value)} required minLength={12} maxLength={128} autoComplete="new-password" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100" /><span className="mt-1 block text-[11px] font-normal text-slate-500">At least 12 characters; no more than 72 UTF-8 bytes.</span></label>
                <label className="block text-sm font-medium text-slate-700">Confirm temporary password<input type="password" value={form.confirmPassword} onChange={(event) => change("confirmPassword", event.target.value)} required minLength={12} maxLength={128} autoComplete="new-password" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100" /></label>
              </div>
              <button type="submit" disabled={saving} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#113554] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0c2942] disabled:cursor-not-allowed disabled:opacity-50"><Plus size={15} aria-hidden="true" />{saving ? "Creating account…" : "Create account"}</button>
              <p className="mt-3 flex items-start gap-2 text-[11px] leading-5 text-slate-500"><KeyRound size={13} className="mt-0.5 shrink-0" aria-hidden="true" />The backend hashes passwords with bcrypt. Account disabling, password reset, and audit-log screens are not implemented yet.</p>
            </form>

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700"><Users size={18} aria-hidden="true" /></span><div><h3 className="text-sm font-semibold text-slate-950">Active accounts</h3><p className="mt-0.5 text-xs text-slate-500">Email and role visible only to administrators</p></div></div><button type="button" onClick={() => setRefreshKey((value) => value + 1)} className="flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50" aria-label="Refresh account list"><RefreshCw size={13} aria-hidden="true" />Refresh</button></div>
              {loading ? <p className="py-8 text-center text-sm text-slate-500">Loading active accounts…</p> : users.length ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[480px] border-collapse text-left text-xs"><thead><tr className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500"><th className="py-2 pr-3 font-semibold">Name</th><th className="px-3 py-2 font-semibold">Email</th><th className="px-3 py-2 font-semibold">Role</th></tr></thead><tbody>{users.map((account) => <tr key={account.id} className="border-b border-slate-100 last:border-0"><td className="py-3 pr-3 font-medium text-slate-800">{account.displayName}</td><td className="px-3 py-3 text-slate-600">{account.email}</td><td className="px-3 py-3"><span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold capitalize text-slate-600">{ROLE_LABELS[account.role] || account.role}</span></td></tr>)}</tbody></table>{truncated && <p className="mt-3 text-xs text-amber-800">Only the first 200 active accounts are shown; use a direct database-admin workflow for larger lists.</p>}</div> : <div className="py-8 text-center"><ShieldCheck size={22} className="mx-auto text-slate-400" aria-hidden="true" /><p className="mt-3 text-sm font-medium text-slate-700">No active accounts returned</p><p className="mt-1 text-xs text-slate-500">Create a provisioned account using the form.</p></div>}
            </section>
          </div>
          <p className="mt-5 rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-xs leading-5 text-cyan-950">The bootstrap administrator is created separately with the guarded local CLI. Public registration remains disabled; all requested account creation is protected server-side by the admin role.</p>
        </div>
      </main>
    </div>
  );
}
