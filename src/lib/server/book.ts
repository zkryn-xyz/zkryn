import "server-only";
import { decodeErrorResult, decodeEventLog, decodeFunctionResult, encodeFunctionData } from "viem";
import artifacts from "@/lib/contracts/artifacts.json";
import { CONTRACTS, bookLive, verifierLive } from "@/config/contracts";
import { BOOK_ABI, VERIFIER_ABI } from "@/lib/abi";
import { scanBack } from "@/lib/logscan";
import { headBlock, logReader, rpc } from "@/lib/server/chainread";
import { RpcError } from "@/lib/feeds/rpc";
import { ERROR_WORDS } from "@/lib/client";

/*
 * Server reads of Zkryn's contracts. Nothing here ever sees an amount: inputs are proofs and public signals only.
 *
 * Before deployment the verifier still runs on Robinhood Chain: eth_call to a throwaway address whose code is replaced (state
 * override) by ZkrynSealVerifier's runtime from this build. The same trick runs a createRule dry run against the gate book.
 */

export const SHADOW_VERIFIER = "0x00000000000000000000000000000000005ea100";
export const SHADOW_BOOK = "0x0000000000000000000000000000000000b00c00";

type Art = { runtime: string; immutables: { name: string; start: number; length: number }[] };
const ART = artifacts.contracts as unknown as Record<string, Art>;

/** Book runtime with its `verifier` immutable filled (same rule as scripts/verify-lib.mjs). */
export function bookRuntimeFor(verifier: string): string {
  let hex = ART.ZkrynGateBook.runtime.replace(/^0x/, "");
  const word = verifier.toLowerCase().replace(/^0x/, "").padStart(64, "0");
  for (const im of ART.ZkrynGateBook.immutables) hex = hex.slice(0, im.start * 2) + word + hex.slice((im.start + im.length) * 2);
  return "0x" + hex;
}

export type ProofCall = { a: [bigint, bigint]; b: [[bigint, bigint], [bigint, bigint]]; c: [bigint, bigint]; signals: bigint[] };

/** verifyProof on Robinhood Chain via eth_call. Says which code ran. */
export async function verifyOnChain(p: ProofCall): Promise<{ ok: boolean; how: string; block: number | null }> {
  const data = encodeFunctionData({ abi: VERIFIER_ABI, functionName: "verifyProof", args: [p.a, p.b, p.c, p.signals] });
  const block = await headBlock().catch(() => null);
  const tag = block ? `0x${block.toString(16)}` : "latest";
  const live = verifierLive();
  const to = live ? CONTRACTS.verifier : SHADOW_VERIFIER;
  const params: unknown[] = [{ to, data, gas: "0x7a120" }, tag];
  if (!live) params.push({ [SHADOW_VERIFIER]: { code: ART.ZkrynSealVerifier.runtime } });
  const raw = await rpc<string>("eth_call", params);
  const ok = decodeFunctionResult({ abi: VERIFIER_ABI, functionName: "verifyProof", data: raw as `0x${string}` }) === true;
  const how = live
    ? `ZkrynSealVerifier ${CONTRACTS.verifier}.verifyProof, eth_call at block ${block ?? "latest"}.`
    : `ZkrynSealVerifier is not deployed yet: Robinhood Chain ran its bytecode from this build through eth_call with a code override at block ${block ?? "latest"}.`;
  return { ok, how, block };
}

export type CreateRuleArgs = {
  asset: `0x${string}`;
  threshold: bigint;
  issuerAx: bigint;
  issuerAy: bigint;
  notBefore: number;
  notAfter: number;
  maxAge: number;
  label: string;
};

/** eth_call of createRule from `from`: the rule number it would get, or the contract's refusal. */
export async function dryRunCreateRule(from: string, x: CreateRuleArgs): Promise<{ ok: true; ruleId: string; data: string; to: string; shadow: boolean } | { ok: false; error: string; data: string }> {
  const data = encodeFunctionData({ abi: BOOK_ABI, functionName: "createRule", args: [x.asset, x.threshold, x.issuerAx, x.issuerAy, x.notBefore, x.notAfter, x.maxAge, x.label] });
  const live = bookLive();
  const to = live ? CONTRACTS.book : SHADOW_BOOK;
  const params: unknown[] = [{ from, to, data, gas: "0x2dc6c0" }, "latest"];
  if (!live) params.push({ [SHADOW_BOOK]: { code: bookRuntimeFor(SHADOW_VERIFIER) }, [SHADOW_VERIFIER]: { code: ART.ZkrynSealVerifier.runtime } });
  try {
    const raw = await rpc<string>("eth_call", params);
    const id = decodeFunctionResult({ abi: BOOK_ABI, functionName: "createRule", data: raw as `0x${string}` }) as bigint;
    return { ok: true, ruleId: id.toString(), data, to: live ? CONTRACTS.book : "(not deployed yet)", shadow: !live };
  } catch (e) {
    if (e instanceof RpcError && e.revert && e.data) {
      try {
        const d = decodeErrorResult({ abi: BOOK_ABI, data: e.data as `0x${string}` });
        return { ok: false, error: ERROR_WORDS[d.errorName] ?? d.errorName, data };
      } catch {
        // not one of ours
      }
    }
    if (e instanceof RpcError && e.revert) return { ok: false, error: e.message.slice(0, 200), data };
    throw e;
  }
}

