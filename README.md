# Zkryn

Trading groups often ask for a screenshot of a position before letting someone in. The trader has to show the exact size, and the admin still cannot tell whether the picture is real or when it was taken. Zkryn lets a trader prove one thing only: "my position on asset A was at least N units at time T, for this account". The proof is a Groth16 zero-knowledge proof made in the trader's own browser from a signed position record; the group checks it from a link and on Robinhood Chain and sees "requirement met at <time>", never the number.

Prove your trading position meets a requirement without sharing its exact size. Zero-knowledge entry seals for trading groups on Robinhood Chain.

## Read this before anything else

This repository is the working code behind https://zkryn.xyz.

- **The zero-knowledge part is real.** A circom 2 circuit (10,415 constraints) checks an issuer's EdDSA-Poseidon signature over the record and that units ≥ minimum. snarkjs makes the Groth16 proof in the browser; the same proof verifies on Robinhood Chain with the generated Solidity verifier. The units stay in the browser tab: no request carries them.
- **The data is simulated.** Records are signed by a Test issuer whose key is public (seed `zkryn-test-issuer-v1`), so anyone can sign any number as it. A real issuer, such as a venue that knows positions and keeps its own key, is planned, not built.
- **The trusted setup is a demo.** Phase 1 is a public Powers of Tau file (PSE perpetual powers of tau, contribution 80); phase 2 has a single contribution made at build time. Whoever made it could forge proofs if they kept the randomness. Single-contributor setup, demo only.
- **The contracts are deployed on Robinhood Chain and verified on Blockscout.** `ZkrynSealVerifier` checks proofs; `ZkrynGateBook` holds group rules and seals (rule, account, record time, nullifier, never an amount). `verify-deployment` matches both addresses to this repository byte for byte (see Contracts). No rule or seal had been written when this snapshot was taken.
- **What nothing here claims:** a seal says a signed record met a minimum at one time. It says nothing about the position afterwards, it is not financial advice, and nothing promises any value for $ZKRYN.

## Layout

| Path | What it is |
|---|---|
| `circuits/` | `zkryn_threshold.circom`, the threshold circuit. Built files are in `public/zk/`. |
| `contracts/` | Solidity sources (`src/`: the gate book, the generated verifier, the Poseidon library) and Foundry tests (`test/`, fixtures are real proofs). |
| `src/app/` | Pages (`/`, `/prove`, `/verify`, `/rules`, `/setup`, `/token`, `/api-docs`) and API routes (Next.js App Router). |
| `src/components/` | Interface components; `app/` holds the prover, the verifier page and the rules desk. |
| `src/config/` | `brand.ts` (name, ticker, token address, links), `contracts.ts` (deployed addresses), `assets.ts` (official stock tokens a rule can name), `rules.ts` (the sample rule). |
| `src/lib/zk/` | Record signing, circuit input, browser prover, link codec, account binding, verdict rules (all unit tested). |
| `src/lib/` | Chain reads, the read-only RPC relay, rate limits, transaction fees. |
| `scripts/` | `circuit-build.mjs` (compile + setup), `make-fixtures.mts`, `contracts-artifacts.mjs`, `verify-deployment.mjs`. |
| `public/zk/` | Circuit wasm, proving key, verification key and `manifest.json` with every hash. The snarkjs browser build is copied here from `node_modules` before each build (`scripts/copy-prover.mjs` checks its sha256). |

## Run the tests

Node.js 20 or newer.

```
npm install
npm run typecheck
npm test
```

