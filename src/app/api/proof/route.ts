import { BRAND, CHAIN, TOKEN, hasGithub } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAMES, bookLive, verifierLive } from "@/config/contracts";
import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { bookView } from "@/lib/server/book";
import { headBlock, rpcBatch } from "@/lib/server/chainread";
import { ok } from "@/lib/server/respond";
import manifest from "../../../../public/zk/manifest.json";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/*
 * GET /api/proof: what anyone can check about this deployment in one request: chain id answered by the RPC, latest block,
 * the contract addresses with whether code is there, event counts from the gate book's own logs, the circuit files' hashes and
 * the trusted-setup facts, the token address, and the build's commit. Linked from llms.txt and the footer.
 */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "proof", 20, 600))) return tooMany();
  let chainId: number | null = null;
  let latest: number | null = null;
  let code: (boolean | null)[] = [null, null];
  try {
    latest = await headBlock();
    const zero = "0x0000000000000000000000000000000000000000";
    const r = await rpcBatch<string>([
      { method: "eth_chainId", params: [] },
      { method: "eth_getCode", params: [verifierLive() ? CONTRACTS.verifier : zero, "latest"] },
      { method: "eth_getCode", params: [bookLive() ? CONTRACTS.book : zero, "latest"] },
    ]);
    chainId = typeof r[0] === "string" ? Number(BigInt(r[0])) : null;
    code = [verifierLive() ? typeof r[1] === "string" && r[1].length > 2 : null, bookLive() ? typeof r[2] === "string" && r[2].length > 2 : null];
  } catch {
    // reported as null below
  }
  let events: Record<string, number> | null = null;
  let counts: { rules: number; seals: number } | null = null;
  let scanned: unknown = null;
  try {
    const v = await bookView();
    events = v.deployed ? v.counts : null;
    counts = v.deployed ? { rules: v.rules.length, seals: v.seals.length } : null;
    scanned = v.scanned;
  } catch {
    // left null
  }
  const entry = (live: boolean, address: string, hasCode: boolean | null, tx: string) =>
    live ? { address, hasCode, deployTx: tx || null, explorer: `${CHAIN.explorer}/address/${address}?tab=logs` } : { address: null, status: "not deployed yet" };
  return ok(
    {
      site: BRAND.url,
      chain: { name: CHAIN.name, expectedChainId: CHAIN.id, chainIdFromRpc: chainId, latestBlock: latest, explorer: CHAIN.explorer },
      contracts: {
        [CONTRACT_NAMES.verifier]: { ...entry(verifierLive(), CONTRACTS.verifier, code[0], CONTRACTS.verifierTx), deployBlock: verifierLive() ? CONTRACTS.verifierBlock : null },
        [CONTRACT_NAMES.book]: { ...entry(bookLive(), CONTRACTS.book, code[1], CONTRACTS.bookTx), deployBlock: bookLive() ? CONTRACTS.block : null },
      },
      beforeDeployment: verifierLive() ? null : "Proofs are still checked on Robinhood Chain: eth_call runs ZkrynSealVerifier's bytecode from this build under a code override (POST /api/verify-onchain).",
      events,
      counts,
      logScan: scanned,
      circuit: {
        files: manifest.files,
        ptau: manifest.ptau,
        contributionHash: manifest.contributionHash,
        setup: "single-contributor setup, demo only",
        constraints: manifest.constraints,
      },
      issuer: "Test issuer only (public key, simulated records)",
      token: { symbol: BRAND.symbol, address: TOKEN.isLive ? BRAND.ca : null, status: TOKEN.isLive ? "live" : "TBA" },
      source: { repository: hasGithub ? BRAND.github : null },
      commit: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.NEXT_PUBLIC_COMMIT ?? null,
      readAt: Date.now(),
    },
    10,
  );
}
