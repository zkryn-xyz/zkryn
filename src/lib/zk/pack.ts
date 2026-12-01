/*
 * The verification link: /verify/<code>. The code is base64url of a fixed binary layout, so it carries exactly the proof, the
 * eight public signals and the binding signature, and nothing else (no amount exists anywhere in it: the circuit never
 * outputs it).
 *
 *   byte 0        version (1)
 *   bytes 1..256  proof: a.x a.y | b.x0 b.x1 b.y0 b.y1 (snarkjs order) | c.x c.y   (8 x 32 bytes)
 *   bytes 257..512 public signals [accountHash, nullifier, asset, threshold, timestamp, issuerAx, issuerAy, ruleId] (8 x 32)
 *   bytes 513..577 binding signature (65 bytes, r s v)
 */

export const PACK_VERSION = 1;
export const PACK_BYTES = 1 + 256 + 256 + 65;

export type Groth16Proof = { pi_a: string[]; pi_b: string[][]; pi_c: string[]; protocol?: string; curve?: string };
export type SealPackage = { proof: Groth16Proof; signals: bigint[]; binding: `0x${string}` };

const toWord = (n: bigint) => {
  if (n < 0n || n >= 1n << 256n) throw new Error("value out of range");
  const out = new Uint8Array(32);
  let x = n;
  for (let i = 31; i >= 0; i--) {
    out[i] = Number(x & 0xffn);
    x >>= 8n;
  }
  return out;
};
const fromWord = (b: Uint8Array, off: number) => {
  let x = 0n;
  for (let i = 0; i < 32; i++) x = (x << 8n) | BigInt(b[off + i]);
  return x;
};

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64url(code: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(code)) throw new Error("not base64url");
  const s = atob(code.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((code.length + 3) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

export function encodeSeal(p: SealPackage): string {
  if (p.signals.length !== 8) throw new Error("eight public signals expected");
  const sig = p.binding.replace(/^0x/, "");
  if (!/^[0-9a-fA-F]{130}$/.test(sig)) throw new Error("binding signature must be 65 bytes");
  const out = new Uint8Array(PACK_BYTES);
  out[0] = PACK_VERSION;
  const words = [p.proof.pi_a[0], p.proof.pi_a[1], p.proof.pi_b[0][0], p.proof.pi_b[0][1], p.proof.pi_b[1][0], p.proof.pi_b[1][1], p.proof.pi_c[0], p.proof.pi_c[1]].map((x) => BigInt(x));
  [...words, ...p.signals].forEach((w, i) => out.set(toWord(w), 1 + i * 32));
  for (let i = 0; i < 65; i++) out[513 + i] = parseInt(sig.slice(i * 2, i * 2 + 2), 16);
  return b64url(out);
}

export function decodeSeal(code: string): SealPackage {
  const b = unb64url(code.trim());
  if (b.length !== PACK_BYTES) throw new Error(`a verification code is ${PACK_BYTES} bytes, this one is ${b.length}`);
  if (b[0] !== PACK_VERSION) throw new Error(`unknown version ${b[0]}`);
  const w = Array.from({ length: 16 }, (_, i) => fromWord(b, 1 + i * 32));
  const proof: Groth16Proof = {
    pi_a: [w[0].toString(), w[1].toString(), "1"],
    pi_b: [
      [w[2].toString(), w[3].toString()],
      [w[4].toString(), w[5].toString()],
      ["1", "0"],
    ],
    pi_c: [w[6].toString(), w[7].toString(), "1"],
    protocol: "groth16",
    curve: "bn128",
  };
  const binding = ("0x" + Array.from(b.slice(513), (x) => x.toString(16).padStart(2, "0")).join("")) as `0x${string}`;
  return { proof, signals: w.slice(8), binding };
}

/** Solidity calldata shape for verifyProof / submitProof (b coordinates swapped as the verifier expects). */
export function solidityProof(p: Groth16Proof) {
  const n = (x: string) => BigInt(x);
  return {
    a: [n(p.pi_a[0]), n(p.pi_a[1])] as [bigint, bigint],
    b: [
      [n(p.pi_b[0][1]), n(p.pi_b[0][0])],
      [n(p.pi_b[1][1]), n(p.pi_b[1][0])],
    ] as [[bigint, bigint], [bigint, bigint]],
    c: [n(p.pi_c[0]), n(p.pi_c[1])] as [bigint, bigint],
  };
}
