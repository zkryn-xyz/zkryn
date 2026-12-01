/*
 * The seal: Zkryn's signature graphic. A scalloped teal disc with an inner ring and a tick (met), a cross (not met) or a dash
 * (idle). The outer ring is drawn in once in view ([data-draw]).
 */
export function SealBadge({ size = 96, state = "idle", label }: { size?: number; state?: "idle" | "met" | "fail" | "wait"; label?: string }) {
  const teeth = 24;
  const pts = Array.from({ length: teeth * 2 }, (_, i) => {
    const r = i % 2 === 0 ? 47 : 43.5;
    const a = (i / (teeth * 2)) * Math.PI * 2 - Math.PI / 2;
    return `${(50 + r * Math.cos(a)).toFixed(2)},${(50 + r * Math.sin(a)).toFixed(2)}`;
  }).join(" ");
  const fill = state === "fail" ? "#ef4444" : state === "met" ? "#2dd4bf" : "#2dd4bf";
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className="relative" role="img" aria-label={label ?? (state === "met" ? "Requirement met" : state === "fail" ? "Not met" : "Seal")} data-draw="">
      <polygon points={pts} fill={fill} opacity={state === "idle" || state === "wait" ? 0.35 : 1} />
      <circle className="draw" cx="50" cy="50" r="33" fill="none" stroke="#04100e" strokeOpacity="0.45" strokeWidth="1.5" style={{ ["--len" as string]: 208 }} />
      <circle cx="50" cy="50" r="27" fill="none" stroke="#04100e" strokeOpacity="0.25" strokeWidth="1" strokeDasharray="2 3" />
      {state === "met" ? <path className="draw" d="M36 51l9 9 19-21" fill="none" stroke="#04100e" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" style={{ ["--len" as string]: 42 }} /> : null}
      {state === "fail" ? <path d="M39 39l22 22M61 39L39 61" fill="none" stroke="#04100e" strokeWidth="6" strokeLinecap="round" /> : null}
      {state === "idle" || state === "wait" ? <path d="M38 50h24" stroke="#04100e" strokeWidth="5" strokeLinecap="round" opacity="0.6" /> : null}
    </svg>
  );
}
