import fs from "node:fs";
import path from "node:path";
import { BRAND, CHAIN, explorerAddress, explorerTx, shortAddress } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAMES, bookLive, verifierLive } from "@/config/contracts";
import { SAMPLE_ACCOUNT, SAMPLE_ACCOUNT_SEED_TEXT } from "@/lib/zk/binding";
import { TEST_ISSUER, TEST_ISSUER_SEED } from "@/lib/zk/record";
import { pageMeta } from "@/lib/seo";
import manifest from "../../../public/zk/manifest.json";

export const metadata = pageMeta({
  path: "/setup",
  title: "Circuit and trusted setup | Zkryn",
  description: "The circom circuit, the public Powers of Tau file and the single-contributor phase 2 behind Zkryn's Groth16 proofs, with every file hash, the Test issuer key and the contracts.",
});

export const dynamic = "force-static";

export default function SetupPage() {
  const circuit = fs.readFileSync(path.join(process.cwd(), "circuits/zkryn_threshold.circom"), "utf8");
  const rows: [string, React.ReactNode][] = [
    ["Proof system", "Groth16 on BN254 (snarkjs 0.7.6)"],
    ["Circuit", `${manifest.circuit} · ${manifest.compiler}`],
    ["Constraints", `${manifest.constraints.nonLinear.toLocaleString("en-US")} non-linear + ${manifest.constraints.linear.toLocaleString("en-US")} linear · ${manifest.constraints.publicInputs} public inputs, ${manifest.constraints.privateInputs} private, ${manifest.constraints.outputs} outputs`],
    [
      "Phase 1 (Powers of Tau)",
      <>
        {manifest.ptau.source}.{" "}
        <a className="underline" href={manifest.ptau.url} target="_blank" rel="noreferrer">
          File
        </a>{" "}
        · sha256 <span className="mono break-all">{manifest.ptau.sha256}</span>
      </>,
    ],
    ["Phase 2 contribution", <span key="c" className="mono break-all">{manifest.contributionHash}</span>],
    ["Circuit hash", <span key="h" className="mono break-all">{manifest.circuitHash}</span>],
    ["r1cs sha256", <span key="r" className="mono break-all">{manifest.r1cs_sha256}</span>],
  ];
  return (
    <div className="wrap pb-10 pt-20">
      <p className="tag">Setup</p>
      <h1 className="h2 mt-4 max-w-[900px]">
        The circuit and the keys. <span className="dim">Everything a checker needs to reproduce a proof, with hashes.</span>
      </h1>
      <p className="alert warn mt-8 max-w-[900px] !text-[15px]" data-testid="setup-warning">
        Single-contributor setup, demo only. Phase 2 has one contribution, made on the build machine. Whoever made it could forge proofs if they kept the randomness, so a
        seal here is a demonstration, not something to rely on for real stakes. A multi-party ceremony is Concept.
      </p>

      <section className="mt-12 grid gap-8 lg:grid-cols-[1fr_1fr]">
        <div className="panel p-6">
          <h2 className="h3">Trusted setup</h2>
          <div className="mt-3">
            {rows.map(([k, v]) => (
              <div key={k} className="kv !grid-cols-1 sm:!grid-cols-[180px_minmax(0,1fr)]">
                <span>{k}</span>
                <span className="!text-left text-[14px]">{v}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="panel p-6">
          <h2 className="h3">Files served to your browser</h2>
          <div className="mt-3">
            {Object.entries(manifest.files).map(([f, h]) => (
              <div key={f} className="kv !grid-cols-1 sm:!grid-cols-[220px_minmax(0,1fr)]">
                <a className="underline" href={`/zk/${f}`}>
                  /zk/{f}
                </a>
                <span className="mono !text-left text-[12px] break-all">sha256 {h}</span>
              </div>
            ))}
          </div>
          <p className="body-m mt-4 text-[14px]">
            Rebuild them yourself: <span className="mono">npm run circuit:build</span> compiles the circuit, checks the Powers of Tau hash and makes a NEW phase 2 key (so a new
            verifier). The full list lives in <a className="underline" href="/zk/manifest.json">/zk/manifest.json</a>.
          </p>
        </div>
      </section>

      <section className="mt-8 grid gap-8 lg:grid-cols-2">
        <div className="panel p-6">
          <h2 className="h3">Test issuer (public key, simulated records)</h2>
          <p className="body-m mt-2 text-[14px]">EdDSA on Baby Jubjub with Poseidon. The private seed is published on purpose so the demo works for anyone; it is the reason every record it signs is simulated data.</p>
          <div className="kv mt-3">
            <span>Seed</span>
            <span className="mono">{TEST_ISSUER_SEED}</span>
          </div>
          <div className="kv">
            <span>Ax</span>
            <span className="mono text-[12px] break-all">{TEST_ISSUER.ax.toString()}</span>
          </div>
          <div className="kv">
            <span>Ay</span>
            <span className="mono text-[12px] break-all">{TEST_ISSUER.ay.toString()}</span>
          </div>
          <h2 className="h3 mt-8">Sample account (public key)</h2>
          <div className="kv mt-3">
            <span>Address</span>
            <span className="mono text-[12px] break-all">{SAMPLE_ACCOUNT.address}</span>
          </div>
          <div className="kv">
            <span>Key</span>
            <span className="mono text-[12px]">keccak256(&quot;{SAMPLE_ACCOUNT_SEED_TEXT}&quot;)</span>
          </div>
        </div>
        <div className="panel p-6">
          <h2 className="h3">Contracts on {CHAIN.name}</h2>
          <div className="kv mt-3">
            <span>{CONTRACT_NAMES.verifier}</span>
            <span>
              {verifierLive() ? (
                <a className="mono underline" href={explorerAddress(CONTRACTS.verifier)} target="_blank" rel="noreferrer">
                  {CONTRACTS.verifier}
                </a>
              ) : (
                "not deployed yet"
              )}
            </span>
          </div>
          <div className="kv">
            <span>{CONTRACT_NAMES.book}</span>
            <span>
              {bookLive() ? (
                <a className="mono underline" href={`${explorerAddress(CONTRACTS.book)}?tab=logs`} target="_blank" rel="noreferrer">
                  {CONTRACTS.book}
                </a>
              ) : (
                "not deployed yet"
              )}
            </span>
          </div>
          {verifierLive() && CONTRACTS.verifierTx ? (
            <div className="kv">
              <span>Verifier creation</span>
              <span>
                <a className="mono underline" href={explorerTx(CONTRACTS.verifierTx)} target="_blank" rel="noreferrer">
                  {shortAddress(CONTRACTS.verifierTx, 10, 8)}
                </a>{" "}
                · block {CONTRACTS.verifierBlock.toLocaleString("en-US")}
              </span>
            </div>
          ) : null}
          {bookLive() && CONTRACTS.bookTx ? (
            <div className="kv">
              <span>Gate book creation</span>
              <span>
                <a className="mono underline" href={explorerTx(CONTRACTS.bookTx)} target="_blank" rel="noreferrer">
                  {shortAddress(CONTRACTS.bookTx, 10, 8)}
                </a>{" "}
                · block {CONTRACTS.block.toLocaleString("en-US")}
              </span>
            </div>
          ) : null}
          <p className="body-m mt-4 text-[14px]">
            The verifier is generated by snarkjs from this key. The gate book holds rules and seals: no funds, no global admin, no upgrade.{" "}
            {verifierLive()
              ? `Both were deployed by one wallet; anyone can confirm they run this repository's code with npm run verify-deployment.`
              : `Before deployment, ${BRAND.name} runs the verifier's bytecode through eth_call with a code override, so the on-chain check works today.`}
          </p>
          <h2 className="h3 mt-8">Concept (not built)</h2>
          <ul className="body-m mt-2 grid gap-1 text-[14px]">
            <li>· a real issuer that signs actual positions</li>
            <li>· a multi-party phase 2 ceremony</li>
            <li>· several assets or a sum of positions in one proof</li>
            <li>· {BRAND.symbol} token features</li>
          </ul>
        </div>
      </section>

      <section className="mt-8">
        <div className="panel p-6">
          <h2 className="h3">The circuit</h2>
          <pre className="code mt-4 max-h-[560px] overflow-auto !whitespace-pre !text-[12px]" data-testid="circuit-source">
            {circuit}
          </pre>
        </div>
      </section>
    </div>
  );
}
