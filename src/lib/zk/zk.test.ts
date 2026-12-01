import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as snarkjs from "snarkjs";
import { SAMPLE_RULE } from "@/config/rules";
import { REASONS } from "@/lib/chain/reasons";
import { bindingMessage, checkBinding, SAMPLE_ACCOUNT, signAsSample } from "@/lib/zk/binding";
import { runChecks, verdictText } from "@/lib/zk/checks";
import { decodeSeal, encodeSeal, PACK_BYTES } from "@/lib/zk/pack";
import { TEST_ISSUER, TEST_ISSUER_SEED, accountHash, addressToField, circuitInput, expectedSignals, issuerKeyFromSeed, signRecord, verifyRecordSig, nullifierOf } from "@/lib/zk/record";

const WASM = "public/zk/zkryn_threshold.wasm";
const ZKEY = "public/zk/zkryn_threshold_final.zkey";
const VK = JSON.parse(fs.readFileSync("public/zk/verification_key.json", "utf8"));
const NOW = 1_764_500_000;
const AMOUNT = 350n;

const rule = { ruleId: 0n, asset: BigInt(SAMPLE_RULE.asset), threshold: 100n, issuer: TEST_ISSUER };
const record = { asset: rule.asset, amount: AMOUNT, timestamp: BigInt(NOW - 60), account: addressToField(SAMPLE_ACCOUNT.address) };

let made: { proof: snarkjs.Groth16Proof; publicSignals: string[] } | null = null;
async function proofOnce(): Promise<{ proof: snarkjs.Groth16Proof; publicSignals: string[] }> {
  made ??= await snarkjs.groth16.fullProve(circuitInput(record, signRecord(TEST_ISSUER_SEED, record), rule), WASM, ZKEY);
  return made;
}

test("the test issuer key is stable and its signatures verify", () => {
  assert.deepEqual(issuerKeyFromSeed(TEST_ISSUER_SEED), TEST_ISSUER);
  const sig = signRecord(TEST_ISSUER_SEED, record);
  assert.ok(verifyRecordSig(record, sig, TEST_ISSUER));
  assert.ok(!verifyRecordSig({ ...record, amount: 351n }, sig, TEST_ISSUER), "a changed amount breaks the signature");
  assert.ok(!verifyRecordSig(record, sig, issuerKeyFromSeed("someone else")));
});

test("below the threshold the site refuses before proving", () => {
  const low = { ...record, amount: 99n };
  assert.throws(() => circuitInput(low, signRecord(TEST_ISSUER_SEED, low), rule), /below threshold/);
});

test("a real proof verifies and its public signals hold no amount", { timeout: 60_000 }, async () => {
  const { proof, publicSignals } = await proofOnce();
  assert.equal(await snarkjs.groth16.verify(VK, publicSignals, proof), true);
  const sig = signRecord(TEST_ISSUER_SEED, record);
  assert.deepEqual(publicSignals, expectedSignals(record, sig, rule).map(String));
  assert.ok(!publicSignals.includes(AMOUNT.toString()));
  // A changed threshold or account hash makes the same proof fail.
  const bad = [...publicSignals];
  bad[3] = "99";
  assert.equal(await snarkjs.groth16.verify(VK, bad, proof), false);
});

test("a circuit given a forged amount cannot produce a witness", { timeout: 60_000 }, async () => {
  const sig = signRecord(TEST_ISSUER_SEED, record);
  const input = { ...circuitInput(record, sig, rule), amount: "1000" }; // signature was over 350
  await assert.rejects(snarkjs.groth16.fullProve(input, WASM, ZKEY));
  const under = { ...circuitInput(record, sig, rule), threshold: "400" }; // 350 < 400
  await assert.rejects(snarkjs.groth16.fullProve(under, WASM, ZKEY));
});

test("the verification code round-trips and has a fixed size", { timeout: 60_000 }, async () => {
  const { proof, publicSignals } = await proofOnce();
  const signals = publicSignals.map(BigInt);
  const binding = await signAsSample(bindingMessage(0n, signals[1], signals[0]));
  const code = encodeSeal({ proof, signals, binding });
  const back = decodeSeal(code);
  assert.deepEqual(back.signals, signals);
  assert.equal(back.binding, binding);
  assert.equal(await snarkjs.groth16.verify(VK, back.signals.map(String), back.proof), true);
  assert.equal(Math.ceil((PACK_BYTES * 4) / 3), code.length);
  assert.throws(() => decodeSeal(code.slice(0, -4)));
  assert.throws(() => decodeSeal("!!"));
});

