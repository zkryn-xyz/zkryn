"use client";

import { useMemo } from "react";
import { SAMPLE_RULE, type RuleView } from "@/config/rules";
import { useJson } from "@/lib/useJson";

export type RuleRow = {
  ruleId: number;
  admin: string;
  asset: string;
  threshold: string;
  issuerAx: string;
  issuerAy: string;
  notBefore: number;
  notAfter: number;
  maxAge: number;
  label: string;
  closed: boolean;
  seals: number;
  tx: string;
  block: number;
};
export type SealRow = { sealId: number; ruleId: number; account: string; accountHash: string; nullifier: string; recordTime: number; chainBlock: number; tx: string };
export type BookView = { deployed: boolean; address: string; rules: RuleRow[]; seals: SealRow[]; counts: Record<string, number>; scanned: { from: number; to: number; gaps: [number, number][]; stopped: boolean } | null; readAt: number };

export function toRuleView(r: RuleRow): RuleView {
  return {
    ruleId: BigInt(r.ruleId),
    label: r.label || `Rule #${r.ruleId}`,
    asset: r.asset as `0x${string}`,
    threshold: BigInt(r.threshold),
    issuer: { ax: BigInt(r.issuerAx), ay: BigInt(r.issuerAy) },
    notBefore: r.notBefore,
    notAfter: r.notAfter,
    maxAge: r.maxAge,
    closed: r.closed,
    admin: r.admin,
    onChain: true,
  };
}

/** The sample rule plus every rule on chain (newest first), from /api/rules. */
export function useRules() {
  const q = useJson<BookView>("/api/rules", 30_000);
  const rules = useMemo(() => [SAMPLE_RULE, ...(q.data?.rules ?? []).map(toRuleView)], [q.data]);
  return { ...q, rules };
}