Contracts use [Foundry](https://book.getfoundry.sh/):

```
cd contracts
bash setup.sh
forge test
forge test --match-contract Fork --fork-url https://rpc.mainnet.chain.robinhood.com --evm-version cancun -vv
```

Rebuild the circuit and the keys (this makes a NEW proving key and a NEW verifier; regenerate the fixtures after it):

```
npm run circuit:build
npx tsx scripts/make-fixtures.mts
```

### What was checked for this snapshot

30 Nov 2026 (UTC), Node.js 25.8, forge 1.5.1: `npm run typecheck` exit 0; `npm test` 37 pass / 0 fail (a real proof made and verified in Node, a forged amount and a too-high minimum both fail witness generation, link round trip, binding, verdict rules, reason-bit parity with the contract, relay, rate limits, verify-deployment rules); `npm run build` 25 routes; `forge test` 33 passed (unit and hostile cases, 4 fuzz tests, 3 invariants over real proofs, 2 fork tests on Robinhood Chain: `verifyProof` 237,840 gas, first `submitProof` 489,629 gas). A browser end-to-end run on an anvil fork of Robinhood Chain (chain id 4663) with injected wallets passed 8 of 8 steps (wallet dialog and added network, header width at 360/390/1440, a no-wallet proof whose amount appears in no request, a rule written from one wallet, a proof bound and sealed from another, replay refused before signing, the verification page with every check passing, a forged binding failing) and `verify-deployment` printed MATCH for the fork deployment and MISMATCH for swapped addresses (deploy gas: verifier 479,212, gate book 3,708,372). It needs a local chain and Playwright and is not part of `npm test`.

1 Dec 2026, after the mainnet deployment: `npm run typecheck` exit 0; `npm test` 39 pass / 0 fail (two new checks: the deployed addresses, creation transactions and blocks are consistent, and the FAQ follows the live state); `npm run build` 24 routes (the local deploy page is removed); `verify-deployment` MATCH against Robinhood Chain mainnet; a real fixture proof `true` and two tampered copies `false` on the deployed verifier.

## Look at the site

```
npm install
npm run build
npm start
```

Open http://localhost:7120. Everything works with no configuration: press Generate proof on `/prove` (sample account, sample rule), then open the link. Rules and seals are read from the deployed gate book. Optional: `ROBINHOOD_RPC_URL` (an https RPC URL that accepts `eth_call` state overrides and `eth_getLogs`) and `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` (32 hex characters); without the second, WalletConnect shows "Not configured".

## Contracts

| Contract | Address | Explorer |
|---|---|---|
| ZkrynSealVerifier | `0xc329c823cbfc3c0635c58a1f42b44b7ba0b8324f` | [Blockscout](https://robinhoodchain.blockscout.com/address/0xc329c823cbfc3c0635c58a1f42b44b7ba0b8324f?tab=contract) · [creation tx](https://robinhoodchain.blockscout.com/tx/0xa1fe73b766005668c0c0b4f0ad9406bb42a241cadabc1e75a835cdd8aea14ed2) (block 127,317,145) |
| ZkrynGateBook | `0x4f79935dce721903d46d7a05f9ac9551b5458d43` | [Blockscout](https://robinhoodchain.blockscout.com/address/0x4f79935dce721903d46d7a05f9ac9551b5458d43?tab=contract) · [creation tx](https://robinhoodchain.blockscout.com/tx/0xba28c6d7046e18deecd870b056da17562e709de8230d942e64524195fd26a9bf) (block 127,317,254) |

Both were deployed on 1 Dec 2026 by one wallet; the gate book's constructor argument is the verifier above. Both are verified on Blockscout with solc 0.8.28 (optimizer 200 runs, EVM paris, no metadata hash).

`ZkrynGateBook(verifier)` stores rules (asset, minimum units, issuer key, record window, maximum record age) written by any wallet, which becomes that rule's admin and can only close it or hand it over. `submitProof` verifies the Groth16 proof against the rule, computes the account hash from `msg.sender` itself (so a proof made for one account cannot be recorded by another), refuses a used nullifier and records a seal. `checkSubmit` returns every refusal as a bitmask before anything is sent. There is no owner, no global admin, no fee, no upgrade, and the contract holds no funds.

## Verify a deployment

```
npm run verify-deployment -- --verifier 0xc329c823cbfc3c0635c58a1f42b44b7ba0b8324f --verifier-tx 0xa1fe73b766005668c0c0b4f0ad9406bb42a241cadabc1e75a835cdd8aea14ed2 --book 0x4f79935dce721903d46d7a05f9ac9551b5458d43 --book-tx 0xba28c6d7046e18deecd870b056da17562e709de8230d942e64524195fd26a9bf
```

The script compares the bytecode on Robinhood Chain with the build in this repository (the book's `verifier` immutable filled in, its creation input = creation code + the verifier address) and prints MATCH or the first difference. On 1 Dec 2026 it printed MATCH for the addresses above (chain id 4663, both runtimes and both creation inputs identical, `verifier()` on the book = the verifier, `ruleCount()` 0, `sealCount()` 0). A real proof from the test fixtures returned `true` from the deployed `verifyProof` through `eth_call`; the same proof with the minimum changed, or with one proof point changed, returned `false`. Set `VERIFY_RPC_URL` to use another RPC.

## Add the network to your wallet

| Field | Value |
|---|---|
| Network | Robinhood Chain |
| Chain ID | 4663 |
| Currency | ETH |
| RPC | https://rpc.mainnet.chain.robinhood.com |
| Explorer | https://robinhoodchain.blockscout.com |

The site offers to add it when you connect.

## Data sources and limits

- Robinhood Chain RPC: head block, gas price, Chainlink ETH/USD (`0x78f3556b67e17df817d51ef5a990cdaf09e8d3a9`), the rule assets' symbol and stock-token beacon slot, the verifier through `eth_call`, rules and seals from the gate book's logs. Cached a few seconds; a value that cannot be read shows "…" or "unreachable", never a guess.
- Rule assets are official Robinhood Chain stock tokens identified by contract address (TSLA `0x322f0929c4625ed5bad873c95208d54e1c003b2d`, NVDA `0xd0601ce157db5bdc3162bbac2a2c8af5320d9eec`, SPY `0x117cc2133c37b721f49de2a7a74833232b3b4c0c`), never by ticker.
- Positions come from the Test issuer only: simulated.
- The proving key (5.5 MB) and circuit (2.8 MB) download on first use.

## Token

$ZKRYN is the community token of Zkryn on Robinhood Chain. Contract address: announced on https://zkryn.xyz/token at launch. It has no promised value. Token features are a concept and not built; nothing on the site needs the token.

## Deploy your own

1. Import the repository into a Next.js host (framework preset Next.js, root `./`). No variable is required.
2. Optional variables:

| Variable | What it is for | Format |
|---|---|---|
| `ROBINHOOD_RPC_URL` | Server reads (state-override calls, logs) | https URL |
| `NEXT_PUBLIC_ROBINHOOD_RPC_URL` | Browser read override | https URL |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | WalletConnect | 32 hex characters |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Shared rate-limit store | https URL, token string |

3. After the deploy: `/` answers 200, `/api/chain` returns a block, `/api/proof` shows chain id 4663.
4. Contracts: deploy `ZkrynSealVerifier` (no arguments), then `ZkrynGateBook` with the verifier address. Put both addresses, the book's block and both creation transactions into `src/config/contracts.ts`, then run `npm run verify-deployment`.

## Contributing

Fork the repository, branch from `main`, and run `npm run typecheck`, `npm test` and `npm run build`, and `bash setup.sh && forge test` in `contracts/` before opening a pull request. For a bug, open an issue with the expected and actual behavior and minimal steps. Keep private keys, seed phrases and environment values out of issues.

## Security

Please do not open a public issue for a suspected vulnerability. Use GitHub private vulnerability reporting: open the **Security** tab of this repository and choose **Report a vulnerability**. If that tab does not offer it, write to security@zkryn.xyz. The circuit, the contracts, the API routes and transaction building are in scope; wallets, RPC providers and explorers are not. There is no bug bounty.

## Notices and license

This project's original code is released under the [MIT License](LICENSE). Third-party material shipped: `contracts/src/ZkrynSealVerifier.sol` is generated by snarkjs and keeps its GPL-3.0 header; `contracts/src/ZkrynPoseidon1.sol` is adapted from poseidon-solidity (MIT); the snarkjs browser build served at `/zk/snarkjs.min.js` is copied from the snarkjs package at build time (GPL-3.0); the circuit includes circomlib templates (GPL-3.0) at build time; the self-hosted Geist and Chivo Mono fonts are under the SIL Open Font License (`src/fonts/`); wallet logos belong to their projects and are used only to identify each wallet. The Zkryn name, logo and artwork belong to the project and are not licensed for reuse as a brand.
