"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { decodeFunctionResult, encodeFunctionData } from "viem";
import { ASSETS, assetByAddress } from "@/config/assets";
import { CHAIN, explorerAddress, explorerTx, shortAddress } from "@/config/brand";
import { CONTRACTS, bookLive } from "@/config/contracts";
import type { RuleView } from "@/config/rules";
import { BOOK_ABI } from "@/lib/abi";
import { explain, rpcCall, waitForReceipt } from "@/lib/client";
import { reasonsOf } from "@/lib/chain/reasons";
import { SAMPLE_ACCOUNT, signAsSample } from "@/lib/zk/binding";
import { makeSeal, STEPS, type SealResult, type Step } from "@/lib/zk/flow";
import { solidityProof } from "@/lib/zk/pack";
import { isTestIssuer, SIGNAL } from "@/lib/zk/record";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { CheckIcon, CopyIcon, ArrowUpRight } from "@/components/site/Icons";
import { useCopy } from "@/components/site/CaCopy";
import { useRules, type BookView } from "@/components/app/useRules";
import { readLocalSeals, saveLocalSeal, type LocalSeal } from "@/components/app/localSeals";
import { RuleStrip } from "@/components/app/RuleStrip";
import { SealBadge } from "@/components/app/SealBadge";

const fmtTime = (t: number) => new Date(t * 1000).toISOString().replace("T", " ").slice(0, 16) + " UTC";
const hex32 = (n: bigint) => "0x" + n.toString(16).padStart(64, "0");

type Tab = "seal" | "signals" | "calldata" | "leaves";

