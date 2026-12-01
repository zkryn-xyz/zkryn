// Copies the snarkjs browser build from node_modules to public/zk/ before every build (the file is not committed).
// The version is pinned in package.json; the sha256 must equal the one in public/zk/manifest.json.
import { createHash } from "node:crypto";
import { copyFileSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "node_modules", "snarkjs", "build", "snarkjs.min.js");
const dst = path.join(root, "public", "zk", "snarkjs.min.js");
copyFileSync(src, dst);
const want = JSON.parse(readFileSync(path.join(root, "public", "zk", "manifest.json"), "utf8")).files["snarkjs.min.js"];
const got = createHash("sha256").update(readFileSync(dst)).digest("hex");
if (got !== want) {
  console.error(`snarkjs.min.js sha256 ${got} differs from manifest ${want}`);
  process.exit(1);
}
console.log("snarkjs browser build copied to public/zk (sha256 matches the manifest)");
