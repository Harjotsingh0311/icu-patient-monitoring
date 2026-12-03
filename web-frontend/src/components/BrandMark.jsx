export default function BrandMark({ compact = false }) {
  return <span className="brand-mark" aria-label="Face and Eye"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M7 32c7-11 15-16 25-16s18 5 25 16c-7 11-15 16-25 16S14 43 7 32Z" /><circle cx="32" cy="32" r="8" /><circle className="halo" cx="32" cy="32" r="13" /><path className="scan" d="M17 22h8m-8 0v8m22-8h8m0 0v8m-30 12v-8m0 8h8m14 0v-8m8 8h-8" /></svg>{!compact && <b>FACE <i>+</i> EYE</b>}</span>;
}
