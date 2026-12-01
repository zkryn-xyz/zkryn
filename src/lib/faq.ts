import { CONTRACTS, bookLive, verifierLive } from "@/config/contracts";

/* Home page questions (also emitted as FAQPage structured data). Plain claims only: each one is true of this build. */
export const FAQ: { q: string; a: string }[] = [
  {
    q: "What exactly does a proof show?",
    a: "That an issuer signed a record for one account, one asset and one time, and that the record's units were at least the rule's minimum. The verifier learns the asset, the minimum, the time, the issuer key and a hash of the account. It does not learn the units.",
  },
  {
    q: "Is the position data real?",
    a: "Not yet. Records in this demo are signed by a Test issuer whose key is public, so anyone can make one with any number: they are simulated. A real issuer, such as a venue that knows positions and keeps its own key, is Concept.",
  },
  {
    q: "Is the zero-knowledge proof real?",
    a: "Yes. The circuit is circom 2 (10,415 constraints), the proof is Groth16 made by snarkjs in your browser, and the same proof verifies on Robinhood Chain through the generated Solidity verifier. The circuit and the files are listed with their hashes on the Setup page.",
  },
  {
    q: "Can I trust the trusted setup?",
    a: "Not for real stakes. Phase 1 is a public Powers of Tau file; phase 2 has a single contribution made when this site was built. Whoever made it could forge proofs if they kept the randomness. It is a single-contributor setup, for a demo only.",
  },
  {
    q: "How is a proof tied to my account?",
    a: "The proof carries Poseidon(your address). For a link, your wallet signs a short binding message and the checker recovers your address from it. On chain, the gate book computes the hash from msg.sender, so only you can record your seal.",
  },
  {
    q: "Do I need a wallet or the token?",
    a: "No. The sample account and the sample rule work without a wallet, and nothing here needs the token. A wallet is needed only to bind a proof to your own address, record a seal on chain or write a rule.",
  },
  {
    q: "What is on chain today?",
    a: bookLive() && verifierLive()
      ? `ZkrynSealVerifier (${CONTRACTS.verifier}) and ZkrynGateBook (${CONTRACTS.book}) are deployed on Robinhood Chain. Every on-chain check calls the deployed verifier, rules are written with createRule, and seals are recorded with submitProof. The addresses and their creation transactions are on the Setup page and at /api/proof.`
      : "The contracts (ZkrynSealVerifier and ZkrynGateBook) are written and tested but not deployed yet. Until they are, every check still runs the verifier's bytecode on Robinhood Chain through an eth_call, and rule writes can be dry run.",
  },
  {
    q: "Is this financial advice or an exchange?",
    a: "No. Zkryn does not hold funds, place trades or say anything about a position after its record time. Not financial advice. Not affiliated with Robinhood.",
  },
];
