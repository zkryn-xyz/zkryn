/*
 * Zkryn mark: a seal. A scalloped outer edge (the wax/credential), an inner ring, and a Z drawn as a single stroke that ends in a
 * tick. Placeholder art drawn for this site (referensi/tools/make-assets.mjs renders the same shape to the icon files) until the
 * owner sends the real logo.
 */
export const MARK_PATHS = {
  edge: Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2;
    const b = ((i + 0.5) / 16) * Math.PI * 2;
    const p = (r: number, t: number) => `${(12 + r * Math.cos(t)).toFixed(2)} ${(12 + r * Math.sin(t)).toFixed(2)}`;
    return `${i === 0 ? "M" : "L"}${p(11.4, a)} L${p(10.2, b)}`;
  }).join(" ") + " Z",
  z: "M8.2 8.6h7.2l-7 7.2h4.6l2-2.1",
};

export function Mark({ size = 26, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d={MARK_PATHS.edge} fill="var(--teal)" />
      <circle cx="12" cy="12" r="7.6" fill="none" stroke="#04100e" strokeWidth="1.1" opacity="0.5" />
      <path d={MARK_PATHS.z} fill="none" stroke="#04100e" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
