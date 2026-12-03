import { Activity, Eye, ScanFace, Waves } from "lucide-react";

const labels = [["FACE DETECTION", "ACTIVE", ScanFace], ["EYE TRACKING", "ANALYSING", Eye], ["GAZE ESTIMATION", "AVAILABLE", Activity], ["BEHAVIOUR STATE", "MONITORING", Waves]];

function Waveform() { return <svg viewBox="0 0 180 34" aria-hidden="true" className="icu-wave"><path d="M0 18h20l7-9 9 19 12-25 12 30 11-15h28l8-8 8 16 11-22 10 14h32" fill="none" /></svg>; }
function Bed({ index }) { return <div className={`icu-bed icu-bed-${index}`} aria-hidden="true"><div className="icu-monitor"><div className="icu-monitor-label">ILLUSTRATIVE DEMO</div><Waveform /></div><div className="icu-pole" /><div className="icu-mattress" /><div className="icu-patient"><i className="icu-head" /><i className="icu-body" /><i className="icu-breath" /></div><div className="icu-bedrail" /><div className="icu-wheel icu-wheel-a" /><div className="icu-wheel icu-wheel-b" /></div>; }

export default function IcuScene() {
  return <div className="icu-scene" role="img" aria-label="Illustrative animated ICU environment; no patient or clinical information is shown."><div className="icu-grid" /><div className="icu-ceiling" /><div className="icu-light icu-light-one" /><div className="icu-light icu-light-two" /><div className="icu-depth-line" /><div className="icu-floor" /><Bed index="one" /><Bed index="two" /><Bed index="three" /><div className="icu-clinician"><i /><b /><em /></div><div className="icu-particles"><i /><i /><i /><i /></div><div className="icu-floaters">{labels.map(([title, state, Icon], index) => <div className={`icu-floater float-${index + 1}`} key={title}><Icon size={14} /><span><b>{title}</b><small>{state}</small></span></div>)}</div><p className="icu-demo-label">ILLUSTRATIVE DEMO ENVIRONMENT · NOT LIVE CLINICAL DATA</p></div>;
}
