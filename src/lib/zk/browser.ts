"use client";

import type { Groth16Proof } from "@/lib/zk/pack";

/*
 * snarkjs in the browser. The library's own browser build (public/zk/snarkjs.min.js, copied from the snarkjs package by
 * scripts/circuit-build.mjs) is loaded on demand with a script tag, so the bundler never touches it. The circuit wasm and the
 * proving key are fetched from /zk/. Every input stays in this tab: nothing here calls the site's server.
 */

type Snark = {
  groth16: {
    fullProve: (input: Record<string, string>, wasm: string, zkey: string) => Promise<{ proof: Groth16Proof; publicSignals: string[] }>;
    verify: (vk: unknown, signals: string[], proof: Groth16Proof) => Promise<boolean>;
  };
};

let loading: Promise<Snark> | null = null;

export function loadSnark(): Promise<Snark> {
  const w = window as unknown as { snarkjs?: Snark };
  if (w.snarkjs) return Promise.resolve(w.snarkjs);
  loading ??= new Promise<Snark>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "/zk/snarkjs.min.js";
    s.async = true;
    s.onload = () => (w.snarkjs ? resolve(w.snarkjs) : reject(new Error("snarkjs did not load")));
    s.onerror = () => {
      loading = null;
      reject(new Error("Could not load the prover (snarkjs)."));
    };
    document.head.appendChild(s);
  });
  return loading;
}

let vkCache: unknown = null;
export async function verificationKey() {
  if (vkCache) return vkCache;
  const r = await fetch("/zk/verification_key.json");
  if (!r.ok) throw new Error("Could not load the verification key.");
  vkCache = await r.json();
  return vkCache;
}

export async function proveInBrowser(input: Record<string, string>) {
  const snark = await loadSnark();
  const t0 = performance.now();
  const out = await snark.groth16.fullProve(input, "/zk/zkryn_threshold.wasm", "/zk/zkryn_threshold_final.zkey");
  return { ...out, ms: Math.round(performance.now() - t0) };
}

export async function verifyInBrowser(signals: bigint[], proof: Groth16Proof) {
  const [snark, vk] = await Promise.all([loadSnark(), verificationKey()]);
  const t0 = performance.now();
  const ok = await snark.groth16.verify(vk, signals.map(String), proof);
  return { ok, ms: Math.round(performance.now() - t0) };
}
