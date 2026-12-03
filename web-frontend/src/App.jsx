import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import LoginPanel from "./components/LoginPanel.jsx";
import LiveDashboard from "./components/LiveDashboard.jsx";
import { ApiError, apiRequest, checkApiHealth } from "./lib/api.js";

const LandingPage = lazy(() => import("./components/LandingPage.jsx"));
const HistoryPage = lazy(() => import("./components/HistoryPage.jsx"));
const PatientManagementPage = lazy(() => import("./components/PatientManagementPage.jsx"));
const AdminUsersPage = lazy(() => import("./components/AdminUsersPage.jsx"));

function AppContent() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isMonitoringRoute = pathname === "/monitoring";
  const [auth, setAuth] = useState(null);
  const [loginPending, setLoginPending] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [apiAvailable, setApiAvailable] = useState(false);
  const [patients, setPatients] = useState([]);
  const [patientsLoading, setPatientsLoading] = useState(false);
  const [patientsError, setPatientsError] = useState("");
  const [selectedPatientId, setSelectedPatientId] = useState(null);
  const [live, setLive] = useState(null);
  const [livePatientId, setLivePatientId] = useState(null);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState("");
  const [liveErrorPatientId, setLiveErrorPatientId] = useState(null);
  const [sessionAction, setSessionAction] = useState(null);
  const [patientRefreshKey, setPatientRefreshKey] = useState(0);
  const [liveRefreshKey, setLiveRefreshKey] = useState(0);
  const liveRequestVersion = useRef(0);
  const sessionEndPending = useRef(false);
  const authenticatedHome = auth?.user?.role === "admin" ? "/admin/users" : "/monitoring";

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    async function pollHealth() {
      try {
        const result = await checkApiHealth(controller.signal);
        if (active) setApiAvailable(result.available);
      } catch {
        if (active) setApiAvailable(false);
      }
    }
    pollHealth();
    const interval = window.setInterval(pollHealth, 30_000);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (!auth?.token || auth.user?.role === "family") {
      setPatients([]);
      setSelectedPatientId(null);
      setLive(null);
      setLivePatientId(null);
      setLiveErrorPatientId(null);
      setPatientsLoading(false);
      setPatientsError("");
      return undefined;
    }

    let active = true;
    const controller = new AbortController();
    setPatientsLoading(true);
    setPatientsError("");
    apiRequest("/api/v1/patients?limit=100", { token: auth.token, signal: controller.signal })
      .then((result) => {
        if (!active) return;
        const items = Array.isArray(result.items) ? result.items : [];
        setPatients(items);
        setSelectedPatientId((current) => items.some((patient) => patient.id === current) ? current : items[0]?.id ?? null);
      })
      .catch((error) => {
        if (!active || error?.name === "AbortError") return;
        setPatientsError(error.message || "Patient records could not be loaded.");
        if (error instanceof ApiError && error.status === 401) setAuth(null);
      })
      .finally(() => {
        if (active) setPatientsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [auth?.token, patientRefreshKey]);

  useEffect(() => {
    const isClinicalStaff = auth?.user?.role === "doctor" || auth?.user?.role === "nurse";
    if (!auth?.token || !selectedPatientId || !isClinicalStaff || !isMonitoringRoute) {
      setLive(null);
      setLiveError("");
      setLivePatientId(null);
      setLiveErrorPatientId(null);
      setLiveLoading(false);
      return undefined;
    }

    let active = true;
    let firstRequest = true;
    let timer;
    const controller = new AbortController();
    setLive(null);
    setLiveError("");
    setLivePatientId(null);
    setLiveErrorPatientId(null);

    async function pollLiveState() {
      const requestVersion = liveRequestVersion.current;
      if (firstRequest) setLiveLoading(true);
      try {
        const result = await apiRequest(`/api/v1/patients/${encodeURIComponent(selectedPatientId)}/live`, {
          token: auth.token,
          signal: controller.signal,
        });
        if (!active || requestVersion !== liveRequestVersion.current) return;
        setLive({ ...result, clientReceivedAt: performance.now() });
        setLivePatientId(selectedPatientId);
        setLiveError("");
      } catch (error) {
        if (!active || requestVersion !== liveRequestVersion.current || error?.name === "AbortError") return;
        setLiveError(error.message || "Live state could not be refreshed.");
        setLiveErrorPatientId(selectedPatientId);
        if (error instanceof ApiError && error.status === 401) setAuth(null);
      } finally {
        if (active) {
          if (firstRequest) setLiveLoading(false);
          firstRequest = false;
          timer = window.setTimeout(pollLiveState, 3000);
        }
      }
    }

    pollLiveState();
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [auth?.token, auth?.user?.role, selectedPatientId, liveRefreshKey, isMonitoringRoute]);

  async function handleLogin(credentials) {
    setLoginPending(true);
    setLoginError("");
    try {
      const result = await apiRequest("/api/v1/auth/login", { method: "POST", body: credentials });
      if (!result?.accessToken || !result?.user) throw new Error("The login response did not include a valid staff session.");
      setAuth({ token: result.accessToken, user: result.user });
      setLoginError("");
      navigate(result.user.role === "admin" ? "/admin/users" : "/monitoring", { replace: true });
    } catch (error) {
      setLoginError(error.message || "Sign-in failed. Check the API and your credentials.");
    } finally {
      setLoginPending(false);
    }
  }

  async function handleLogout() {
    const token = auth?.token;
    setAuth(null);
    setSessionAction(null);
    setLoginError("");
    navigate("/login", { replace: true });
    if (!token) return;
    try {
      await apiRequest("/api/v1/auth/logout", { token, method: "POST", body: {} });
    } catch {
      setLoginError("You are signed out on this page. The server could not confirm token revocation; the token will expire automatically.");
    }
  }

  async function handleStartSession(cvSourceId) {
    if (!auth?.token || !selectedPatientId) return;
    setSessionAction({ pending: true });
    try {
      await apiRequest(`/api/v1/patients/${encodeURIComponent(selectedPatientId)}/sessions`, {
        token: auth.token,
        method: "POST",
        body: { cvSourceId },
      });
      setSessionAction({ success: "Session created. Waiting for actual feature data from the local Python pipeline." });
      setLiveRefreshKey((value) => value + 1);
    } catch (error) {
      setSessionAction({ error: error.message || "The monitoring session could not be started." });
    }
  }

  async function handleEndSession(sessionId) {
    if (!auth?.token || !sessionId || sessionEndPending.current) return;
    sessionEndPending.current = true;
    setSessionAction({ pending: true });
    try {
      const result = await apiRequest(`/api/v1/sessions/${encodeURIComponent(sessionId)}`, {
        token: auth.token,
        method: "PATCH",
        body: { status: "ended" },
      });
      const endedSession = result?.session;
      if (!endedSession || endedSession.id !== sessionId || endedSession.status !== "ended" || !endedSession.endedAt) {
        throw new Error("The API did not confirm that this monitoring session ended.");
      }
      liveRequestVersion.current += 1;
      setLive((current) => current ? {
        ...current,
        activeSession: null,
        latestState: null,
        clientReceivedAt: performance.now(),
      } : current);
      setSessionAction({ success: `Session ended at ${new Date(endedSession.endedAt).toLocaleTimeString()}.` });
    } catch (error) {
      setSessionAction({ error: error.message || "The monitoring session could not be ended." });
    } finally {
      sessionEndPending.current = false;
    }
  }

  function refreshLive() {
    setLiveRefreshKey((value) => value + 1);
    setPatientRefreshKey((value) => value + 1);
    checkApiHealth().then((result) => setApiAvailable(result.available)).catch(() => setApiAvailable(false));
  }

  function handlePatientSaved(patient) {
    setPatients((current) => [patient, ...current.filter((record) => record.id !== patient.id)]);
    setSelectedPatientId(patient.id);
    setPatientRefreshKey((value) => value + 1);
    setSessionAction(null);
  }

  function handlePatientArchived(patientId) {
    setPatients((current) => current.filter((patient) => patient.id !== patientId));
    setSelectedPatientId(null);
    setPatientRefreshKey((value) => value + 1);
    setSessionAction(null);
  }

  const handleSessionExpired = useCallback(() => {
    setAuth(null);
    setSessionAction(null);
    navigate("/login", { replace: true });
  }, [navigate]);

  return (
    <Routes>
      <Route path="/" element={auth ? <Navigate to={authenticatedHome} replace /> : (
        <Suspense fallback={<main aria-label="Loading overview" aria-busy="true" className="min-h-screen bg-[#080f0d]" />}>
          <LandingPage apiAvailable={apiAvailable} />
        </Suspense>
      )} />
      <Route path="/login" element={auth ? <Navigate to={authenticatedHome} replace /> : <LoginPanel onSubmit={handleLogin} pending={loginPending} error={loginError} />} />
      <Route path="/monitoring" element={auth ? auth.user.role === "admin" ? <Navigate to="/admin/users" replace /> : <LiveDashboard
        user={auth.user}
        token={auth.token}
        patients={patients}
        patientsLoading={patientsLoading}
        patientsError={patientsError}
        selectedPatientId={selectedPatientId}
        onSelectPatient={(patientId) => {
          setSelectedPatientId(patientId);
          setSessionAction(null);
        }}
        live={livePatientId === selectedPatientId ? live : null}
        liveLoading={liveLoading}
        liveError={liveErrorPatientId === selectedPatientId ? liveError : ""}
        apiAvailable={apiAvailable}
        onRefresh={refreshLive}
        onRefreshPatients={() => setPatientRefreshKey((value) => value + 1)}
        onLogout={handleLogout}
        onStartSession={handleStartSession}
        onEndSession={handleEndSession}
        sessionAction={sessionAction}
      /> : <Navigate to="/login" replace />} />
      <Route path="/history" element={auth ? ["doctor", "nurse"].includes(auth.user.role) ? <Suspense fallback={<div className="min-h-screen bg-[#f3f6fa] p-10 text-center text-sm text-slate-500">Loading history workspace…</div>}><HistoryPage
        user={auth.user}
        token={auth.token}
        patients={patients}
        patientsLoading={patientsLoading}
        patientsError={patientsError}
        selectedPatientId={selectedPatientId}
        onSelectPatient={setSelectedPatientId}
        onLogout={handleLogout}
        onSessionExpired={handleSessionExpired}
        apiAvailable={apiAvailable}
      /></Suspense> : <Navigate to={authenticatedHome} replace /> : <Navigate to="/login" replace />} />
      <Route path="/patients" element={auth ? ["admin", "doctor", "nurse"].includes(auth.user.role) ? <Suspense fallback={<div className="min-h-screen bg-[#f3f6fa] p-10 text-center text-sm text-slate-500">Loading patient records…</div>}><PatientManagementPage
        user={auth.user}
        token={auth.token}
        patients={patients}
        patientsLoading={patientsLoading}
        patientsError={patientsError}
        selectedPatientId={selectedPatientId}
        onSelectPatient={setSelectedPatientId}
        onPatientSaved={handlePatientSaved}
        onPatientArchived={handlePatientArchived}
        onRefreshPatients={() => setPatientRefreshKey((value) => value + 1)}
        onLogout={handleLogout}
        onSessionExpired={handleSessionExpired}
        apiAvailable={apiAvailable}
      /></Suspense> : <Navigate to={authenticatedHome} replace /> : <Navigate to="/login" replace />} />
      <Route path="/admin/users" element={auth ? auth.user.role === "admin" ? <Suspense fallback={<div className="min-h-screen bg-[#f3f6fa] p-10 text-center text-sm text-slate-500">Loading account management…</div>}><AdminUsersPage
        user={auth.user}
        token={auth.token}
        apiAvailable={apiAvailable}
        onLogout={handleLogout}
        onSessionExpired={handleSessionExpired}
      /></Suspense> : <Navigate to={authenticatedHome} replace /> : <Navigate to="/login" replace />} />
      <Route path="*" element={<Navigate to={auth ? authenticatedHome : "/"} replace />} />
    </Routes>
  );
}

export default function App() {
  return <BrowserRouter><AppContent /></BrowserRouter>;
}
