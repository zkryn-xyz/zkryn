import { NextResponse } from "next/server";
import { isAddress } from "@/config/brand";
import { allowPublic, badBody, readBody, tooLarge, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { dryRunCreateRule } from "@/lib/server/book";
import { fail } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

type Body = { from?: string; asset?: string; threshold?: string; issuerAx?: string; issuerAy?: string; notBefore?: number; notAfter?: number; maxAge?: number; label?: string };

/*
 * POST /api/dryrun: createRule as an eth_call on Robinhood Chain, from the given address (default 0x…0001), against the deployed
 * gate book or, before deployment, its bytecode from this build under a code override. Returns the rule number it would get or
 * the refusal, plus the exact calldata. Nothing is sent.
 */
export async function POST(request: Request) {
  if (!(await allowPublic(getStore(), request, "dryrun", 15, 300))) return tooMany();
  const r = await readBody<Body>(request, 2048);
  if (!r.ok) return r.tooLarge ? tooLarge() : badBody();
  const b = r.value;
  const dec = (v: unknown) => (typeof v === "string" && /^[0-9]{1,78}$/.test(v) ? BigInt(v) : null);
  const int = (v: unknown, max: number) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max ? v : null);
  const from = b.from && isAddress(b.from) ? b.from : "0x0000000000000000000000000000000000000001";
  const threshold = dec(b.threshold);
  const ax = dec(b.issuerAx);
  const ay = dec(b.issuerAy);
  const nb = int(b.notBefore, 2 ** 40 - 1);
  const na = int(b.notAfter, 2 ** 40 - 1);
  const age = int(b.maxAge, 2 ** 32 - 1);
  if (!b.asset || !isAddress(b.asset) || threshold === null || threshold >= 1n << 64n || ax === null || ay === null || nb === null || na === null || age === null || typeof b.label !== "string" || b.label.length > 200) return badBody();
  try {
    const out = await dryRunCreateRule(from, { asset: b.asset, threshold, issuerAx: ax, issuerAy: ay, notBefore: nb, notAfter: na, maxAge: age, label: b.label });
    return NextResponse.json({ from, ...out }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return fail(e);
  }
}