export function ProveApp() {
  const { rules, data: book } = useRules();
  const [ruleIdx, setRuleIdx] = useState(0);
  const rule = rules[Math.min(ruleIdx, rules.length - 1)];
  const wallet = useWallet();
  const { open: openWallet } = useWalletModal();
  const [mode, setMode] = useState<"sample" | "wallet">("sample");
  const [amountText, setAmountText] = useState("350");
  const [steps, setSteps] = useState<Step[]>(STEPS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SealResult | null>(null);
  const [tab, setTab] = useState<Tab>("seal");

  const amount = /^\d{1,19}$/.test(amountText) ? BigInt(amountText) : null;
  const account = mode === "sample" ? SAMPLE_ACCOUNT.address : wallet.address;
  const below = amount !== null && amount < rule.threshold;

  const run = async () => {
    setError(null);
    setResult(null);
    setSteps(STEPS.map((s) => ({ ...s })));
    if (amount === null) return setError("Type a whole number of units.");
    if (!account) {
      openWallet();
      return;
    }
    setBusy(true);
    try {
      const r = await makeSeal({
        rule,
        amount,
        account,
        sign: mode === "sample" ? (m) => signAsSample(m) : (m) => wallet.signMessage(m),
        onStep: (id, patch) => setSteps((all) => all.map((s) => (s.id === id ? { ...s, ...patch } : s))),
      });
      setResult(r);
      setTab("seal");
      saveLocalSeal({ code: r.code, ruleId: rule.ruleId.toString(), label: rule.label, threshold: rule.threshold.toString(), recordTime: Number(r.record.timestamp), account, madeAt: Date.now() });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The proof could not be made.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-light" data-app-page="" data-testid="prove-app">
      <RuleStrip rules={rules} index={ruleIdx} onPick={setRuleIdx} />
      <div className="grid gap-2 p-2 lg:grid-cols-[280px_minmax(0,1fr)_330px]">
        <SealsFeed book={book} className="order-3 lg:order-1" />
        <section className="order-2 grid min-w-0 content-start gap-2" aria-label="Proof workspace">
          <Workspace rule={rule} account={account} amount={amount} steps={steps} busy={busy} result={result} />
          <div className="ap min-w-0">
            <div className="ap-head" role="tablist">
              {(
                [
                  ["seal", "Seal"],
                  ["signals", "Public signals"],
                  ["calldata", "On-chain call"],
                  ["leaves", "What leaves this tab"],
                ] as [Tab, string][]
              ).map(([id, label]) => (
                <button key={id} type="button" role="tab" className="ap-tab" aria-selected={tab === id} onClick={() => setTab(id)} data-testid={`tab-${id}`}>
                  {label}
                </button>
              ))}
            </div>
            <div key={tab} className="tab-in p-4">
              {tab === "seal" ? <SealTab result={result} rule={rule} /> : null}
              {tab === "signals" ? <SignalsTab result={result} /> : null}
              {tab === "calldata" ? <CalldataTab result={result} rule={rule} /> : null}
              {tab === "leaves" ? <LeavesTab /> : null}
            </div>
          </div>
        </section>
        <aside className="ap order-1 grid content-start gap-4 p-4 lg:order-3" aria-label="Make a proof">
          <div className="seg" role="group" aria-label="Account">
            <button type="button" aria-pressed={mode === "sample"} onClick={() => setMode("sample")} data-testid="mode-sample">
              Sample account
            </button>
            <button type="button" aria-pressed={mode === "wallet"} onClick={() => setMode("wallet")} data-testid="mode-wallet">
              My wallet
            </button>
          </div>
          <div className="grid gap-1 text-[13px]">
            <div className="flex justify-between gap-3">
              <span className="text-muted">Account</span>
              <span className="mono text-[12px]" data-testid="prove-account">
                {account ? shortAddress(account) : "not connected"}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">Rule minimum</span>
              <span>
                ≥{rule.threshold.toString()} {assetByAddress(rule.asset)?.ticker ?? "units"}
              </span>
            </div>
            {mode === "sample" ? (
              <p className="text-[12px] leading-[17px] text-faint">The sample account&apos;s key is public, so anyone can sign as it. Use it to see the flow; bind to your own wallet for a seal that means something.</p>
            ) : !wallet.address ? (
              <button type="button" className="btn btn-soft btn-sm mt-1" onClick={() => openWallet()}>
                Connect a wallet
              </button>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor="amount">Simulated position (units)</label>
            <div className="relative">
              <input id="amount" className="input pr-24" inputMode="numeric" value={amountText} onChange={(e) => setAmountText(e.target.value.replace(/[^\d]/g, "").slice(0, 19))} data-testid="amount" />
              <span className="chip warn absolute right-2 top-2 h-7">Simulation</span>
            </div>
            <input
              type="range"
              className="slider"
              min={0}
              max={1000}
              step={1}
              value={amount !== null && amount <= 1000n ? Number(amount) : 1000}
              onChange={(e) => setAmountText(e.target.value)}
              aria-label="Simulated position slider"
            />
            <div className="grid grid-cols-4 gap-2">
              {["50", "100", "350", "1000"].map((v) => (
                <button key={v} type="button" className="btn btn-soft btn-sm" onClick={() => setAmountText(v)}>
                  {v}
                </button>
              ))}
            </div>
            <p className="text-[12px] leading-[17px] text-faint">The Test issuer signs whatever you type: it stands in for a venue that knows your real position (Concept). The number never leaves this tab.</p>
          </div>

          {below ? <p className="alert warn" data-testid="below">Below the minimum. The circuit has no valid witness for this record, so no proof can exist; the site will not make one.</p> : null}
          {!isTestIssuer(rule.issuer) ? <p className="alert warn">This rule names another issuer. Only that issuer can sign records for it: Concept in this demo.</p> : null}

          <button type="button" className="btn btn-teal w-full" onClick={run} disabled={busy || amount === null} data-testid="prove">
            {busy ? (
              <>
                <span className="spin inline-block h-4 w-4 rounded-full border-2 border-white/40 border-t-white" /> Proving…
              </>
            ) : mode === "wallet" && !wallet.address ? (
              "Connect wallet to prove"
            ) : (
              "Generate proof"
            )}
          </button>
          {error ? (
            <p role="alert" className="alert bad" data-testid="prove-error">
              {error}
            </p>
          ) : null}

          <div className="grid">
            <div className="kv">
              <span>Proof system</span>
              <span>Groth16 · BN254</span>
            </div>
            <div className="kv">
              <span>Circuit size</span>
              <span>10,415 constraints</span>
            </div>
            <div className="kv">
              <span>Shown to the group</span>
              <span>met / not met + time</span>
            </div>
            <div className="kv">
              <span>Exact size shown</span>
              <span>never</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ centre: workspace */

function Workspace({ rule, account, amount, steps, busy, result }: { rule: RuleView; account: string | null; amount: bigint | null; steps: Step[]; busy: boolean; result: SealResult | null }) {
  const asset = assetByAddress(rule.asset);
  return (
    <div className="ap grid gap-0 overflow-hidden md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="grid content-start gap-3 border-b border-[#e5e5e9] p-4 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between gap-2">
          <span className="tag !text-[#8a8a90]">Position record</span>
          <span className="chip warn">Simulated · Test issuer</span>
        </div>
        <div className="rounded-[10px] border border-dashed border-[#d5d5db] bg-[#fafafa] p-4" data-testid="record-card">
          <div className="kv !border-t-0 !pt-0">
            <span>Asset</span>
            <span>
              {asset ? `${asset.ticker} · official token` : shortAddress(rule.asset)}{" "}
              <a className="text-[#0f766e] underline" href={explorerAddress(rule.asset)} target="_blank" rel="noreferrer">
                {shortAddress(rule.asset, 6, 4)}
              </a>
            </span>
          </div>
          <div className="kv">
            <span>Account</span>
            <span className="mono text-[12px]">{account ? shortAddress(account) : "connect a wallet"}</span>
          </div>
          <div className="kv">
            <span>Time</span>
            <span>{result ? fmtTime(Number(result.record.timestamp)) : "when you press Generate"}</span>
          </div>
          <div className="kv">
            <span>Units</span>
            <span>
              <span className="mono">{amount !== null ? amount.toString() : "—"}</span> <span className="text-[11px] text-[#8a8a90]">(only in this tab)</span>
            </span>
          </div>
        </div>
        <p className="text-[12px] leading-[17px] text-[#8a8a90]">
          The Test issuer&apos;s key is public (seed <span className="mono">zkryn-test-issuer-v1</span>), so every record it signs is simulated data. A real issuer is Concept.
        </p>
      </div>
      <div className="grid content-start gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="tag !text-[#8a8a90]">Proof run</span>
          {result ? <span className="chip teal">proved in {result.proveMs} ms</span> : busy ? <span className="chip">running…</span> : <span className="chip">idle</span>}
        </div>
        <div className="flex items-center gap-4">
          <div className={`rings relative h-16 w-16 flex-none ${busy ? "" : "opacity-40"}`} aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="r" style={{ ["--i" as string]: i, borderColor: "rgba(28,173,166,.45)", animationPlayState: busy ? "running" : "paused" }} />
            ))}
            <SealBadge size={64} state={result ? "met" : "idle"} />
          </div>
          <ol className="grid flex-1 gap-1 text-[12.5px]" data-testid="steps">
            {steps.map((s) => (
              <li key={s.id} className="flex items-start justify-between gap-2" data-state={s.state}>
                <span className={s.state === "fail" ? "text-[#dc2626]" : s.state === "done" ? "" : "text-[#8a8a90]"}>
                  {s.state === "done" ? "✓ " : s.state === "fail" ? "✕ " : s.state === "run" ? "… " : "· "}
                  {s.label}
                </span>
                <span className="mono flex-none text-[11px] text-[#8a8a90]">{s.ms !== null ? `${s.ms} ms` : ""}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ tabs */

function SealTab({ result, rule }: { result: SealResult | null; rule: RuleView }) {
  const link = result ? `/verify/${result.code}` : "";
  const full = typeof window !== "undefined" && result ? `${window.location.origin}${link}` : link;
  const { copied, copy } = useCopy(full);
  if (!result)
    return (
      <div className="grid place-items-center gap-1 py-10 text-center" data-testid="seal-empty">
        <p className="text-[15px]">No seal yet</p>
        <p className="text-[13px] text-[#8a8a90]">Press Generate proof. The sample account and the sample rule work without a wallet.</p>
      </div>
    );
  return (
    <div className="grid gap-4 md:grid-cols-[auto_minmax(0,1fr)] md:items-center" data-testid="seal-ready">
      <div className="stamp-go stamp" data-testid="seal-stamp">
        <CheckIcon size={16} /> Requirement ≥{rule.threshold.toString()} units met at {fmtTime(Number(result.record.timestamp))}
      </div>
      <div className="grid min-w-0 gap-2">
        <p className="text-[13px] text-[#6b6b70]">Send this link to the group. It opens a page that checks the proof in the browser and on {CHAIN.name}, the issuer, the account binding and the time window. The amount is not in it.</p>
        <div className="flex min-w-0 flex-wrap gap-2">
          <code className="code min-w-0 flex-1 !py-2 text-[11px]" data-testid="seal-link">
            {full.length > 90 ? `${full.slice(0, 60)}…${full.slice(-20)}` : full}
          </code>
          <button type="button" className="btn btn-soft btn-sm" onClick={copy} data-testid="seal-copy">
            {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />} {copied ? "Copied" : "Copy link"}
          </button>
          <Link className="btn btn-pale btn-sm" href={link} data-testid="seal-open">
            Open the check <ArrowUpRight size={12} />
          </Link>
        </div>
      </div>
    </div>
  );
}

const SIGNAL_NAMES = ["accountHash", "nullifier", "asset", "threshold", "timestamp", "issuerAx", "issuerAy", "ruleId"];

function SignalsTab({ result }: { result: SealResult | null }) {
  if (!result) return <p className="py-6 text-center text-[13px] text-[#8a8a90]">The eight public signals appear here after a proof. None of them is the amount.</p>;
  return (
    <div className="grid gap-0" data-testid="signals">
      {result.signals.map((s, i) => (
        <div key={i} className="kv">
          <span className="mono text-[12px]">
            [{i}] {SIGNAL_NAMES[i]}
          </span>
          <span className="mono text-[11.5px]">{i === SIGNAL.asset ? `0x${s.toString(16).padStart(40, "0")}` : i === SIGNAL.timestamp ? `${s} (${fmtTime(Number(s))})` : s.toString().length > 22 ? hex32(s).slice(0, 18) + "…" + hex32(s).slice(-8) : s.toString()}</span>
        </div>
      ))}
    </div>
  );
}

function CalldataTab({ result, rule }: { result: SealResult | null; rule: RuleView }) {
  const wallet = useWallet();
  const [dry, setDry] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ hash: string; ok: boolean | null; slow: boolean } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const call = useMemo(() => {
    if (!result) return null;
    const p = solidityProof(result.proof);
    const args = [rule.ruleId, p.a, p.b, p.c, Number(result.signals[SIGNAL.timestamp]), result.signals[SIGNAL.nullifier]] as const;
    return { args, data: encodeFunctionData({ abi: BOOK_ABI, functionName: "submitProof", args: args as never }) };
  }, [result, rule]);
  if (!result || !call) return <p className="py-6 text-center text-[13px] text-[#8a8a90]">After a proof this shows the exact submitProof call a wallet would send to the gate book.</p>;
  const account = `0x${result.record.account.toString(16).padStart(40, "0")}`;
  const canChain = bookLive() && rule.onChain;

  const dryRun = async () => {
    setErr(null);
    setDry(null);
    if (!canChain) {
      // Before deployment (or for the sample rule) the verifier half still runs on chain through the site's server.
      try {
        const p = solidityProof(result.proof);
        const r = await fetch("/api/verify-onchain", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ a: p.a.map(String), b: p.b.map((x) => x.map(String)), c: p.c.map(String), signals: result.signals.map(String) }),
        });
        const j = (await r.json()) as { ok?: boolean; how?: string; error?: string };
        setDry(r.ok ? `${j.ok ? "verifyProof = true" : "verifyProof = false"}. ${j.how}${rule.onChain ? "" : " The sample rule is not on chain, so submitProof itself would refuse it (no rule #0)."}` : (j.error ?? "Could not reach the chain."));
      } catch {
        setErr("Could not reach the chain.");
      }
      return;
    }
    try {
      const data = encodeFunctionData({ abi: BOOK_ABI, functionName: "checkSubmit", args: [call.args[0], account, call.args[1], call.args[2], call.args[3], call.args[4], call.args[5]] as never });
      const raw = await rpcCall<`0x${string}`>("eth_call", [{ to: CONTRACTS.book, data }, "latest"]);
      const bits = decodeFunctionResult({ abi: BOOK_ABI, functionName: "checkSubmit", data: raw }) as bigint;
      setDry(bits === 0n ? `checkSubmit = 0: the gate book would record this seal for ${shortAddress(account)}.` : `checkSubmit refused: ${reasonsOf(bits).map((r) => r.text).join("; ")}.`);
    } catch (e) {
      setErr(explain(e));
    }
  };

  const send = async () => {
    setErr(null);
    setSending(true);
    const slow = setTimeout(() => setSent((s) => (s && s.ok === null ? { ...s, slow: true } : s)), 60_000);
    try {
      const hash = await wallet.sendTransaction({ to: CONTRACTS.book, data: call.data });
      setSent({ hash, ok: null, slow: false });
      const rc = await waitForReceipt(hash, 180_000);
      setSent({ hash, ok: rc.ok, slow: false });
    } catch (e) {
      setErr(explain(e));
    } finally {
      clearTimeout(slow);
      setSending(false);
    }
  };

  const sameAccount = wallet.address && wallet.address.toLowerCase() === account.toLowerCase();
  return (
    <div className="grid gap-3" data-testid="calldata">
      <p className="text-[13px] text-[#6b6b70]">
        submitProof(ruleId, a, b, c, recordTime, nullifier) on {bookLive() ? <span className="mono">ZkrynGateBook {shortAddress(CONTRACTS.book)}</span> : "ZkrynGateBook (not deployed yet)"}. The contract binds the seal to msg.sender: only{" "}
        <span className="mono">{shortAddress(account)}</span> can record it.
      </p>
      <pre className="code max-h-40" data-testid="calldata-hex">
        {call.data.slice(0, 74)}… ({(call.data.length - 2) / 2} bytes)
      </pre>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-soft btn-sm" onClick={dryRun} data-testid="dryrun">
          Dry run (no wallet)
        </button>
        {canChain ? (
          <button type="button" className="btn btn-pale btn-sm" onClick={send} disabled={!sameAccount || sending} data-testid="submit-chain">
            {sending ? "Waiting for the wallet…" : "Record the seal on chain"}
          </button>
        ) : null}
      </div>
      {canChain && !sameAccount ? <p className="text-[12px] text-[#8a8a90]">Connect the wallet that made this proof to record it.</p> : null}
      {!canChain ? <p className="text-[12px] text-[#8a8a90]">{rule.onChain ? "The gate book is not deployed yet." : "Sample rule: link-only. Pick an on-chain rule to record a seal."} The dry run still asks {CHAIN.name} to run the verifier.</p> : null}
      {dry ? (
        <p className="alert ok" data-testid="dryrun-result">
          {dry}
        </p>
      ) : null}
      {err ? <p className="alert bad">{err}</p> : null}
      {sent ? (
        <p className={`alert ${sent.ok === false ? "bad" : "ok"}`} data-testid="submit-result">
          {sent.ok === null ? "Sent, waiting for the block…" : sent.ok ? "Seal recorded." : "The transaction failed."}{" "}
          <a className="underline" href={explorerTx(sent.hash)} target="_blank" rel="noreferrer">
            {shortAddress(sent.hash, 10, 6)}
          </a>
          {sent.slow ? " Still no receipt after 60 s: the wallet may not have broadcast it. Check the wallet's activity before trying again." : ""}
        </p>
      ) : null}
    </div>
  );
}

function LeavesTab() {
  return (
    <div className="grid gap-3 text-[13px] md:grid-cols-2" data-testid="leaves">
      <div>
        <p className="mb-2 font-medium">Stays in this tab</p>
        <ul className="grid gap-1 text-[#6b6b70]">
          <li>· the number of units and the issuer&apos;s signature over it</li>
          <li>· the circuit input (witness)</li>
          <li>· the sample account&apos;s key (public anyway)</li>
        </ul>
      </div>
      <div>
        <p className="mb-2 font-medium">Leaves, only when you choose</p>
        <ul className="grid gap-1 text-[#6b6b70]">
          <li>· the link: proof + 8 public signals + binding signature</li>
          <li>· Dry run: proof + public signals to /api/verify-onchain, then {CHAIN.name}</li>
          <li>· Record on chain: the same, from your wallet</li>
        </ul>
      </div>
      <p className="text-[12px] text-[#8a8a90] md:col-span-2">The prover files (/zk/*.wasm, /zk/*.zkey, /zk/snarkjs.min.js) are downloaded once; proving makes no network request.</p>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ left: feed */

function SealsFeed({ book, className = "" }: { book: BookView | null; className?: string }) {
  const [mine, setMine] = useState<LocalSeal[]>([]);
  useEffect(() => {
    const load = () => setMine(readLocalSeals());
    load();
    window.addEventListener("zk-seals", load);
    return () => window.removeEventListener("zk-seals", load);
  }, []);
  const chain = book?.seals ?? [];
  return (
    <aside className={`ap grid min-w-0 content-start ${className}`} aria-label="Seals">
      <div className="ap-head">
        <span className="ap-tab" aria-selected="true">
          Seals
        </span>
      </div>
      <div className="grid gap-2 p-2">
        <p className="px-1 pt-1 text-[11px] uppercase tracking-[0.06em] text-[#8a8a90]">On chain</p>
        {!bookLive() ? (
          <p className="px-1 text-[12.5px] text-[#6b6b70]">The gate book is not deployed yet, so no seal is on chain. Links work already.</p>
        ) : chain.length === 0 ? (
          <p className="px-1 text-[12.5px] text-[#6b6b70]">No seals recorded yet.</p>
        ) : (
          chain.slice(0, 8).map((s) => (
            <a key={s.sealId} href={explorerTx(s.tx)} target="_blank" rel="noreferrer" className="rounded-[8px] border border-[#e5e5e9] p-3 text-[12.5px] hover:border-[#1cada6]">
              <span className="flex justify-between">
                <b className="font-medium">Seal #{s.sealId}</b>
                <span className="text-[#8a8a90]">rule #{s.ruleId}</span>
              </span>
              <span className="mono block text-[11.5px] text-[#6b6b70]">{shortAddress(s.account)}</span>
              <span className="block text-[#6b6b70]">met at {fmtTime(s.recordTime)}</span>
            </a>
          ))
        )}
        <p className="px-1 pt-2 text-[11px] uppercase tracking-[0.06em] text-[#8a8a90]">Made in this browser</p>
        {mine.length === 0 ? (
          <p className="px-1 pb-2 text-[12.5px] text-[#6b6b70]">None yet.</p>
        ) : (
          mine.slice(0, 6).map((s) => (
            <Link key={s.code} href={`/verify/${s.code}`} className="rounded-[8px] border border-[#e5e5e9] p-3 text-[12.5px] hover:border-[#1cada6]" data-testid="local-seal">
              <span className="block font-medium">≥{s.threshold} units · {s.ruleId === "0" ? "sample rule" : `rule #${s.ruleId}`}</span>
              <span className="mono block text-[11.5px] text-[#6b6b70]">{shortAddress(s.account)}</span>
              <span className="block text-[#6b6b70]">{fmtTime(s.recordTime)}</span>
            </Link>
          ))
        )}
        <p className="px-1 pb-1 text-[11px] text-[#8a8a90]">
          {ASSETS.length} assets can be named in a rule; each is an official {CHAIN.name} stock token checked live.
        </p>
      </div>
    </aside>
  );
}

