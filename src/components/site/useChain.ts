"use client";

import { useJson } from "@/lib/useJson";

export type ChainFacts = {
  block: number | null;
  time: number | null;
  gasPriceWei: string | null;
  ethUsd: { price: number; updatedAt: number; feed: string } | null;
  bookCode: boolean | null;
  verifierCode: boolean | null;
  assets: { address: string; symbol: string | null; beaconOk: boolean | null }[];
  readAt: number;
};

/** Live chain facts from /api/chain (cached 10 s at the edge), refreshed every 15 s while the tab is visible. */
export function useChain() {
  return useJson<ChainFacts>("/api/chain", 15_000);
}

export function gwei(wei: string | null | undefined): string {
  if (!wei) return "—";
  const g = Number(BigInt(wei)) / 1e9;
  return g < 0.01 ? g.toFixed(4) : g.toFixed(3);
}
