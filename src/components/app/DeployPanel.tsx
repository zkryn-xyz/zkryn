"use client";

import { useState } from "react";
import artifacts from "@/lib/contracts/artifacts.json";
import { CHAIN, explorerAddress, explorerTx } from "@/config/brand";
import { waitForReceipt, explain } from "@/lib/client";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";

/*
 * Owner tool (localhost only): deploys ZkrynSealVerifier, then ZkrynGateBook(verifier), from the connected wallet, using the
 * exact creation code in src/lib/contracts/artifacts.json (what verify-deployment compares against). Afterwards: paste the
 * addresses, block and txs into src/config/contracts.ts, run verify-deployment and the Blockscout kit, then delete this page.
 */
type Done = { address: string; tx: string; block: number; gas: string };

export function DeployPanel() {
  const wallet = useWallet();
  const { open } = useWalletModal();
  const [ver, setVer] = useState<Done | null>(null);
  const [book, setBook] = useState<Done | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const deploy = async (name: "ZkrynSealVerifier" | "ZkrynGateBook", data: string, set: (d: Done) => void) => {
    setErr(null);
    setBusy(name);
    try {
      const hash = await wallet.sendTransaction({ data });
      const rc = await waitForReceipt(hash, 300_000);
      if (!rc.ok || !rc.contractAddress) throw new Error("The deployment failed.");
      const r = await fetch("/api/rpc", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getTransactionReceipt", params: [hash] }) });
      const j = (await r.json()) as { result?: { gasUsed?: string } };
      set({ address: rc.contractAddress, tx: hash, block: rc.blockNumber, gas: j.result?.gasUsed ? BigInt(j.result.gasUsed).toString() : "?" });
    } catch (e) {
      setErr(explain(e));
    } finally {
      setBusy(null);
    }
  };

  const art = artifacts.contracts as unknown as Record<string, { creation: string }>;
  return (
    <div className="wrap grid max-w-[860px] gap-6 py-16">
      <h1 className="h2">Deploy (owner, localhost only)</h1>
      <p className="body-m">
        Network {CHAIN.name} ({CHAIN.id}). Wallet: {wallet.address ?? "not connected"}. Two transactions: the verifier (no arguments), then the gate book with the verifier address.
      </p>
      {!wallet.address ? (
        <button type="button" className="btn btn-white w-fit" onClick={open}>
          Connect wallet
        </button>
      ) : null}
      <div className="panel grid gap-3 p-6">
        <h2 className="h3">1. ZkrynSealVerifier</h2>
        <button type="button" className="btn btn-white w-fit" disabled={!wallet.address || !!busy || !!ver} onClick={() => deploy("ZkrynSealVerifier", art.ZkrynSealVerifier.creation, setVer)} data-testid="deploy-verifier">
          {busy === "ZkrynSealVerifier" ? "Deploying…" : ver ? "Deployed" : "Deploy the verifier"}
        </button>
        {ver ? <Result d={ver} /> : null}
      </div>
      <div className="panel grid gap-3 p-6">
        <h2 className="h3">2. ZkrynGateBook(verifier)</h2>
        <button
          type="button"
          className="btn btn-white w-fit"
          disabled={!ver || !!busy || !!book}
          onClick={() => ver && deploy("ZkrynGateBook", art.ZkrynGateBook.creation + ver.address.slice(2).toLowerCase().padStart(64, "0"), setBook)}
          data-testid="deploy-book"
        >
          {busy === "ZkrynGateBook" ? "Deploying…" : book ? "Deployed" : "Deploy the gate book"}
        </button>
        {book ? <Result d={book} /> : null}
      </div>
      {err ? <p className="alert bad">{err}</p> : null}
      {ver && book ? (
        <pre className="code" data-testid="deploy-config">{`// src/config/contracts.ts
const DEPLOYED = {
  book: "${book.address.toLowerCase()}",
  verifier: "${ver.address.toLowerCase()}",
  block: ${book.block},
  bookTx: "${book.tx}",
  verifierTx: "${ver.tx}",
};
// then: npm run verify-deployment -- --verifier ${ver.address.toLowerCase()} --verifier-tx ${ver.tx} --book ${book.address.toLowerCase()} --book-tx ${book.tx}`}</pre>
      ) : null}
    </div>
  );
}

function Result({ d }: { d: Done }) {
  return (
    <p className="text-[14px]">
      <a className="mono underline" href={explorerAddress(d.address)} target="_blank" rel="noreferrer">
        {d.address}
      </a>{" "}
      · block {d.block} · gas {d.gas} ·{" "}
      <a className="underline" href={explorerTx(d.tx)} target="_blank" rel="noreferrer">
        tx
      </a>
    </p>
  );
}
