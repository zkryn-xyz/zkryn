import { BRAND, CHAIN, hasGithub } from "@/config/brand";
import { CONTRACTS, bookLive, verifierLive } from "@/config/contracts";

export const dynamic = "force-static";

export function GET() {
  const lines = [
    `# ${BRAND.name}`,
    "",
    `> ${BRAND.slogan} ${BRAND.tagline} A trader proves that a signed position record (asset, amount, time, account) meets a group's minimum, for example at least 100 units of one ${CHAIN.name} stock token, without revealing the amount. The proof is a Groth16 zero-knowledge proof of a circom 2 circuit that checks the issuer's EdDSA-Poseidon signature and amount >= threshold; it is made in the browser with snarkjs. A verification link checks the proof in the browser and on ${CHAIN.name} (ZkrynSealVerifier through eth_call), the issuer key, the account binding (personal_sign) and the validity window, and shows only "Requirement >=N units met at <time>". The gate book contract (ZkrynGateBook) holds group rules and records seals without any amount. Demo data only: records come from a public Test issuer (simulated), the trusted setup has a single contributor (demo only). Prototype; no token needed. Not affiliated with Robinhood.`,
    "",
    `Network: ${CHAIN.name} (chain ${CHAIN.id}), gas ETH`,
    `Make a proof: ${BRAND.url}/prove (sample account and sample rule, no wallet needed)`,
    `Check a proof: ${BRAND.url}/verify (paste a link or open the sample)`,
    `Rules and seals: ${BRAND.url}/rules (JSON: ${BRAND.url}/api/rules)`,
    `Circuit and trusted setup: ${BRAND.url}/setup (files and hashes: ${BRAND.url}/zk/manifest.json)`,
    `On-chain verify: POST ${BRAND.url}/api/verify-onchain {"a":[..],"b":[[..],[..]],"c":[..],"signals":[8 decimals]}`,
    `API notes: ${BRAND.url}/api-docs`,
    `Proof of deployment: ${BRAND.url}/api/proof`,
    `Health: ${BRAND.url}/api/health`,
    `ZkrynSealVerifier: ${verifierLive() ? CONTRACTS.verifier : "not deployed yet"}`,
    `ZkrynGateBook: ${bookLive() ? CONTRACTS.book : "not deployed yet"}`,
    ...(hasGithub ? [`Source: ${BRAND.github}`] : []),
    ...(BRAND.hasX ? [`X: ${BRAND.x}`] : []),
  ];
  return new Response(lines.join("\n") + "\n", { headers: { "content-type": "text/plain; charset=utf-8" } });
}
