import { test } from "node:test";
import assert from "node:assert/strict";
import { CONTRACTS, bookLive, verifierLive } from "../config/contracts";
import { FAQ } from "./faq";

// The deployed addresses live in one place; the live flags, tx hashes, blocks and the FAQ copy must agree with it.
test("deployed contracts: addresses, creation txs and blocks are consistent", () => {
  assert.equal(verifierLive(), true);
  assert.equal(bookLive(), true);
  assert.notEqual(CONTRACTS.book.toLowerCase(), CONTRACTS.verifier.toLowerCase());
  for (const tx of [CONTRACTS.verifierTx, CONTRACTS.bookTx]) assert.match(tx, /^0x[0-9a-f]{64}$/);
  assert.ok(CONTRACTS.verifierBlock > 0 && CONTRACTS.block >= CONTRACTS.verifierBlock, "the book is deployed after its verifier");
});

test("FAQ copy follows the live state", () => {
  const onChain = FAQ.find((f) => f.q === "What is on chain today?");
  assert.ok(onChain);
  assert.doesNotMatch(onChain.a, /not deployed/);
  assert.ok(onChain.a.includes(CONTRACTS.book) && onChain.a.includes(CONTRACTS.verifier));
});
