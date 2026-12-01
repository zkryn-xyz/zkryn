import { BRAND, CHAIN } from "@/config/brand";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/api-docs",
  title: "API notes | Zkryn",
  description: "Zkryn's public endpoints: on-chain proof verification, rules and seals, deployment proof, health and the circuit files.",
});

const ROUTES: { m: string; p: string; d: string }[] = [
  { m: "POST", p: "/api/verify-onchain", d: `Body {"a":[x,y],"b":[[x1,x0],[y1,y0]],"c":[x,y],"signals":[8 decimals]} (Solidity order). Runs ZkrynSealVerifier.verifyProof on ${CHAIN.name} via eth_call (the deployed verifier, or its bytecode under a code override). 20 per minute per network. The body has no amount field; none exists.` },
  { m: "GET", p: "/api/rules", d: "Every rule and seal from ZkrynGateBook's events, whole history, gaps reported. Empty until deployment." },
  { m: "POST", p: "/api/dryrun", d: `createRule as an eth_call (from, asset, threshold, issuerAx, issuerAy, notBefore, notAfter, maxAge, label): the rule number it would get, or the refusal, plus the calldata. Nothing is sent.` },
  { m: "GET", p: "/api/proof", d: "Chain id from the RPC, latest block, contract addresses with code, event counts, circuit file hashes and setup facts, commit." },
  { m: "GET", p: "/api/health", d: "Short liveness answer: chain id and commit." },
  { m: "GET", p: "/api/chain", d: "Head block, gas price, Chainlink ETH/USD, contract code and the rule assets' live identity." },
  { m: "POST", p: "/api/rpc", d: "Read-only JSON-RPC relay for this site's own calls (allowlisted targets, gas cap, budget per network)." },
  { m: "GET", p: "/zk/manifest.json", d: "Circuit, Powers of Tau source and hash, contribution hash, sha256 of every prover file." },
  { m: "GET", p: "/llms.txt", d: "Plain-text summary for agents and crawlers." },
];

export default function ApiDocs() {
  return (
    <div className="wrap pb-10 pt-20">
      <p className="tag">API</p>
      <h1 className="h2 mt-4">
        Public endpoints. <span className="dim">Read-only, rate limited, no keys.</span>
      </h1>
      <div className="mt-10 overflow-x-auto">
        <table className="tbl min-w-[720px]">
          <thead>
            <tr>
              <th>Method</th>
              <th>Path</th>
              <th>What it does</th>
            </tr>
          </thead>
          <tbody>
            {ROUTES.map((r) => (
              <tr key={r.p}>
                <td className="mono">{r.m}</td>
                <td className="mono">
                  {r.m === "GET" ? (
                    <a className="underline" href={r.p}>
                      {r.p}
                    </a>
                  ) : (
                    r.p
                  )}
                </td>
                <td className="text-muted">{r.d}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="body-m mt-8 max-w-[760px] text-[14px]">
        A verification link is <span className="mono">{BRAND.url}/verify/&lt;code&gt;</span>, where the code is base64url of 578 bytes: version, the proof (8 words), the eight public signals and a
        65-byte binding signature. Decode it with <span className="mono">src/lib/zk/pack.ts</span>.
      </p>
    </div>
  );
}
