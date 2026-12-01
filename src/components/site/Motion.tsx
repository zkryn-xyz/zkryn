"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/*
 * Site-wide scroll motion (referensi/recon-ui/MOTION.txt). Loops (marquee, rays, rings, shimmer, live dot) are CSS keyframes;
 * this adds what needs the scroll position:
 *   [data-reveal]      rises once in view (.in); --delay staggers siblings
 *   [data-stagger]     children rise in sequence (--i set here)
 *   [data-dim-words]   the grey clause of a two-tone heading is lit once in view
 *   [data-fill] [data-draw] .stamp-in   bars fill, strokes draw, stamps land once in view
 * Content is visible by default: hidden start states apply only under html.motion (MOTION_BOOT, removed if this never runs).
 * Reduced motion: nothing moves. A hidden tab shows everything.
 */

const SEL = "[data-reveal],[data-stagger],[data-dim-words],[data-fill],[data-draw],.stamp-in";

export function Motion() {
  const path = usePathname();

  useEffect(() => {
    (window as unknown as { __zkMotion?: boolean }).__zkMotion = true;
    const root = document.documentElement;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      root.classList.remove("motion");
      return;
    }
    root.classList.add("motion");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          io.unobserve(e.target);
          e.target.classList.add("in");
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.06 },
    );
    const watched = new WeakSet<Element>();
    const prep = (el: HTMLElement) => {
      if (watched.has(el)) return;
      watched.add(el);
      if (el.hasAttribute("data-stagger")) Array.from(el.children).forEach((c, i) => (c as HTMLElement).style.setProperty("--i", String(i)));
      io.observe(el);
    };
    const scan = (scope: ParentNode) => scope.querySelectorAll<HTMLElement>(SEL).forEach(prep);
    scan(document);
    const mo = new MutationObserver((list) => {
      for (const m of list)
        m.addedNodes.forEach((n) => {
          if (!(n instanceof HTMLElement)) return;
          if (n.matches(SEL)) prep(n);
          scan(n);
        });
    });
    mo.observe(document.body, { childList: true, subtree: true });

    const head = document.querySelector(".zk-head");
    const onScroll = () => head?.classList.toggle("scrolled", window.scrollY > 8);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    const onHide = () => {
      if (document.visibilityState !== "hidden") return;
      document.querySelectorAll<HTMLElement>(SEL).forEach((el) => el.classList.add("in"));
    };
    document.addEventListener("visibilitychange", onHide);
    onHide();
    return () => {
      io.disconnect();
      mo.disconnect();
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [path]);

  return null;
}
