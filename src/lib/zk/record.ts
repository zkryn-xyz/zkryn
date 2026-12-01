import { poseidon1, poseidon2, poseidon5 } from "poseidon-lite";
import { derivePublicKey, signMessage, verifySignature } from "@zk-kit/eddsa-poseidon";

/*
 * The position record and everything the circuit (circuits/zkryn_threshold.circom) recomputes.
 *
 *   accountHash = Poseidon(account)                       account = 20-byte address as a field element
 *   M           = Poseidon(DOMAIN, asset, amount, timestamp, accountHash)
 *   signature   = EdDSA (Baby Jubjub, Poseidon) by the issuer over M
 *   nullifier   = Poseidon(signature.S, ruleId)
 *
 * The amount is only ever an input to M and to the circuit's comparison. It is never part of a public signal, a link, a log
 * line or a contract call.
 */

/** "zkryn-v1" as big-endian ASCII. Must equal DOMAIN in the circuit. */
export const RECORD_DOMAIN = 0x7a6b72796e2d7631n;

/**
 * TEST ISSUER. Its seed is public on purpose: anyone can sign as it, so every record it signs is SIMULATED data.
 * A real issuer (a venue or broker that knows positions) would keep its own key on its own server: Concept.
 */
export const TEST_ISSUER_SEED = "zkryn-test-issuer-v1";

export const UINT64_MAX = (1n << 64n) - 1n;
export const TIMESTAMP_MAX = (1n << 40n) - 1n;

export type IssuerKey = { ax: bigint; ay: bigint };
export type RecordSig = { r8x: bigint; r8y: bigint; s: bigint };
export type PositionRecord = { asset: bigint; amount: bigint; timestamp: bigint; account: bigint };

export function addressToField(address: string): bigint {
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) throw new Error("not an address");
  return BigInt(address);
}

export function accountHash(address: string): bigint {
  return poseidon1([addressToField(address)]);
}

export function recordMessage(r: PositionRecord): bigint {
  return poseidon5([RECORD_DOMAIN, r.asset, r.amount, r.timestamp, poseidon1([r.account])]);
}

export function issuerKeyFromSeed(seed: string): IssuerKey {
  const [ax, ay] = derivePublicKey(seed);
  return { ax: BigInt(ax), ay: BigInt(ay) };
}

export const TEST_ISSUER: IssuerKey = issuerKeyFromSeed(TEST_ISSUER_SEED);

export function isTestIssuer(k: IssuerKey): boolean {
  return k.ax === TEST_ISSUER.ax && k.ay === TEST_ISSUER.ay;
}

export function checkRecord(r: PositionRecord): string | null {
  if (r.amount < 0n || r.amount > UINT64_MAX) return "amount must fit in 64 bits";
  if (r.timestamp <= 0n || r.timestamp > TIMESTAMP_MAX) return "timestamp out of range";
  if (r.account <= 0n || r.account >= 1n << 160n) return "account must be a 20-byte address";
  if (r.asset <= 0n || r.asset >= 1n << 160n) return "asset must be a 20-byte address";
  return null;
}

/** Signs as the given issuer seed. In this demo only the public Test issuer seed is ever used. */
export function signRecord(seed: string, r: PositionRecord): RecordSig {
  const bad = checkRecord(r);
  if (bad) throw new Error(bad);
  const sig = signMessage(seed, recordMessage(r));
  return { r8x: BigInt(sig.R8[0]), r8y: BigInt(sig.R8[1]), s: BigInt(sig.S) };
}

export function verifyRecordSig(r: PositionRecord, sig: RecordSig, issuer: IssuerKey): boolean {
  return verifySignature(recordMessage(r), { R8: [sig.r8x, sig.r8y], S: sig.s }, [issuer.ax, issuer.ay]);
}

export function nullifierOf(sigS: bigint, ruleId: bigint): bigint {
  return poseidon2([sigS, ruleId]);
}

export type RuleTerms = { ruleId: bigint; asset: bigint; threshold: bigint; issuer: IssuerKey };

/** Circuit input as decimal strings (snarkjs wants strings). Refuses before proving when the amount is below the threshold. */
export function circuitInput(r: PositionRecord, sig: RecordSig, rule: RuleTerms): Record<string, string> {
  if (r.asset !== rule.asset) throw new Error("record asset differs from the rule's asset");
  if (r.amount < rule.threshold) throw new Error("below threshold");
  if (rule.threshold > UINT64_MAX) throw new Error("threshold must fit in 64 bits");
  return {
    asset: r.asset.toString(),
    threshold: rule.threshold.toString(),
    timestamp: r.timestamp.toString(),
    issuerAx: rule.issuer.ax.toString(),
    issuerAy: rule.issuer.ay.toString(),
    ruleId: rule.ruleId.toString(),
    amount: r.amount.toString(),
    account: r.account.toString(),
    sigR8x: sig.r8x.toString(),
    sigR8y: sig.r8y.toString(),
    sigS: sig.s.toString(),
  };
}

/** Public signals the circuit must output for this record, in snarkjs order. */
export function expectedSignals(r: PositionRecord, sig: RecordSig, rule: RuleTerms): bigint[] {
  return [poseidon1([r.account]), nullifierOf(sig.s, rule.ruleId), r.asset, rule.threshold, r.timestamp, rule.issuer.ax, rule.issuer.ay, rule.ruleId];
}

export const SIGNAL = { accountHash: 0, nullifier: 1, asset: 2, threshold: 3, timestamp: 4, issuerAx: 5, issuerAy: 6, ruleId: 7 } as const;
