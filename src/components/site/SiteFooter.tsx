"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BRAND, CHAIN, hasGithub } from "@/config/brand";
import { CONTRACTS, bookLive } from "@/config/contracts";
import { Mark } from "@/components/site/Mark";
import { CaBox } from "@/components/site/CaCopy";
import { GithubIcon, XIcon } from "@/components/site/Icons";
import { isAppPath } from "@/components/site/appPaths";
import { useChain } from "@/components/site/useChain";

/* Landing footer (dark, link columns) and, on app routes, the reference app's bottom status bar. */
export function SiteFooter() {
  const path = usePathname();
  if (isAppPath(path)) return <StatusBar />;
  const cols: { h: string; links: { href: string; label: string; ext?: boolean }[] }[] = [
    { h: "Product", links: [{ href: "/prove", label: "Make a proof" }, { href: "/verify", label: "Check a proof" }, { href: "/rules", label: "Rules and seals" }, { href: "/token", label: BRAND.symbol }] },
    { h: "How it works", links: [{ href: "/setup", label: "Circuit and setup" }, { href: "/zk/manifest.json", label: "File hashes", ext: true }, { href: "/zk/verification_key.json", label: "Verification key", ext: true }] },
    { h: "Developers", links: [{ href: "/api-docs", label: "API notes" }, { href: "/api/proof", label: "/api/proof", ext: true }, { href: "/api/health", label: "/api/health", ext: true }, { href: "/llms.txt", label: "llms.txt", ext: true }] },
    {
      h: CHAIN.name,
      links: [
        { href: CHAIN.explorer, label: "Explorer", ext: true },
        ...(bookLive() ? [{ href: `${CHAIN.explorer}/address/${CONTRACTS.book}?tab=logs`, label: "Gate book events", ext: true }] : []),
      ],
    },
  ];
  return (
    <footer className="zk-foot">
      <div className="wrap grid gap-12 py-16 lg:grid-cols-[1.3fr_repeat(4,1fr)]">
        <div className="grid content-start gap-4">
          <Link href="/" className="zk-logo">
            <Mark size={28} /> {BRAND.name}
          </Link>
          <p className="body-m max-w-[340px] text-[14px] leading-[22px]">{BRAND.slogan}</p>
          <CaBox compact testid="footer-ca" className="w-fit max-w-[340px]" />
          <div className="flex gap-2">
            {BRAND.hasX ? (
              <a className="zk-iconbtn" href={BRAND.x} target="_blank" rel="noreferrer" aria-label="X">
                <XIcon size={14} />
              </a>
            ) : null}
            {hasGithub ? (
              <a className="zk-iconbtn" href={BRAND.github} target="_blank" rel="noreferrer" aria-label="Source on GitHub">
                <GithubIcon size={16} />
              </a>
            ) : null}
          </div>
        </div>
        {cols.map((c) => (
          <div key={c.h}>
            <h3>{c.h}</h3>
            <ul>
              {c.links.map((l) => (
                <li key={l.href}>
                  {l.ext ? (
                    <a href={l.href} target={l.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
                      {l.label}
                    </a>
                  ) : (
                    <Link href={l.href}>{l.label}</Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="wrap hair grid gap-2 py-8 text-[12px] leading-[18px] text-faint">
        <p>
          Prototype. Position records in this demo come from a public Test issuer and are simulated. The trusted setup has a single contributor: demo only. A seal says a
          signed record met a minimum at a time; it is not a statement about anyone&apos;s current holdings. Not financial advice. Not affiliated with Robinhood.
        </p>
        <p>
          © 2026 {BRAND.name} · {BRAND.domain} · gas on {CHAIN.name} is paid in {CHAIN.nativeSymbol}
        </p>
      </div>
    </footer>
  );
}

function StatusBar() {
  const { data } = useChain();
  return (
    <footer className="zk-status" data-testid="statusbar">
      <span className="flex items-center gap-2">
        <span className={data?.block ? "live-dot" : "zk-dot bad"} />
        {CHAIN.name} · block <span className="mono" data-testid="status-block">{data?.block ? data.block.toLocaleString("en-US") : "…"}</span>
      </span>
      <nav className="flex gap-1">
        <Link href="/prove">Prove</Link>
        <Link href="/verify">Verify</Link>
        <Link href="/rules">Rules</Link>
        <Link href="/setup">Setup</Link>
      </nav>
      <span className="flex gap-3">
        <a href="/api/proof">/api/proof</a>
        <a href="/api/health">/api/health</a>
        <a href="/llms.txt">llms.txt</a>
      </span>
    </footer>
  );
}
