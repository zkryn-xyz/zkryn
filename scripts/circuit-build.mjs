#!/usr/bin/env node
// Builds the Zkryn threshold circuit end to end:
//   1. compile circuits/zkryn_threshold.circom with circom 2 (the circom2 npm package, WebAssembly build)
//   2. fetch the public Powers of Tau file (PSE perpetual powers of tau, contribution 80, degree 14) and check its sha256
//   3. Groth16 phase 2: setup + ONE contribution from this machine's random bytes (single-contributor setup, demo only)
//   4. export the verification key, the Solidity verifier (renamed ZkrynSealVerifier) and copy the browser files
// Usage: node scripts/circuit-build.mjs [--keep-zkey]   (re-running creates a NEW key: the deployed verifier must match)
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const C = path.join(root, "circuits");
const B = path.join(C, "build");
const PTAU_URL = "https://pse-trusted-setup-ppot.s3.eu-central-1.amazonaws.com/pot28_0080/ppot_0080_14.ptau";
const PTAU_SHA256 = "3ca1149e9349b22b0ee0649399cfb787677129b7b1189d1899fc0d615d9583db";
const ptau = path.join(C, "ptau", "ppot_0080_14.ptau");
const bin = (n) => path.join(root, "node_modules", ".bin", n);
const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, stdio: "inherit" });
const sha = (f) => createHash("sha256").update(fs.readFileSync(f)).digest("hex");

fs.mkdirSync(B, { recursive: true });
fs.mkdirSync(path.dirname(ptau), { recursive: true });

run(bin("circom2"), ["circuits/zkryn_threshold.circom", "--r1cs", "--wasm", "--sym", "-o", "circuits/build"]);

if (!fs.existsSync(ptau)) {
  console.log("downloading", PTAU_URL);
  const res = await fetch(PTAU_URL);
  if (!res.ok) throw new Error(`ptau download failed: ${res.status}`);
  fs.writeFileSync(ptau, Buffer.from(await res.arrayBuffer()));
}
if (sha(ptau) !== PTAU_SHA256) throw new Error("ptau sha256 mismatch");

const z0 = path.join(B, "zkryn_threshold_0000.zkey");
const z1 = path.join(B, "zkryn_threshold_final.zkey");
run(bin("snarkjs"), ["groth16", "setup", "circuits/build/zkryn_threshold.r1cs", ptau, z0]);
run(bin("snarkjs"), ["zkey", "contribute", z0, z1, "--name=Zkryn single contributor (demo only)", "-e=" + randomBytes(64).toString("hex")]);
const verifyLog = execFileSync(bin("snarkjs"), ["zkey", "verify", "circuits/build/zkryn_threshold.r1cs", ptau, z1], { cwd: root, encoding: "utf8" }).replace(/\x1b\[[0-9;]*m/g, "");
const hexAfter = (label) => {
  const i = verifyLog.lastIndexOf(label);
  return i < 0 ? null : verifyLog.slice(i + label.length).split(/\[INFO\]|\n\S/)[0].replace(/[^0-9a-f]/g, "").slice(0, 128);
};
if (!/ZKey Ok!/.test(verifyLog)) throw new Error("zkey verify failed");
run(bin("snarkjs"), ["zkey", "export", "verificationkey", z1, "public/zk/verification_key.json"]);
run(bin("snarkjs"), ["zkey", "export", "solidityverifier", z1, path.join(B, "verifier.sol")]);

let sol = fs.readFileSync(path.join(B, "verifier.sol"), "utf8");
sol = sol.replace(/contract Groth16Verifier/, "contract ZkrynSealVerifier");
sol = sol.replace(/pragma solidity >=0\.7\.0 <0\.9\.0;/, "pragma solidity 0.8.28;");
fs.writeFileSync(path.join(root, "contracts", "src", "ZkrynSealVerifier.sol"), sol);

fs.copyFileSync(path.join(B, "zkryn_threshold_js", "zkryn_threshold.wasm"), path.join(root, "public", "zk", "zkryn_threshold.wasm"));
fs.copyFileSync(z1, path.join(root, "public", "zk", "zkryn_threshold_final.zkey"));
fs.copyFileSync(path.join(root, "node_modules", "snarkjs", "build", "snarkjs.min.js"), path.join(root, "public", "zk", "snarkjs.min.js"));

const manifest = {
  circuit: "circuits/zkryn_threshold.circom",
  compiler: execFileSync(bin("circom2"), ["--version"], { encoding: "utf8" }).trim().split("\n").pop(),
  ptau: { url: PTAU_URL, sha256: PTAU_SHA256, source: "Privacy & Scaling Explorations perpetual powers of tau, contribution 80, prepared for 2^14 constraints" },
  setup: "Groth16 phase 2 with a single contribution made on the build machine. Demo only: whoever made it could forge proofs if they kept the randomness.",
  files: Object.fromEntries(["zkryn_threshold.wasm", "zkryn_threshold_final.zkey", "verification_key.json", "snarkjs.min.js"].map((f) => [f, sha(path.join(root, "public", "zk", f))])),
  circuitHash: hexAfter("Circuit Hash:"),
  contributionHash: hexAfter("(demo only):"),
  contributor: "Zkryn single contributor (demo only)",
  r1cs_sha256: sha(path.join(B, "zkryn_threshold.r1cs")),
  builtAt: new Date().toISOString(),
};
fs.writeFileSync(path.join(root, "public", "zk", "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(JSON.stringify(manifest, null, 2));
