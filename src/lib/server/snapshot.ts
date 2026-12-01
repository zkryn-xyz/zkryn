import "server-only";
import { decodeFunctionResult, encodeFunctionData } from "viem";
import { ASSETS, BEACON_SLOT, STOCK_BEACON } from "@/config/assets";
import { ETH_USD_FEED } from "@/config/chainfacts";
import { CONTRACTS, bookLive, verifierLive } from "@/config/contracts";
import { ERC20_ABI, FEED_ABI } from "@/lib/abi";
import { rpcBatch } from "@/lib/server/chainread";

/*
 * Light live facts for every page: head block and its time, gas price, Chainlink ETH/USD, whether Zkryn's contracts have
 * code, and for each rule asset its live identity (symbol + the stock-token beacon in its ERC-1967 beacon slot).
 */

export type AssetFact = { address: string; symbol: string | null; beaconOk: boolean | null };

export type ChainSnapshot = {
  block: number | null;
  time: number | null;
  gasPriceWei: string | null;
  ethUsd: { price: number; updatedAt: number; feed: string } | null;
  bookCode: boolean | null;
  verifierCode: boolean | null;
  assets: AssetFact[];
  readAt: number;
};

const SYMBOL = encodeFunctionData({ abi: ERC20_ABI, functionName: "symbol" });

export async function readSnapshot(): Promise<ChainSnapshot> {
  const calls: { method: string; params: unknown[] }[] = [
    { method: "eth_getBlockByNumber", params: ["latest", false] },
    { method: "eth_gasPrice", params: [] },
    { method: "eth_call", params: [{ to: ETH_USD_FEED, data: encodeFunctionData({ abi: FEED_ABI, functionName: "latestRoundData" }) }, "latest"] },
    { method: "eth_getCode", params: [bookLive() ? CONTRACTS.book : ETH_USD_FEED, "latest"] },
    { method: "eth_getCode", params: [verifierLive() ? CONTRACTS.verifier : ETH_USD_FEED, "latest"] },
    ...ASSETS.flatMap((a) => [
      { method: "eth_call", params: [{ to: a.address, data: SYMBOL }, "latest"] },
      { method: "eth_getStorageAt", params: [a.address, BEACON_SLOT, "latest"] },
    ]),
  ];
  const r = await rpcBatch<unknown>(calls).catch(() => calls.map(() => null));
  const blk = r[0] as { number?: string; timestamp?: string } | null;
  let ethUsd: ChainSnapshot["ethUsd"] = null;
  try {
    if (typeof r[2] === "string" && r[2].length > 2) {
      const [, answer, , updatedAt] = decodeFunctionResult({ abi: FEED_ABI, functionName: "latestRoundData", data: r[2] as `0x${string}` });
      if (answer > 0n) ethUsd = { price: Number(answer) / 1e8, updatedAt: Number(updatedAt), feed: ETH_USD_FEED };
    }
  } catch {
    ethUsd = null;
  }
  const has = (x: unknown) => typeof x === "string" && x.length > 2;
  const assets = ASSETS.map((a, i) => {
    const sym = r[5 + i * 2];
    const slot = r[6 + i * 2];
    let symbol: string | null = null;
    try {
      symbol = typeof sym === "string" && sym.length > 2 ? (decodeFunctionResult({ abi: ERC20_ABI, functionName: "symbol", data: sym as `0x${string}` }) as string) : null;
    } catch {
      symbol = null;
    }
    const beaconOk = typeof slot === "string" ? slot.toLowerCase().endsWith(STOCK_BEACON.slice(2)) : null;
    return { address: a.address, symbol, beaconOk };
  });
  return {
    block: blk?.number ? Number(BigInt(blk.number)) : null,
    time: blk?.timestamp ? Number(BigInt(blk.timestamp)) : null,
    gasPriceWei: typeof r[1] === "string" ? BigInt(r[1]).toString() : null,
    ethUsd,
    bookCode: bookLive() ? has(r[3]) : null,
    verifierCode: verifierLive() ? has(r[4]) : null,
    assets,
    readAt: Date.now(),
  };
}
