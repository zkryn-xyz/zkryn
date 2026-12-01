/*
 * Assets a rule can name. Each is an official Robinhood Chain stock token, identified by its contract address (never by its
 * ticker): every address below was proven 19 Nov 2026 as a BeaconUpgraded emitter of the official stock-token beacon, and the
 * site re-reads the beacon slot live before showing "official".
 * The POSITION numbers in Zkryn are simulated records from the Test issuer; only the asset identity is real chain data.
 */
export const STOCK_BEACON = "0xe10b6f6b275de231345c20d14ab812db62151b00" as const;
export const BEACON_SLOT = "0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50" as const;

export type Asset = { address: `0x${string}`; ticker: string; name: string };

export const ASSETS: Asset[] = [
  { address: "0x322f0929c4625ed5bad873c95208d54e1c003b2d", ticker: "TSLA", name: "Tesla" },
  { address: "0xd0601ce157db5bdc3162bbac2a2c8af5320d9eec", ticker: "NVDA", name: "NVIDIA" },
  { address: "0x117cc2133c37b721f49de2a7a74833232b3b4c0c", ticker: "SPY", name: "SPDR S&P 500 ETF Trust" },
];

export const DEFAULT_ASSET = ASSETS[0];

export function assetByAddress(a: string | bigint): Asset | null {
  const hex = typeof a === "bigint" ? "0x" + a.toString(16).padStart(40, "0") : a.toLowerCase();
  return ASSETS.find((x) => x.address === hex) ?? null;
}