test("binding: the sample account's signature matches its account hash; another signer does not", async () => {
  const aHash = accountHash(SAMPLE_ACCOUNT.address);
  const nf = nullifierOf(123n, 0n);
  const sig = await signAsSample(bindingMessage(0n, nf, aHash));
  assert.deepEqual(await checkBinding(0n, nf, aHash, sig), { ok: true, signer: SAMPLE_ACCOUNT.address });
  const other = accountHash("0x00000000000000000000000000000000000a11ce");
  assert.equal((await checkBinding(0n, nf, other, sig)).ok, false);
  assert.equal((await checkBinding(1n, nf, aHash, sig)).ok, false, "a binding for another rule does not count");
});

test("checks: all good gives the verdict; stale, wrong rule or failed proof does not", () => {
  const signals = expectedSignals(record, signRecord(TEST_ISSUER_SEED, record), rule);
  const base = { signals, rule: SAMPLE_RULE, browserProof: true, chainProof: { ok: true, how: "x" }, binding: { ok: true, signer: SAMPLE_ACCOUNT.address, sample: true }, nowSec: NOW };
  const good = runChecks(base);
  assert.equal(good.met, true);
  assert.equal(verdictText(100n, good.recordTime), "Requirement ≥100 units met at 2025-11-30 10:52 UTC");
  assert.equal(runChecks({ ...base, nowSec: NOW + 8 * 24 * 3600 }).met, false);
  assert.equal(runChecks({ ...base, browserProof: false }).met, false);
  assert.equal(runChecks({ ...base, chainProof: { ok: false, how: "x" } }).met, false);
  assert.equal(runChecks({ ...base, binding: { ok: false, signer: null, sample: false } }).met, false);
  assert.equal(runChecks({ ...base, rule: { ...SAMPLE_RULE, threshold: 101n } }).met, false);
  assert.equal(runChecks({ ...base, rule: null }).met, false);
  assert.equal(runChecks({ ...base, browserProof: null }).met, false, "pending is not met");
  assert.ok(!JSON.stringify(good.checks).includes(AMOUNT.toString()));
});

test("reason bits match the contract source", () => {
  const sol = fs.readFileSync("contracts/src/ZkrynGateBook.sol", "utf8");
  for (const r of REASONS) {
    const m = sol.match(new RegExp(`${r.name} = 1 << (\\d+);`));
    assert.ok(m, r.name);
    assert.equal(1n << BigInt(m![1]), r.bit, r.name);
  }
  assert.equal((sol.match(/ R_[A-Z_]+ = 1 <</g) ?? []).length, REASONS.length);
});

test("record domain matches the circuit", () => {
  const circom = fs.readFileSync("circuits/zkryn_threshold.circom", "utf8");
  assert.match(circom, /var DOMAIN = 0x7a6b72796e2d7631;/);
  assert.equal(Buffer.from("7a6b72796e2d7631", "hex").toString(), "zkryn-v1");
});

// snarkjs keeps a worker-backed curve alive; end it so the test process exits.
after(async () => {
  const c = (globalThis as { curve_bn128?: { terminate: () => Promise<void> } | null }).curve_bn128;
  if (c) await c.terminate();
});

test("server proof bodies: only a, b, c and eight decimal signals; an amount field is refused", async () => {
  const { parseProofBody } = await import("@/lib/zk/input");
  const ok = { a: ["1", "2"], b: [["3", "4"], ["5", "6"]], c: ["7", "8"], signals: ["1", "2", "3", "4", "5", "6", "7", "8"] };
  assert.ok(parseProofBody(ok));
  assert.equal(parseProofBody({ ...ok, amount: "350" }), null);
  assert.equal(parseProofBody({ ...ok, signals: ok.signals.slice(0, 7) }), null);
  assert.equal(parseProofBody({ ...ok, a: ["0x1", "2"] }), null);
  assert.equal(parseProofBody({ ...ok, c: ["21888242871839275222246405745257275088696311157297823662689037894645226208583", "1"] }), null, "coordinate >= q");
});
