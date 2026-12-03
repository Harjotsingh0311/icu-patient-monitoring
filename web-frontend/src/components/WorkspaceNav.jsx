import { Activity, CalendarClock, LogOut, ShieldCheck, Users } from "lucide-react";
import { NavLink } from "react-router-dom";
import BrandMark from "./BrandMark.jsx";

function initials(user) {
  return (user?.displayName || user?.email || "FE")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export default function WorkspaceNav({ user, onLogout }) {
  const isAdmin = user?.role === "admin";
  const isClinicalStaff = user?.role === "doctor" || user?.role === "nurse";
  const hasPatientAccess = isAdmin || isClinicalStaff;
  const desktopClass = ({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${isActive ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"}`;
  const mobileClass = ({ isActive }) => `flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${isActive ? "border-[#113554] bg-[#113554] text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`;

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[252px] flex-col bg-[#102b46] text-white lg:flex">
        <div className="flex h-[82px] items-center gap-3 border-b border-white/10 px-6">
          <BrandMark />
          <div><p className="mt-0.5 text-[11px] text-slate-400">ICU monitoring</p></div>
        </div>
        <nav className="space-y-1 px-4 pt-7" aria-label="Workspace">
          <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Workspace</p>
          {!isAdmin && <NavLink to="/monitoring" className={desktopClass}><Activity size={17} aria-hidden="true" />{user?.role === "family" ? "Family summary" : "Live monitoring"}</NavLink>}
          {hasPatientAccess && <NavLink to="/patients" className={desktopClass}><Users size={17} aria-hidden="true" />Patient records</NavLink>}
          {isClinicalStaff && <NavLink to="/history" className={desktopClass}><CalendarClock size={17} aria-hidden="true" />History & reports</NavLink>}
          {isAdmin && <NavLink to="/admin/users" className={desktopClass}><ShieldCheck size={17} aria-hidden="true" />User management</NavLink>}
        </nav>
        <div className="mt-auto border-t border-white/10 p-4">
          <div className="flex items-center gap-3 px-2 py-3"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-cyan-100 text-xs font-bold text-[#102b46]">{initials(user)}</span><div className="min-w-0"><p className="truncate text-sm font-semibold">{user?.displayName || user?.email}</p><p className="mt-0.5 text-[11px] capitalize text-slate-400">{user?.role}</p></div></div>
          <button type="button" onClick={onLogout} className="mt-2 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-300 hover:bg-white/10 hover:text-white"><LogOut size={16} aria-hidden="true" />Sign out</button>
        </div>
      </aside>
      <nav className="mb-4 flex flex-wrap gap-2 lg:hidden" aria-label="Workspace">
        {!isAdmin && <NavLink to="/monitoring" className={mobileClass}><Activity size={14} aria-hidden="true" />{user?.role === "family" ? "Summary" : "Monitor"}</NavLink>}
        {hasPatientAccess && <NavLink to="/patients" className={mobileClass}><Users size={14} aria-hidden="true" />Patients</NavLink>}
        {isClinicalStaff && <NavLink to="/history" className={mobileClass}><CalendarClock size={14} aria-hidden="true" />History</NavLink>}
        {isAdmin && <NavLink to="/admin/users" className={mobileClass}><ShieldCheck size={14} aria-hidden="true" />Accounts</NavLink>}
      </nav>
    </>
  );
}
