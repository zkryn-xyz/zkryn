import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expectedBookCreation, expectedBookRuntime, verifyDeployment } from "./verify-lib.mjs";

const A = (n) => `0x${n.toString(16).padStart(40, "0")}`;
const BOOK = A(0xb00c);
const VER = A(0x5ea1);
const TXV = `0x${"ab".repeat(32)}`;
const TXB = `0x${"cd".repeat(32)}`;
const ART = JSON.parse(readFileSync(new URL("../src/lib/contracts/artifacts.json", import.meta.url), "utf8")).contracts;
const W = (n) => `0x${n.toString(16).padStart(64, "0")}`;

function chain(over = {}) {
  const codes = { [VER]: ART.ZkrynSealVerifier.runtime, [BOOK]: expectedBookRuntime(ART, VER), ...over.codes };
  const txs = {
    [TXV]: { input: ART.ZkrynSealVerifier.creation, to: null, created: VER, status: "0x1" },
    [TXB]: { input: over.bookInput ?? expectedBookCreation(ART, VER), to: null, created: over.created ?? BOOK, status: over.status ?? "0x1" },
  };
  return async (method, params) => {
    if (method === "eth_chainId") return over.chainId ?? "0x1237";
    if (method === "eth_getCode") return codes[params[0]] ?? "0x";
    if (method === "eth_call") {
      const d = params[0].data;
      if (d === "0x2b7ac3f3") return over.verifierWord ?? "0x" + VER.slice(2).padStart(64, "0");
      if (d === "0xd0e22f9d") return over.head ?? W(124000000);
      return W(2);
    }
    if (method === "eth_getTransactionByHash") return txs[params[0]] ? { input: txs[params[0]].input, to: txs[params[0]].to } : null;
    if (method === "eth_getTransactionReceipt") return txs[params[0]] ? { status: txs[params[0]].status, contractAddress: txs[params[0]].created } : null;
    throw new Error(method);
  };
}
const run = (over = {}, args = {}) => verifyDeployment({ book: BOOK, bookTx: TXB, verifier: VER, verifierTx: TXV, rpc: chain(over), ART, ...args });

test("the verifier has no immutables; the book has exactly the verifier immutable", () => {
  assert.equal(ART.ZkrynSealVerifier.immutables.length, 0);
  assert.ok(ART.ZkrynGateBook.immutables.length >= 1);
  assert.ok(ART.ZkrynGateBook.immutables.every((i) => i.name === "verifier"));
});

test("a faithful deployment matches", async () => {
  const r = await run();
  assert.equal(r.ok, true, r.lines.join("\n"));
  assert.equal(r.lines.filter((l) => l.startsWith("OK")).length, 7);
});

test("wrong chain, wrong code, wrong verifier link, dead views, wrong tx or no tx fail", async () => {
  assert.equal((await run({ chainId: "0x1" })).ok, false);
  assert.equal((await run({ codes: { [BOOK]: "0x6000" } })).ok, false);
  assert.equal((await run({ codes: { [BOOK]: expectedBookRuntime(ART, A(7)) } })).ok, false);
  assert.equal((await run({ verifierWord: W(7) })).ok, false);
  assert.equal((await run({ head: "0x" })).ok, false);
  assert.equal((await run({ bookInput: expectedBookCreation(ART, A(7)) })).ok, false);
  assert.equal((await run({ created: A(9) })).ok, false);
  assert.equal((await run({ status: "0x0" })).ok, false);
  assert.equal((await run({}, { bookTx: undefined })).ok, false);
});

test("an unreachable RPC fails, never passes", async () => {
  const r = await verifyDeployment({ book: BOOK, bookTx: TXB, verifier: VER, verifierTx: TXV, rpc: async () => { throw new Error("down"); }, ART });
  assert.equal(r.ok, false);
});
