import { DEFAULT_ASSET } from "@/config/assets";
import { TEST_ISSUER, type IssuerKey } from "@/lib/zk/record";

/*
 * A rule as the site uses it. Rule 0 is the SAMPLE RULE: it lives in this file, not on chain, so the whole flow works before
 * the gate book is deployed and without a wallet. Rules 1+ are read from ZkrynGateBook.
 */
export type RuleView = {
  ruleId: bigint;
  label: string;
  asset: `0x${string}`;
  threshold: bigint;
  issuer: IssuerKey;
  notBefore: number;
  notAfter: number;
  maxAge: number;
  closed: boolean;
  admin: string | null;
  onChain: boolean;
};

export const SAMPLE_RULE: RuleView = {
  ruleId: 0n,
  label: `Sample rule: at least 100 ${DEFAULT_ASSET.ticker} units, Test issuer records, at most 7 days old`,
  asset: DEFAULT_ASSET.address,
  threshold: 100n,
  issuer: TEST_ISSUER,
  notBefore: 0,
  notAfter: 2 ** 40 - 1,
  maxAge: 7 * 24 * 3600,
  closed: false,
  admin: null,
  onChain: false,
};