// ---------------------------------------------------------------------------------------------------- events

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

export type BookView = {
  deployed: boolean;
  address: string;
  rules: RuleRow[];
  seals: SealRow[];
  counts: Record<string, number>;
  scanned: { from: number; to: number; gaps: [number, number][]; stopped: boolean } | null;
  readAt: number;
};

type Log = { data: string; topics: string[]; transactionHash: string; blockNumber: string; logIndex: string };

let cache: { at: number; value: BookView } | null = null;
let flying: Promise<BookView> | null = null;

export async function bookView(): Promise<BookView> {
  if (cache && Date.now() - cache.at < 15_000) return cache.value;
  flying ??= build()
    .then((v) => {
      cache = { at: Date.now(), value: v };
      return v;
    })
    .finally(() => {
      flying = null;
    });
  return flying;
}

async function build(): Promise<BookView> {
  const empty: BookView = { deployed: false, address: CONTRACTS.book, rules: [], seals: [], counts: {}, scanned: null, readAt: Date.now() };
  if (!bookLive()) return empty;
  const head = await headBlock();
  const scan = await scanBack<Log>(logReader({ address: CONTRACTS.book, topics: [] }) as never, Math.max(0, CONTRACTS.block), head, { maxCalls: 40 });
  const logs = [...scan.logs].sort((a, b) => Number(BigInt(a.blockNumber) - BigInt(b.blockNumber)) || Number(BigInt(a.logIndex) - BigInt(b.logIndex)));
  const rules = new Map<number, RuleRow>();
  const seals: SealRow[] = [];
  const counts: Record<string, number> = { RuleCreated: 0, RuleClosed: 0, RuleHandedOver: 0, Sealed: 0 };
  for (const l of logs) {
    let ev: { eventName: string; args: Record<string, unknown> };
    try {
      ev = decodeEventLog({ abi: BOOK_ABI, data: l.data as `0x${string}`, topics: l.topics as [`0x${string}`, ...`0x${string}`[]] }) as never;
    } catch {
      continue;
    }
    counts[ev.eventName] = (counts[ev.eventName] ?? 0) + 1;
    const a = ev.args;
    if (ev.eventName === "RuleCreated") {
      rules.set(Number(a.ruleId), {
        ruleId: Number(a.ruleId),
        admin: String(a.admin),
        asset: String(a.asset).toLowerCase(),
        threshold: String(a.threshold),
        issuerAx: String(a.issuerAx),
        issuerAy: String(a.issuerAy),
        notBefore: Number(a.notBefore),
        notAfter: Number(a.notAfter),
        maxAge: Number(a.maxAge),
        label: String(a.label).slice(0, 80),
        closed: false,
        seals: 0,
        tx: l.transactionHash,
        block: Number(BigInt(l.blockNumber)),
      });
    } else if (ev.eventName === "RuleClosed") {
      const r = rules.get(Number(a.ruleId));
      if (r) r.closed = true;
    } else if (ev.eventName === "RuleHandedOver") {
      const r = rules.get(Number(a.ruleId));
      if (r) r.admin = String(a.to);
    } else if (ev.eventName === "Sealed") {
      const r = rules.get(Number(a.ruleId));
      if (r) r.seals++;
      seals.push({
        sealId: Number(a.sealId),
        ruleId: Number(a.ruleId),
        account: String(a.account),
        accountHash: "0x" + BigInt(a.accountHash as bigint).toString(16).padStart(64, "0"),
        nullifier: "0x" + BigInt(a.nullifier as bigint).toString(16).padStart(64, "0"),
        recordTime: Number(a.recordTime),
        chainBlock: Number(a.chainBlock),
        tx: l.transactionHash,
      });
    }
  }
  return {
    deployed: true,
    address: CONTRACTS.book,
    rules: [...rules.values()].sort((x, y) => y.ruleId - x.ruleId),
    seals: seals.reverse(),
    counts,
    scanned: { from: scan.fromBlock, to: scan.toBlock, gaps: scan.gaps, stopped: scan.stopped },
    readAt: Date.now(),
  };
}
