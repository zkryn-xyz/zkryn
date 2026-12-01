/* Reason bits of ZkrynGateBook.checkSubmit (contracts/src/ZkrynGateBook.sol R_*), in plain words. Parity is unit tested. */

export const REASONS = [
  { bit: 1n << 0n, name: "R_NO_RULE", text: "No rule with that number" },
  { bit: 1n << 1n, name: "R_CLOSED", text: "The rule's admin closed it" },
  { bit: 1n << 2n, name: "R_BEFORE_WINDOW", text: "The record is from before the rule's window" },
  { bit: 1n << 3n, name: "R_AFTER_WINDOW", text: "The record is from after the rule's window" },
  { bit: 1n << 4n, name: "R_FUTURE", text: "The record time is more than 5 minutes ahead of the chain clock" },
  { bit: 1n << 5n, name: "R_STALE", text: "The record is older than the rule allows" },
  { bit: 1n << 6n, name: "R_NULLIFIER_USED", text: "This signed record was already used for this rule" },
  { bit: 1n << 7n, name: "R_BAD_PROOF", text: "The proof does not verify for this rule and this account" },
  { bit: 1n << 8n, name: "R_BAD_SIGNAL", text: "A public value is outside the circuit's range" },
] as const;

export function reasonsOf(bits: bigint) {
  return REASONS.filter((r) => (bits & r.bit) !== 0n);
}
