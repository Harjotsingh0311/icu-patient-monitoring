import { Activity, ArrowRight, Brain, CheckCircle2, Eye, Focus, LockKeyhole, ScanFace, ShieldCheck, Waves, Zap } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import BrandMark from "./BrandMark.jsx";
import "../homepage-refinement.css";
import CinematicHero from "./CinematicHero.jsx";

const technology = [[ScanFace, "Facial analysis", "Face-derived observations and distress-related computational indicators from the existing CV pipeline."], [Eye, "Eye intelligence", "Gaze direction, gaze dynamics and eye-contact observations when the pipeline provides them."], [Activity, "Behavioural indicators", "Observed states and episode flags are presented as pipeline output, never independent diagnoses."]];
const indicators = [[Brain, "Global distress", "Composite pipeline indicator"], [Focus, "Pain index", "Algorithmic observation"], [Eye, "Fear index", "Algorithmic observation"], [Waves, "Fatigue index", "Algorithmic observation"], [Zap, "Agitation index", "Algorithmic observation"], [Activity, "Tension index", "Algorithmic observation"]];
const flow = ["Camera frames", "Local L2CS-Net + CV", "FastAPI authenticated ingress", "Express API + MongoDB", "React live workspace"];
function SectionTitle({ eyebrow, title, copy }) { return <div className="section-title"><p>{eyebrow}</p><h2>{title}</h2>{copy && <span>{copy}</span>}</div>; }

function useChapterMotion(rootRef) {
  useEffect(() => {
    const sections = [...rootRef.current.querySelectorAll(".scroll-chapter")];
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame;

    function renderProgress() {
      frame = undefined;
      const viewportHeight = window.innerHeight;
      const progress = sections.map((section) => {
        const { top, height } = section.getBoundingClientRect();
        const distance = Math.min(height, viewportHeight) * 0.75;
        return Math.max(0, Math.min(1, (viewportHeight - top) / Math.max(1, distance)));
      });

      sections.forEach((section, index) => {
        section.style.setProperty("--chapter-progress", progress[index].toFixed(3));
      });
    }

    function requestUpdate() {
      if (frame === undefined) frame = window.requestAnimationFrame(renderProgress);
    }

    function stop() {
      window.removeEventListener("scroll", requestUpdate);
      window.removeEventListener("resize", requestUpdate);
      window.cancelAnimationFrame(frame);
      frame = undefined;
    }

    function syncMotionPreference() {
      stop();
      if (preference.matches) {
        sections.forEach((section) => section.style.removeProperty("--chapter-progress"));
        return;
      }
      renderProgress();
      window.addEventListener("scroll", requestUpdate, { passive: true });
      window.addEventListener("resize", requestUpdate);
    }

    syncMotionPreference();
    preference.addEventListener("change", syncMotionPreference);
    return () => {
      preference.removeEventListener("change", syncMotionPreference);
      stop();
    };
  }, [rootRef]);
}

