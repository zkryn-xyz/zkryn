"use client";

import { useEffect, useRef, useState } from "react";
import { CHAIN } from "@/config/brand";
import { useChain } from "@/components/site/useChain";

/** Live Robinhood Chain head block; flashes when a new block arrives. */
export function LiveChip({ className = "" }: { className?: string }) {
  const { data, error } = useChain();
  const [flash, setFlash] = useState(false);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!data?.block) return;
    if (last.current && last.current !== data.block) {
      setFlash(true);
      const t = setTimeout(() => setFlash(false), 900);
      last.current = data.block;
      return () => clearTimeout(t);
    }
    last.current = data.block;
  }, [data?.block]);
  return (
    <span className={`chip ${className}`} data-testid="live-chip">
      <span className={data?.block ? "live-dot" : "zk-dot bad"} />
      {CHAIN.name} · block{" "}
      <span className={`mono ${flash ? "flash" : ""}`} data-testid="live-block">
        {data?.block ? data.block.toLocaleString("en-US") : error ? "unreachable" : "…"}
      </span>
    </span>
  );
}

/** Live identity of the rule assets: symbol and the official stock-token beacon in each proxy's beacon slot. */
export function AssetFacts() {
  const { data } = useChain();
  return (
    <ul className="grid gap-2" data-testid="asset-facts">
      {(data?.assets ?? []).map((a) => (
        <li key={a.address} className="flex items-center justify-between gap-3 text-[14px]">
          <span className="mono text-[12px] text-muted">{a.address.slice(0, 8)}…{a.address.slice(-4)}</span>
          <span>{a.symbol ?? "—"}</span>
          <span className={a.beaconOk ? "text-good" : "text-faint"}>{a.beaconOk ? "official beacon ✓" : a.beaconOk === false ? "beacon differs" : "…"}</span>
        </li>
      ))}
      {!data ? <li className="text-[13px] text-faint">Reading {CHAIN.name}…</li> : null}
    </ul>
  );
}
