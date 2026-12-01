"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { NAV } from "@/config/nav";
import { BRAND } from "@/config/brand";
import { Mark } from "@/components/site/Mark";
import { ArrowUpRight, CloseIcon, MenuIcon } from "@/components/site/Icons";
import { NavWallet } from "@/components/wallet/WalletButton";
import { CaBox } from "@/components/site/CaCopy";
import { isAppPath } from "@/components/site/appPaths";

/*
 * The reference's header: a navy announcement bar, then logo, centred pill nav and a white pill on the right (here the wallet).
 * App routes (/prove, /verify, /rules) use the reference's light terminal bar instead: no announcement, compact, light.
 */
export function SiteHeader() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const app = isAppPath(path);
  return (
    <>
      {app ? null : (
        <div className="zk-bar" data-testid="announce">
          Prototype · demo records are simulated, the trusted setup is single-contributor ·{" "}
          <Link href="/prove">
            Make a proof, no wallet needed <ArrowUpRight size={11} />
          </Link>
        </div>
      )}
      <header className={`zk-head ${app ? "app" : ""}`}>
        <div className={`zk-head-row ${app ? "app-row" : "wrap"}`}>
          <Link href="/" aria-label={`${BRAND.name} home`} className="zk-logo shrink-0">
            <Mark size={app ? 24 : 28} />
            <span>{BRAND.name}</span>
          </Link>
          <nav aria-label="Main" className="zk-nav">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} aria-current={path === n.href || path.startsWith(`${n.href}/`) ? "page" : undefined}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <CaBox compact testid="ca-pill" className="hidden max-w-[280px] min-[1180px]:flex" />
            <NavWallet label="Connect wallet" className="zk-navconnect" />
          </div>
          <button type="button" className="zk-burger" aria-label={open ? "Close the menu" : "Open the menu"} aria-expanded={open} onClick={() => setOpen((v) => !v)} data-testid="menu-open">
            {open ? <CloseIcon size={16} /> : <MenuIcon size={18} />}
          </button>
        </div>
        {open ? (
          <nav className="zk-drawer min-[961px]:hidden" aria-label="Main (small screens)" data-testid="menu">
            {[{ href: "/", label: "Home" }, ...NAV].map((n) => (
              <Link key={n.href} href={n.href} aria-current={path === n.href ? "page" : undefined} onClick={() => setOpen(false)}>
                {n.label}
              </Link>
            ))}
            <CaBox testid="menu-ca" className="mt-3" />
          </nav>
        ) : null}
      </header>
    </>
  );
}
