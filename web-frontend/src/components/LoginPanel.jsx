import { Activity, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import BrandMark from "./BrandMark.jsx";

export default function LoginPanel({ onSubmit, pending, error }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  function handleSubmit(event) {
    event.preventDefault();
    onSubmit({ email, password });
  }

  return (
    <main className="auth-shell min-h-screen px-4 py-10 sm:px-6">
      <div className="mx-auto grid min-h-[calc(100vh-5rem)] max-w-6xl overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-[0_30px_90px_-55px_rgba(15,23,42,0.38)] lg:grid-cols-[1.1fr_0.9fr]">
        <section className="relative hidden flex-col justify-between overflow-hidden bg-[#102b46] p-10 text-white lg:flex xl:p-14">
          <div className="absolute -right-24 -top-20 h-80 w-80 rounded-full border border-white/10" aria-hidden="true" />
          <div className="absolute -right-12 -top-8 h-56 w-56 rounded-full border border-white/10" aria-hidden="true" />
          <div className="relative z-10 flex items-center gap-3">
            <BrandMark />
          </div>
          <div className="relative z-10 max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-200">Clinical monitoring workspace</p>
            <h1 className="mt-5 text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">Precision in observation. Intelligence in every detail.</h1>
            <p className="mt-5 max-w-lg text-sm leading-7 text-slate-300">
              Authenticated access to live session state, gaze estimates, and algorithmic indices from the existing local computer-vision process.
            </p>
          </div>
          <p className="relative z-10 max-w-md text-xs leading-5 text-slate-400">
            Research and software-engineering prototype. Not a diagnostic system or a substitute for clinical judgment.
          </p>
        </section>

        <section className="flex items-center justify-center px-6 py-10 sm:px-10 lg:px-12">
          <div className="w-full max-w-sm">
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#102b46] text-cyan-200">
                <Activity size={20} aria-hidden="true" />
              </span>
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-slate-700">Face + Eye</span>
            </div>
            <div className="mb-8">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-700">Secure workspace access</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Secure Workspace Login</h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">Sign in to access your authorised workspace.</p>
              <Link to="/" className="mt-3 inline-flex text-xs font-semibold text-cyan-800 hover:text-cyan-950">Back to overview</Link>
            </div>

            <form className="space-y-5" onSubmit={handleSubmit}>
              <label className="block text-sm font-medium text-slate-700">
                Email address
                <input
                  autoComplete="username"
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100"
                  type="email"
                  name="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  maxLength={254}
                  autoCapitalize="none"
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Password
                <span className="relative mt-2 block"><input autoComplete="current-password" className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 pr-11 text-sm outline-none transition placeholder:text-slate-400 focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100" type={showPassword ? "text" : "password"} name="password" value={password} onChange={(event) => setPassword(event.target.value)} required maxLength={128} /><button type="button" onClick={() => setShowPassword((visible) => !visible)} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-400 hover:text-cyan-300" aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>
              </label>

              {error && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm leading-5 text-rose-800" role="alert">
                  {error}
                </p>
              )}

              <button
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#113554] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0c2942] focus:outline-none focus:ring-4 focus:ring-cyan-200 disabled:cursor-not-allowed disabled:opacity-60"
                type="submit"
                disabled={pending}
              >
                <LockKeyhole size={16} aria-hidden="true" />
                {pending ? "Signing in…" : "Sign In"}
              </button>
            </form>

            <div className="mt-7 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-5 text-slate-600">
              Access tokens are held in page memory only and are cleared on sign-out or refresh. Monitoring data appears only when the backend returns a real stored snapshot.
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
