// Minimal types for the parts of snarkjs used by the tests and scripts (the browser loads its own bundle, see lib/zk/browser.ts).
declare module "snarkjs" {
  export type Groth16Proof = { pi_a: string[]; pi_b: string[][]; pi_c: string[]; protocol?: string; curve?: string };
  export const groth16: {
    fullProve(input: Record<string, string>, wasm: string, zkey: string): Promise<{ proof: Groth16Proof; publicSignals: string[] }>;
    verify(vk: unknown, signals: string[], proof: Groth16Proof): Promise<boolean>;
  };
}
