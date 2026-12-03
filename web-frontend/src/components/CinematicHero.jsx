import { useEffect, useRef } from "react";
import { ArrowDown, ArrowRight, Eye, ScanFace } from "lucide-react";
import fullScene from "../assets/homepage/icu-patient-hero.webp";
import smallScene from "../assets/homepage/icu-patient-hero-960.webp";
import "./cinematic-hero.css";

// Positions are in the approved photograph's native 1672 × 941 coordinate system.
function SceneLighting() {
  return (
    <svg className="icu-lighting" viewBox="0 0 1672 941" aria-hidden="true">
      <defs>
        <clipPath id="icu-cheek">
          <path d="M1092 235 Q1194 205 1227 289 Q1257 359 1203 462 Q1171 541 1109 524 Q1041 510 966 478 Q930 458 943 426 Q971 384 993 326 Q1015 279 1092 235Z" />
        </clipPath>
        <linearGradient id="icu-scan-light" x1="0" x2="1" y1="0" y2=".3">
          <stop stopColor="#a0f6cc" stopOpacity="0" />
          <stop offset=".65" stopColor="#ebfff2" stopOpacity=".5" />
          <stop offset="1" stopColor="#a0f6cc" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g clipPath="url(#icu-cheek)">
        <path className="icu-cheek-scan" d="M923 215 Q1088 262 1260 218" fill="none" stroke="url(#icu-scan-light)" strokeWidth="11" />
      </g>
      <g className="icu-feature-light" stroke="#d4efba" fill="none">
        <circle cx="1496" cy="323" r="26" />
        <circle cx="1109" cy="489" r="5" />
      </g>
      <g className="icu-flow-light" fill="none">
        <path d="M35 657 C198 626 268 753 419 681 S651 599 771 660" />
        <path d="M1100 861 C1264 929 1404 760 1660 700" />
      </g>
      <g className="icu-motes" fill="#d8eccc">
        <circle cx="812" cy="283" r="2" /><circle cx="858" cy="322" r="1.5" />
        <circle cx="1301" cy="581" r="1.8" /><circle cx="1392" cy="564" r="1.5" />
        <circle cx="989" cy="164" r="1.6" />
      </g>
    </svg>
  );
}

function useSceneMotion(heroRef) {
  useEffect(() => {
    const hero = heroRef.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    let frame = 0;
    let visible = true;
    let pointerX = 0;
    let pointerY = 0;

    function paint() {
      frame = 0;
      const box = hero.getBoundingClientRect();
      const progress = Math.max(0, Math.min(1, -box.top / Math.max(1, box.height)));
      hero.style.setProperty("--scene-scale", String(1 + progress * 0.018));
      hero.style.setProperty("--scene-x", `${pointerX * 4}px`);
      hero.style.setProperty("--scene-y", `${pointerY * 3 + progress * 15}px`);
      hero.style.setProperty("--panel-y", `${pointerY * -4 - progress * 38}px`);
    }

    function schedule() {
      if (visible && !reduced.matches && !frame) frame = requestAnimationFrame(paint);
    }
    function point(event) {
      if (reduced.matches || !finePointer.matches) return;
      const box = hero.getBoundingClientRect();
      pointerX = 2 * (event.clientX - box.left) / box.width - 1;
      pointerY = 2 * (event.clientY - box.top) / box.height - 1;
      schedule();
    }
    function center() {
      pointerX = pointerY = 0;
      schedule();
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      hero.toggleAttribute("data-offscreen", !visible);
      schedule();
    });
    observer.observe(hero);
    hero.addEventListener("pointermove", point);
    hero.addEventListener("pointerleave", center);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    reduced.addEventListener("change", center);
    schedule();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      hero.removeEventListener("pointermove", point);
      hero.removeEventListener("pointerleave", center);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      reduced.removeEventListener("change", center);
    };
  }, [heroRef]);
}

export default function CinematicHero() {
  const heroRef = useRef(null);
  useSceneMotion(heroRef);
  return (
    <section ref={heroRef} className="icu-hero" aria-labelledby="icu-hero-title">
      <div className="icu-hero-art" aria-hidden="true">
        <div className="icu-camera-plane">
          <div className="icu-photo-plane">
            <img className="icu-photo" src={fullScene}
              srcSet={`${smallScene} 960w, ${fullScene} 1672w`}
              sizes="(max-width: 700px) 125vw, (max-aspect-ratio: 4/3) 155vw, 100vw"
              width="1672" height="941" alt="" fetchPriority="high" />
            <SceneLighting />
          </div>
        </div>
        <div className="icu-atmosphere" />
      </div>
      <div className="icu-annotations" aria-hidden="true">
        <div className="icu-callout icu-callout-face"><ScanFace /><span>Facial analysis</span></div>
        <div className="icu-callout icu-callout-eye"><Eye /><span>Ocular intelligence</span></div>
      </div>
      <div className="icu-intro">
        <p className="icu-kicker">Intelligent ICU monitoring platform</p>
        <h1 id="icu-hero-title">See beyond<br />the <em>surface.</em></h1>
        <p className="icu-description">Facial and ocular analysis gives care teams a closer view of gaze, attention and changes in patient behaviour.</p>
        <div className="icu-actions">
          <a href="#technology" className="icu-cta-primary">Explore Platform <ArrowRight size={16} /></a>
          <a href="#architecture" className="icu-cta-secondary">Discover the System <ArrowDown size={15} /></a>
        </div>
        <p className="icu-prototype">Research prototype · For use alongside clinical judgment.</p>
      </div>
      <p className="icu-caption">Illustrative visualization — not live patient data</p>
    </section>
  );
}
