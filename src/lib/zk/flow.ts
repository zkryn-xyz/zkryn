"use client";

import type { RuleView } from "@/config/rules";
import { bindingMessage } from "@/lib/zk/binding";
import { proveInBrowser, verifyInBrowser } from "@/lib/zk/browser";
import { encodeSeal, type Groth16Proof } from "@/lib/zk/pack";
import { TEST_ISSUER_SEED, addressToField, circuitInput, isTestIssuer, signRecord, SIGNAL, type PositionRecord } from "@/lib/zk/record";

/*
 * The trader's flow, all in this tab: the Test issuer signs a simulated record, snarkjs makes the Groth16 proof, the account
 * signs the binding, and the pieces become a verification code. Each step reports its real duration.
 */

export type Step = { id: "record" | "proof" | "selfcheck" | "binding" | "link"; label: string; ms: number | null; state: "wait" | "run" | "done" | "fail"; note?: string };

export const STEPS: Step[] = [
  { id: "record", label: "Test issuer signs the simulated record (EdDSA, Poseidon)", ms: null, state: "wait" },
  { id: "proof", label: "Witness + Groth16 proof in this browser (snarkjs)", ms: null, state: "wait" },
  { id: "selfcheck", label: "Proof checked against the verification key", ms: null, state: "wait" },
  { id: "binding", label: "Account signs the binding message", ms: null, state: "wait" },
  { id: "link", label: "Verification link packed (no amount inside)", ms: null, state: "wait" },
];

export type SealResult = { code: string; proof: Groth16Proof; signals: bigint[]; record: Omit<PositionRecord, "amount">; ruleId: bigint; proveMs: number };

export async function makeSeal(opts: {
  rule: RuleView;
  amount: bigint;
  account: string;
  sign: (message: string) => Promise<string>;
  onStep: (id: Step["id"], patch: Partial<Step>) => void;
  now?: number;
}): Promise<SealResult> {
  const { rule, amount, account, sign, onStep } = opts;
  if (!isTestIssuer(rule.issuer)) throw new Error("This demo can only sign records as the Test issuer. A rule with another issuer needs that issuer's own signed record (Concept).");
  if (amount < rule.threshold) throw new Error(`Below the minimum: ${rule.threshold} units are required. No valid proof exists for this record, so none is made.`);
  const timestamp = BigInt(opts.now ?? Math.floor(Date.now() / 1000));
  const record: PositionRecord = { asset: BigInt(rule.asset), amount, timestamp, account: addressToField(account) };

  const time = async <T,>(id: Step["id"], fn: () => Promise<T> | T): Promise<T> => {
    onStep(id, { state: "run" });
    const t0 = performance.now();
    try {
      const v = await fn();
      onStep(id, { state: "done", ms: Math.round(performance.now() - t0) });
      return v;
    } catch (e) {
      onStep(id, { state: "fail", ms: Math.round(performance.now() - t0), note: e instanceof Error ? e.message : String(e) });
      throw e;
    }
  };

  const sig = await time("record", () => signRecord(TEST_ISSUER_SEED, record));
  const input = circuitInput(record, sig, { ruleId: rule.ruleId, asset: BigInt(rule.asset), threshold: rule.threshold, issuer: rule.issuer });
  const out = await time("proof", () => proveInBrowser(input));
  const signals = out.publicSignals.map((s) => BigInt(s));
  await time("selfcheck", async () => {
    const v = await verifyInBrowser(signals, out.proof);
    if (!v.ok) throw new Error("The new proof did not verify.");
  });
  const binding = await time("binding", () => sign(bindingMessage(rule.ruleId, signals[SIGNAL.nullifier], signals[SIGNAL.accountHash])));
  const code = await time("link", () => encodeSeal({ proof: out.proof, signals, binding: binding as `0x${string}` }));
  return { code, proof: out.proof, signals, record: { asset: record.asset, timestamp, account: record.account }, ruleId: rule.ruleId, proveMs: out.ms };
}