function followGaze(event) {
  if (event.pointerType === "touch" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const element = event.currentTarget;
  const { left, top, width, height } = element.getBoundingClientRect();
  element.style.setProperty("--gaze-x", `${((event.clientX - left) / width - 0.5) * 14}px`);
  element.style.setProperty("--gaze-y", `${((event.clientY - top) / height - 0.5) * 8}px`);
}

function centerGaze(event) {
  event.currentTarget.style.removeProperty("--gaze-x");
  event.currentTarget.style.removeProperty("--gaze-y");
}

function OcularStudy() {
  return (
    <div className="eye-orbit">
      <div className="orbit-ring ring-a" />
      <div className="orbit-ring ring-b" />
      <div className="eye-visual" onPointerMove={followGaze} onPointerLeave={centerGaze}>
        <svg viewBox="0 0 360 220" role="img" aria-label="Illustrative animated eye">
          <path className="eye-shape" d="M25 110Q180-20 335 110 180 240 25 110Z" />
          <g className="eye-focus">
            <g className="eye-drift">
              <circle className="eye-iris" cx="180" cy="110" r="48" />
              <circle className="eye-pupil" cx="180" cy="110" r="19" />
              <circle className="eye-glint" cx="171" cy="101" r="6" />
            </g>
          </g>
          <path className="eye-vector" d="M180 14v35M180 171v35M33 110h45M282 110h45" />
        </svg>
        <span className="eye-scan" />
      </div>
      <span className="orbit-label label-a">ILLUSTRATIVE GAZE VECTOR</span>
      <span className="orbit-label label-b">ANIMATION · NOT A MEASUREMENT</span>
    </div>
  );
}

export default function LandingPage({ apiAvailable }) {
  const pageRef = useRef(null);
  useChapterMotion(pageRef);
  return <main ref={pageRef} className="marketing-shell">
    <header className="marketing-nav">
      <Link to="/" className="brand"><BrandMark /></Link>
      <nav className="marketing-nav-links" aria-label="Homepage sections">
        <a href="#technology">Technology</a>
        <a href="#architecture">Architecture</a>
      </nav>
      <div className="nav-actions">
        <span className="api-status">
          <i className={apiAvailable ? "online" : ""} />
          {apiAvailable ? "API REACHABLE" : "SYSTEM STATUS UNCONFIRMED"}
        </span>
        <Link to="/login" className="button button-ghost">Login</Link>
      </div>
    </header>
    <CinematicHero />
    <section id="technology" className="content-section scroll-chapter"><SectionTitle eyebrow="THE SIGNAL LAYER" title="Intelligence built around observed signals." copy="The platform preserves the existing local computer-vision pipeline and distinguishes unavailable data from measured output." /><div className="technology-grid">{technology.map(([Icon, title, text], index) => <article className="tech-card" key={title}><span>0{index + 1}</span><Icon size={25} /><h3>{title}</h3><p>{text}</p><i /></article>)}</div></section>
    <section id="architecture" className="content-section flow-section scroll-chapter"><SectionTitle eyebrow="INTELLIGENCE IN MOTION" title="From a local camera to a protected workspace." /><div className="data-flow">{flow.map((item, index) => <div key={item} className="flow-node"><b>0{index + 1}</b><span>{item}</span>{index < flow.length - 1 && <i />}</div>)}</div><p className="section-disclaimer">Feature payloads and changed JPEG frames originate from the local pipeline. The bridge validates and forwards data; it does not generate measurements.</p></section>
    <section className="split-feature scroll-chapter"><OcularStudy /><div className="split-copy"><SectionTitle eyebrow="EYE INTELLIGENCE" title="A clearer view of attention and motion." copy="When available, the workspace presents gaze yaw and pitch in radians, gaze variance, fixation duration, recent saccades and eye-contact ratio." /><div className="metric-pills">{["Gaze direction", "Gaze variance", "Fixation duration", "Recent saccades", "Eye-contact ratio"].map((item) => <span key={item}>{item}</span>)}</div></div></section>
    <section className="content-section indicators-section scroll-chapter"><SectionTitle eyebrow="FACIAL + BEHAVIOURAL ANALYSIS" title="Computational indicators, presented with context." copy="These outputs are monitoring observations from the pipeline, not independently confirmed medical diagnoses." /><div className="indicator-network" aria-hidden="true"><svg viewBox="0 0 1000 400" preserveAspectRatio="none"><path d="M70 90 300 180 520 84 765 190 930 96M130 330l170-150 280 145 185-135 165 140M300 180l220 145m245-135L520 84" /></svg></div><div className="indicator-grid">{indicators.map(([Icon, item, detail], index) => <div className={index === 0 ? "indicator-primary" : ""} key={item}><Icon size={20} /><b>{String(index + 1).padStart(2, "0")}</b><span>{item}</span><small>{detail}</small><i /></div>)}</div><div className="behaviour-row"><span>AVAILABLE BEHAVIOURAL STATES</span>{["Alert", "Eye closed", "Drowsy", "Fixation", "Scanning"].map((state) => <b key={state}>{state}</b>)}</div></section>
    <section className="dashboard-preview scroll-chapter"><div className="preview-copy"><SectionTitle eyebrow="AUTHORISED WORKSPACE" title="The command centre for actual pipeline output." copy="Live video and telemetry are available only after authenticated access, an active session, and real data arriving through the configured bridge." /><Link to="/login" className="button button-primary">ACCESS WORKSPACE <LockKeyhole size={15} /></Link></div><div className="preview-panel"><div className="preview-bar"><span>LIVE MONITORING · PREVIEW</span><i>ILLUSTRATIVE</i></div><div className="preview-content"><div className="preview-video"><ScanFace size={48} /><span>AUTHENTICATED CAMERA FEED</span></div><div className="preview-metrics">{["Feature freshness", "Eye analysis", "Observed indicators"].map((metric) => <div key={metric}><small>{metric}</small><b>—</b></div>)}</div></div></div></section>
    <section className="content-section security-section"><div><SectionTitle eyebrow="SECURITY + DATA HANDLING" title="An honest architecture." /><p>Original camera processing remains local. The web API authorizes access, persists validated telemetry samples and holds current video frames in memory only. The existing relay does not record video or offer playback.</p></div><div className="security-list">{["Role-scoped application access", "Authenticated CV-service ingress", "In-memory live-frame relay", "Retained telemetry history without a TTL policy"].map((item) => <span key={item}><CheckCircle2 size={16} />{item}</span>)}</div></section>
    <section className="closing"><ShieldCheck size={28} /><p>FACE + EYE</p><h2>A DEEPER WAY TO UNDERSTAND<br />PATIENT RESPONSES.</h2><div><Link to="/login" className="button button-primary">EXPLORE THE PLATFORM <ArrowRight size={16} /></Link><Link to="/login" className="button button-ghost">ACCESS WORKSPACE</Link></div></section><footer className="marketing-footer"><span>© FACE + EYE · ICU MONITORING PROTOTYPE</span><span>SEE BEYOND THE SURFACE.</span></footer>
  </main>;
}
