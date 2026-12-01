import { hashMessage, keccak256, recoverAddress, toBytes, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { accountHash } from "@/lib/zk/record";

/*
 * Account binding. The proof's accountHash is Poseidon(account). The trader's wallet signs a plain-text message naming the rule,
 * the nullifier and that hash (personal_sign); a verifier recovers the signer and checks Poseidon(signer) == accountHash.
 * On chain the binding is msg.sender itself (the gate book computes the hash), so no signature is needed there.
 */

/**
 * SAMPLE ACCOUNT. Its private key is public on purpose (keccak256 of the text below), so the default visitor path works
 * without a wallet. Anyone can sign as it: a seal for it proves nothing about a real person.
 */
export const SAMPLE_ACCOUNT_SEED_TEXT = "zkryn sample account v1";
export const SAMPLE_ACCOUNT_KEY = keccak256(toBytes(SAMPLE_ACCOUNT_SEED_TEXT));
export const SAMPLE_ACCOUNT = privateKeyToAccount(SAMPLE_ACCOUNT_KEY);

export function bindingMessage(ruleId: bigint, nullifier: bigint, aHash: bigint): string {
  return [
    "Zkryn account binding",
    "I made this threshold proof for my own account. It does not reveal my position size.",
    `Rule: ${ruleId === 0n ? "sample rule (not on chain)" : `#${ruleId}`}`,
    `Nullifier: 0x${nullifier.toString(16).padStart(64, "0")}`,
    `Account hash: 0x${aHash.toString(16).padStart(64, "0")}`,
    "Chain: Robinhood Chain (4663)",
  ].join("\n");
}

export async function signAsSample(message: string): Promise<Hex> {
  return SAMPLE_ACCOUNT.signMessage({ message });
}

/** Recovers the signer of a binding and says whether its Poseidon hash is the proof's accountHash. */
export async function checkBinding(ruleId: bigint, nullifier: bigint, aHash: bigint, signature: Hex): Promise<{ ok: boolean; signer: string | null }> {
  try {
    const signer = await recoverAddress({ hash: hashMessage(bindingMessage(ruleId, nullifier, aHash)), signature });
    return { ok: accountHash(signer) === aHash, signer };
  } catch {
    return { ok: false, signer: null };
  }
}

export const isSampleAccount = (a: string | null | undefined) => !!a && a.toLowerCase() === SAMPLE_ACCOUNT.address.toLowerCase();
