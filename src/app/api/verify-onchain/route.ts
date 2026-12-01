import { NextResponse } from "next/server";
import { allowPublic, badBody, readBody, tooLarge, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { verifyOnChain } from "@/lib/server/book";
import { fail } from "@/lib/server/respond";
import { parseProofBody } from "@/lib/zk/input";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

/*
 * POST /api/verify-onchain {a, b, c, signals}: runs ZkrynSealVerifier.verifyProof on Robinhood Chain through eth_call (the
 * deployed verifier, or its bytecode under a code override before deployment). The body holds a proof and its eight public
 * signals; there is no amount to send. Nothing is logged or stored.
 */
export async function POST(request: Request) {
  if (!(await allowPublic(getStore(), request, "vchain", 20, 400))) return tooMany();
  const body = await readBody<unknown>(request, 4096);
  if (!body.ok) return body.tooLarge ? tooLarge() : badBody();
  const p = parseProofBody(body.value);
  if (!p) return badBody();
  try {
    const r = await verifyOnChain(p);
    return NextResponse.json(r, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return fail(e);
  }
}
