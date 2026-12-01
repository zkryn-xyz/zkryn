// Checks behind `npm run verify-deployment` (pure: the caller passes the RPC function, so the rules are unit tested).
//
// How it decides that two addresses run this repository's ZkrynSealVerifier and ZkrynGateBook:
//   - ZkrynSealVerifier has no constructor arguments and no immutables: its runtime must equal this build's runtime byte for
//     byte, and its creation transaction's input must equal this build's creation code.
//   - ZkrynGateBook has one immutable (verifier). Its runtime must equal this build's runtime with that 32-byte slot filled
//     with the verifier address, and its creation input must be this build's creation code + abi.encode(verifier).
//   - verifier() on the book must return the verifier address; chainBlock(), ruleCount() and sealCount() must answer.

export const CHAIN_ID = 4663;
const SEL = {
  verifier: "0x2b7ac3f3", // verifier()
  chainBlock: "0xd0e22f9d", // chainBlock()
  ruleCount: "0xf6bcf633", // ruleCount()
  sealCount: "0x726804ab", // sealCount()
};

const isAddr = (a) => typeof a === "string" && /^0x[0-9a-fA-F]{40}$/.test(a);
const isTx = (h) => typeof h === "string" && /^0x[0-9a-fA-F]{64}$/.test(h);
const isHex = (h) => typeof h === "string" && /^0x[0-9a-fA-F]*$/.test(h);
const same = (a, b) => String(a ?? "").toLowerCase() === String(b ?? "").toLowerCase();
const word = (addr) => addr.toLowerCase().replace(/^0x/, "").padStart(64, "0");

/** Expected runtime of the book with its immutable `verifier` filled in. */
export function expectedBookRuntime(ART, verifier) {
  const c = ART.ZkrynGateBook;
  let hex = c.runtime.toLowerCase().replace(/^0x/, "");
  for (const im of c.immutables) {
    if (im.name !== "verifier" || im.length !== 32) throw new Error(`unexpected immutable ${im.name}`);
    hex = hex.slice(0, im.start * 2) + word(verifier) + hex.slice((im.start + im.length) * 2);
  }
  return "0x" + hex;
}

export const expectedBookCreation = (ART, verifier) => ART.ZkrynGateBook.creation.toLowerCase() + word(verifier);

/** input: { book, bookTx, verifier, verifierTx, rpc, ART }. Returns { ok, lines }. */
export async function verifyDeployment({ book, bookTx, verifier, verifierTx, rpc, ART }) {
  const lines = [];
  let failed = false;
  const ok = (m) => lines.push(`OK   ${m}`);
  const fail = (m) => {
    failed = true;
    lines.push(`FAIL ${m}`);
  };
  const done = () => ({ ok: !failed, lines });

  try {
    const id = await rpc("eth_chainId", []);
    if (Number(BigInt(id)) !== CHAIN_ID) {
      fail(`chain id ${id}, expected ${CHAIN_ID}`);
      return done();
    }
    ok(`chain id ${CHAIN_ID} (Robinhood Chain)`);
  } catch (e) {
    fail(`chain id unreadable: ${e.message}`);
    return done();
  }
  if (!isAddr(book) || !isAddr(verifier)) {
    fail("give --book <address> and --verifier <address>");
    return done();
  }

  const checkCode = async (name, addr, want) => {
    try {
      const c = await rpc("eth_getCode", [addr, "latest"]);
      if (!isHex(c) || c.length <= 2) throw new Error(`no code at ${addr}`);
      if (String(c).toLowerCase() === want) ok(`${name} at ${addr}: runtime matches this build byte for byte`);
      else fail(`${name} at ${addr}: runtime differs from this build`);
    } catch (e) {
      fail(`${name}: ${e.message}`);
    }
  };
  await checkCode("ZkrynSealVerifier", verifier, ART.ZkrynSealVerifier.runtime.toLowerCase());
  await checkCode("ZkrynGateBook", book, expectedBookRuntime(ART, verifier));

  try {
    const [v, b, r, s] = await Promise.all(
      [SEL.verifier, SEL.chainBlock, SEL.ruleCount, SEL.sealCount].map((data) => rpc("eth_call", [{ to: book, data }, "latest"])),
    );
    if (isHex(v) && v.length === 66 && same("0x" + v.slice(26), verifier)) ok("verifier() on the book is the verifier given");
    else fail("verifier() on the book is not the verifier given");
    if ([b, r, s].every((x) => isHex(x) && x.length === 66) && BigInt(b) > 0n) ok(`chainBlock() = ${BigInt(b)}, ruleCount() = ${BigInt(r)}, sealCount() = ${BigInt(s)}`);
    else fail("chainBlock() / ruleCount() / sealCount() did not answer as expected");
  } catch (e) {
    fail(`views unreadable: ${e.message}`);
  }

  const checkTx = async (name, hash, addr, want, note) => {
    if (!isTx(hash)) {
      fail(`${name}: no valid creation tx given; runtime alone is not a full match`);
      return;
    }
    try {
      const [t, rc] = await Promise.all([rpc("eth_getTransactionByHash", [hash]), rpc("eth_getTransactionReceipt", [hash])]);
      if (!t || !rc) fail(`${name}: creation tx ${hash} not found`);
      else if (rc.status !== "0x1") fail(`${name}: creation tx failed`);
      else if (!same(rc.contractAddress, addr)) fail(`${name}: tx created ${rc.contractAddress}, not ${addr}`);
      else if (t.to) fail(`${name}: tx has a recipient, not a deployment`);
      else if (String(t.input).toLowerCase() === want) ok(`${name}: creation input is exactly this build's creation code ${note}`);
      else fail(`${name}: creation input differs from this build`);
    } catch (e) {
      fail(`${name}: creation tx unreadable: ${e.message}`);
    }
  };
  await checkTx("ZkrynSealVerifier", verifierTx, verifier, ART.ZkrynSealVerifier.creation.toLowerCase(), "(no constructor arguments)");
  await checkTx("ZkrynGateBook", bookTx, book, expectedBookCreation(ART, verifier), "+ abi.encode(verifier)");
  return done();
}
