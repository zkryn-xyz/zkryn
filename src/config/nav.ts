import { BRAND } from "@/config/brand";

export const NAV = [
  { href: "/prove", label: "Prove" },
  { href: "/verify", label: "Verify" },
  { href: "/rules", label: "Rules" },
  { href: "/setup", label: "Setup" },
  { href: "/token", label: BRAND.symbol },
] as const;

/** Every public route, for the sitemap. */
export const ROUTES = ["/", "/prove", "/verify", "/rules", "/setup", "/api-docs", "/token"] as const;
