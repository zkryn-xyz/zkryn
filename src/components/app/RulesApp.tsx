"use client";

import { useState } from "react";
import { encodeFunctionData } from "viem";
import { ASSETS, assetByAddress } from "@/config/assets";
import { CHAIN, explorerAddress, explorerTx, shortAddress } from "@/config/brand";
import { CONTRACTS, bookLive } from "@/config/contracts";
import { BOOK_ABI } from "@/lib/abi";
import { explain, waitForReceipt } from "@/lib/client";
import { TEST_ISSUER } from "@/lib/zk/record";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { useRules } from "@/components/app/useRules";

const fmtTime = (t: number) => new Date(t * 1000).toISOString().replace("T", " ").slice(0, 16) + " UTC";
const age = (s: number) => (s % 86400 === 0 ? `${s / 86400} d` : `${Math.round(s / 3600)} h`);

export function RulesApp() {
  const { data: book, error } = useRules();
  const wallet = useWallet();
  const { open: openWallet } = useWalletModal();
  const [asset, setAsset] = useState<string>(ASSETS[0].address);
  const [threshold, setThreshold] = useState("100");
  const [days, setDays] = useState("30");
  const [maxAgeH, setMaxAgeH] = useState("168");
  const [label, setLabel] = useState("Desk entry: at least 100 units");
  const [dry, setDry] = useState<{ ok: boolean; text: string; data?: string } | null>(null);
  const [sent, setSent] = useState<{ hash: string; ok: boolean | null; slow: boolean } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const args = () => {
    const now = Math.floor(Date.now() / 1000);
    return {
      asset,
      threshold: /^\d{1,19}$/.test(threshold) ? threshold : "0",
      issuerAx: TEST_ISSUER.ax.toString(),
      issuerAy: TEST_ISSUER.ay.toString(),
      notBefore: now - 3600,
      notAfter: now + Math.max(0, Number(days) || 0) * 86400,
      maxAge: Math.round((Number(maxAgeH) || 0) * 3600),
      label: label.slice(0, 80),
    };
  };

  const dryRun = async () => {
    setErr(null);
    setDry(null);
    try {
      const r = await fetch("/api/dryrun", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ from: wallet.address ?? undefined, ...args() }) });
      const j = (await r.json()) as { ok?: boolean; ruleId?: string; error?: string; data?: string; shadow?: boolean; from?: string };
      if (!r.ok) return setErr(j.error ?? "Invalid input.");
      setDry(
        j.ok
          ? { ok: true, data: j.data, text: `createRule would return rule #${j.ruleId} for ${shortAddress(j.from ?? "")}${j.shadow ? " (run on Robinhood Chain against this build's gate book bytecode: not deployed yet, so the number is what a fresh book would give)" : ""}.` }
          : { ok: false, data: j.data, text: `Refused: ${j.error ?? "unknown reason"}` },
      );
    } catch {
      setErr("Could not reach the chain.");
    }
  };

  const send = async () => {
    setErr(null);
    if (!wallet.address) return openWallet();
    const a = args();
    setBusy(true);
    const slow = setTimeout(() => setSent((s) => (s && s.ok === null ? { ...s, slow: true } : s)), 60_000);
    try {
      const data = encodeFunctionData({
        abi: BOOK_ABI,
        functionName: "createRule",
        args: [a.asset as `0x${string}`, BigInt(a.threshold), BigInt(a.issuerAx), BigInt(a.issuerAy), a.notBefore, a.notAfter, a.maxAge, a.label],
      });
      const hash = await wallet.sendTransaction({ to: CONTRACTS.book, data });
      setSent({ hash, ok: null, slow: false });
      const rc = await waitForReceipt(hash, 180_000);
      setSent({ hash, ok: rc.ok, slow: false });
    } catch (e) {
      setErr(explain(e));
    } finally {
      clearTimeout(slow);
      setBusy(false);
    }
  };

  const closeRule = async (id: number) => {
    setErr(null);
    try {
      const hash = await wallet.sendTransaction({ to: CONTRACTS.book, data: encodeFunctionData({ abi: BOOK_ABI, functionName: "closeRule", args: [BigInt(id)] }) });
      setSent({ hash, ok: null, slow: false });
      const rc = await waitForReceipt(hash, 180_000);
      setSent({ hash, ok: rc.ok, slow: false });
    } catch (e) {
      setErr(explain(e));
    }
  };

  const rules = book?.rules ?? [];
  const seals = book?.seals ?? [];
  return (
    <div className="app-light" data-app-page="" data-testid="rules-app">
      <div className="grid gap-2 p-2 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="grid min-w-0 content-start gap-2">
          <div className="ap min-w-0 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-[22px] font-medium tracking-[-0.01em]">Rules</h1>
              {bookLive() ? (
                <a className="chip teal" href={`${CHAIN.explorer}/address/${CONTRACTS.book}?tab=logs`} target="_blank" rel="noreferrer">
                  ZkrynGateBook {shortAddress(CONTRACTS.book)} · events
                </a>
              ) : (
                <span className="chip">ZkrynGateBook: not deployed yet</span>
              )}
            </div>
            <p className="mt-1 text-[13px] text-[#6b6b70]">A group admin (any wallet) writes an entry rule: asset, minimum units, the issuer whose records count, the window and the maximum record age. Each rule has its own admin, who can only close it or hand it over. There is no global admin.</p>
            <div className="mt-3 overflow-x-auto">
              <table className="tbl min-w-[640px]" data-testid="rules-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Rule</th>
                    <th>Asset</th>
                    <th>Minimum</th>
                    <th>Max age</th>
                    <th>Seals</th>
                    <th>Admin</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>0</td>
                    <td>
                      Sample rule <span className="chip warn !h-5 text-[11px]">not on chain</span>
                    </td>
                    <td>{ASSETS[0].ticker}</td>
                    <td>100</td>
                    <td>7 d</td>
                    <td>link only</td>
                    <td>—</td>
                  </tr>
                  {rules.map((r) => (
                    <tr key={r.ruleId}>
                      <td>{r.ruleId}</td>
                      <td>
                        {r.label || "—"} {r.closed ? <span className="chip bad !h-5 text-[11px]">closed</span> : null}
                      </td>
                      <td>
                        <a className="underline" href={explorerAddress(r.asset)} target="_blank" rel="noreferrer">
                          {assetByAddress(r.asset)?.ticker ?? shortAddress(r.asset)}
                        </a>
                      </td>
                      <td>{r.threshold}</td>
                      <td>{age(r.maxAge)}</td>
                      <td>{r.seals}</td>
                      <td className="mono text-[12px]">
                        {shortAddress(r.admin)}
                        {wallet.address && wallet.address.toLowerCase() === r.admin.toLowerCase() && !r.closed ? (
                          <button type="button" className="btn btn-soft btn-sm ml-2" onClick={() => closeRule(r.ruleId)}>
                            Close
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {error && bookLive() ? <p className="alert bad mt-2">{error}</p> : null}
            {book?.scanned?.gaps.length ? <p className="mt-2 text-[12px] text-[#b45309]">Some blocks could not be read ({book.scanned.gaps.length} ranges); the list may be incomplete.</p> : null}
          </div>
          <div className="ap min-w-0 p-4">
            <h2 className="text-[17px] font-medium">Seals on chain</h2>
            {seals.length === 0 ? (
              <p className="mt-2 text-[13px] text-[#6b6b70]">{bookLive() ? "None yet." : "None: the gate book is not deployed yet."} A seal records rule, account, account hash, record time and nullifier. Never an amount.</p>
            ) : (
              <div className="mt-2 overflow-x-auto">
                <table className="tbl min-w-[560px]">
                  <thead>
                    <tr>
                      <th>Seal</th>
                      <th>Rule</th>
                      <th>Account</th>
                      <th>Met at</th>
                      <th>Tx</th>
                    </tr>
                  </thead>
                  <tbody>
                    {seals.map((s) => (
                      <tr key={s.sealId}>
                        <td>#{s.sealId}</td>
                        <td>#{s.ruleId}</td>
                        <td className="mono text-[12px]">{shortAddress(s.account)}</td>
                        <td>{fmtTime(s.recordTime)}</td>
                        <td>
                          <a className="underline" href={explorerTx(s.tx)} target="_blank" rel="noreferrer">
                            {shortAddress(s.tx, 8, 4)}
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
        <aside className="ap grid content-start gap-3 p-4" aria-label="Write a rule">
          <h2 className="text-[17px] font-medium">Write a rule</h2>
          <div className="field">
            <label htmlFor="r-asset">Asset (official {CHAIN.name} stock token)</label>
            <select id="r-asset" className="input" value={asset} onChange={(e) => setAsset(e.target.value)}>
              {ASSETS.map((a) => (
                <option key={a.address} value={a.address}>
                  {a.ticker} · {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="field">
              <label htmlFor="r-min">Minimum units</label>
              <input id="r-min" className="input" inputMode="numeric" value={threshold} onChange={(e) => setThreshold(e.target.value.replace(/\D/g, "").slice(0, 19))} />
            </div>
            <div className="field">
              <label htmlFor="r-age">Max record age (h)</label>
              <input id="r-age" className="input" inputMode="numeric" value={maxAgeH} onChange={(e) => setMaxAgeH(e.target.value.replace(/\D/g, "").slice(0, 5))} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="r-days">Open for (days)</label>
            <input id="r-days" className="input" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, "").slice(0, 3))} />
          </div>
          <div className="field">
            <label htmlFor="r-label">Label (on chain, max 80 bytes)</label>
            <input id="r-label" className="input" value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} />
          </div>
          <div className="field">
            <span className="lbl">Issuer</span>
            <span className="chip warn w-fit">Test issuer (public key, simulated records)</span>
            <span className="text-[12px] text-[#8a8a90]">A real issuer key (a venue that knows positions) is Concept.</span>
          </div>
          <button type="button" className="btn btn-soft" onClick={dryRun} data-testid="rule-dryrun">
            Dry run (no wallet)
          </button>
          {bookLive() ? (
            <button type="button" className="btn btn-teal" onClick={send} disabled={busy} data-testid="rule-send">
              {wallet.address ? (busy ? "Waiting for the wallet…" : "Write the rule on chain") : "Connect wallet to write"}
            </button>
          ) : (
            <p className="text-[12px] text-[#8a8a90]">Writing on chain opens once the gate book is deployed; the dry run already runs this build&apos;s contract on {CHAIN.name}.</p>
          )}
          {dry ? (
            <div className={`alert ${dry.ok ? "ok" : "bad"}`} data-testid="rule-dryrun-result">
              {dry.text}
              {dry.data ? <pre className="code mt-2 max-h-28 !text-[10.5px]">{dry.data.slice(0, 138)}…</pre> : null}
            </div>
          ) : null}
          {err ? <p className="alert bad">{err}</p> : null}
          {sent ? (
            <p className={`alert ${sent.ok === false ? "bad" : "ok"}`}>
              {sent.ok === null ? "Sent, waiting for the block…" : sent.ok ? "Done." : "The transaction failed."}{" "}
              <a className="underline" href={explorerTx(sent.hash)} target="_blank" rel="noreferrer">
                {shortAddress(sent.hash, 10, 6)}
              </a>
              {sent.slow ? " Still no receipt after 60 s: the wallet may not have broadcast it." : ""}
            </p>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
