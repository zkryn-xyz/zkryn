import type { RuleView } from "@/config/rules";
import { isTestIssuer, SIGNAL } from "@/lib/zk/record";

/*
 * The verdict of a verification link, from the individual checks. Pure: the page runs the checks (snarkjs in the browser, the
 * verifier through eth_call, the binding signature) and passes their results here, so the rules are unit tested.
 * The verdict never contains an amount: the inputs do not have one.
 */

export type CheckState = "pass" | "fail" | "warn" | "pending" | "skip";
export type Check = { id: string; label: string; state: CheckState; detail: string };

export type CheckInputs = {
  signals: bigint[];
  rule: RuleView | null;
  browserProof: boolean | null;
  chainProof: { ok: boolean; how: string } | null;
  binding: { ok: boolean; signer: string | null; sample: boolean } | null;
  nowSec: number;
  sealOnChain?: { recorded: boolean; detail: string } | null;
};

export const MAX_CLOCK_SKEW = 300;

const fmt = (t: number) => new Date(t * 1000).toISOString().replace("T", " ").slice(0, 16) + " UTC";

export function runChecks(x: CheckInputs): { checks: Check[]; met: boolean; recordTime: number } {
  const s = x.signals;
  const recordTime = Number(s[SIGNAL.timestamp]);
  const checks: Check[] = [];
  const pend = (v: unknown) => v === null || v === undefined;

  checks.push({
    id: "browser",
    label: "Proof verifies in this browser",
    state: pend(x.browserProof) ? "pending" : x.browserProof ? "pass" : "fail",
    detail: "snarkjs Groth16 verify with the published verification key.",
  });
  checks.push({
    id: "chain",
    label: "Proof verifies on Robinhood Chain",
    state: pend(x.chainProof) ? "pending" : x.chainProof!.ok ? "pass" : "fail",
    detail: x.chainProof?.how ?? "ZkrynSealVerifier.verifyProof through eth_call.",
  });

  const r = x.rule;
  if (!r) {
    checks.push({ id: "rule", label: "Rule found", state: "fail", detail: `No rule #${s[SIGNAL.ruleId]} could be read.` });
  } else {
    const same =
      s[SIGNAL.ruleId] === r.ruleId &&
      s[SIGNAL.asset] === BigInt(r.asset) &&
      s[SIGNAL.threshold] === r.threshold &&
      s[SIGNAL.issuerAx] === r.issuer.ax &&
      s[SIGNAL.issuerAy] === r.issuer.ay;
    checks.push({
      id: "rule",
      label: "Proof answers this rule",
      state: same ? "pass" : "fail",
      detail: same ? `Asset, minimum (${r.threshold} units), issuer key and rule number all match ${r.onChain ? `rule #${r.ruleId}` : "the sample rule"}.` : "The proof was made for a different asset, minimum, issuer or rule.",
    });
    const test = isTestIssuer({ ax: s[SIGNAL.issuerAx], ay: s[SIGNAL.issuerAy] });
    checks.push({
      id: "issuer",
      label: "Issuer key",
      state: same ? (test ? "warn" : "pass") : "fail",
      detail: test ? "Test issuer. Its key is public, so every record it signs is SIMULATED data." : "The rule's own issuer key.",
    });
    const inWindow = recordTime >= r.notBefore && recordTime <= r.notAfter;
    const future = recordTime > x.nowSec + MAX_CLOCK_SKEW;
    const age = x.nowSec - recordTime;
    const fresh = !future && age <= r.maxAge;
    checks.push({
      id: "window",
      label: "Validity window",
      state: inWindow && fresh && !r.closed ? "pass" : "fail",
      detail: r.closed
        ? "The rule's admin closed this rule."
        : !inWindow
          ? "The record time is outside the rule's window."
          : future
            ? "The record time is in the future."
            : !fresh
              ? `The record is from ${fmt(recordTime)}, older than the rule allows (${Math.round(r.maxAge / 3600)} h).`
              : `Record from ${fmt(recordTime)}; the rule accepts records up to ${Math.round(r.maxAge / 3600)} h old.`,
    });
  }

  checks.push({
    id: "binding",
    label: "Bound to the account",
    state: pend(x.binding) ? "pending" : x.binding!.ok ? (x.binding!.sample ? "warn" : "pass") : "fail",
    detail: pend(x.binding)
      ? "Checking the binding signature."
      : x.binding!.ok
        ? x.binding!.sample
          ? `Signed by the SAMPLE account ${x.binding!.signer} (its key is public: this proves the flow, not a person).`
          : `Signed by ${x.binding!.signer}, whose Poseidon hash is the proof's account hash.`
        : "The binding signature does not come from the account the proof was made for.",
  });

  if (x.sealOnChain) {
    checks.push({ id: "seal", label: "Seal on chain", state: x.sealOnChain.recorded ? "pass" : "skip", detail: x.sealOnChain.detail });
  }

  const required = ["browser", "chain", "rule", "issuer", "window", "binding"];
  const met = required.every((id) => {
    const c = checks.find((k) => k.id === id);
    return c && (c.state === "pass" || c.state === "warn");
  });
  return { checks, met, recordTime };
}

export function verdictText(threshold: bigint, recordTime: number): string {
  return `Requirement ≥${threshold} units met at ${fmt(recordTime)}`;
}
