/*
 * Zkryn mark: the owner's logo (public/brand/mark.webp, trimmed by referensi/tools/apply-owner-assets.mjs) drawn as a CSS mask,
 * so it takes the surrounding text colour: white on the dark landing, ink on the light app pages.
 */
const MARK_SRC = "/brand/mark.webp?v=7fcb0a06";

export function Mark({ size = 26, className = "" }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block flex-none ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: "currentColor",
        WebkitMaskImage: `url(${MARK_SRC})`,
        maskImage: `url(${MARK_SRC})`,
        WebkitMaskSize: "contain",
        maskSize: "contain",
        WebkitMaskRepeat: "no-repeat",
        maskRepeat: "no-repeat",
        WebkitMaskPosition: "center",
        maskPosition: "center",
      }}
    />
  );
}
