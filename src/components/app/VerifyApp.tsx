"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { decodeFunctionResult, encodeFunctionData } from "viem";
import { assetByAddress } from "@/config/assets";
import { CHAIN, explorerAddress, shortAddress } from "@/config/brand";
import { CONTRACTS, bookLive } from "@/config/contracts";
import { SAMPLE_RULE, type RuleView } from "@/config/rules";
import { BOOK_ABI } from "@/lib/abi";
import { rpcCall } from "@/lib/client";
import { checkBinding, isSampleAccount, signAsSample, SAMPLE_ACCOUNT } from "@/lib/zk/binding";
import { verifyInBrowser } from "@/lib/zk/browser";
import { runChecks, verdictText, type Check } from "@/lib/zk/checks";
import { makeSeal } from "@/lib/zk/flow";
import { decodeSeal, solidityProof, type SealPackage } from "@/lib/zk/pack";
import { SIGNAL } from "@/lib/zk/record";
import { useRules } from "@/components/app/useRules";
import { readLocalSeals, saveLocalSeal, type LocalSeal } from "@/components/app/localSeals";
import { SealBadge } from "@/components/app/SealBadge";

const fmtTime = (t: number) => new Date(t * 1000).toISOString().replace("T", " ").slice(0, 16) + " UTC";
const hex32 = (n: bigint) => "0x" + n.toString(16).padStart(64, "0");

/* ------------------------------------------------------------------------------------------------ /verify */

export function VerifyIndex() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<LocalSeal[]>([]);
  useEffect(() => {
    const load = () => setMine(readLocalSeals());
    load();
  }, []);

  const open = () => {
    setErr(null);
    const code = text.trim().split("/verify/").pop()?.split(/[?#\s]/)[0] ?? "";
    try {
      decodeSeal(code);
      router.push(`/verify/${code}`);
    } catch (e) {
      setErr(`Not a verification link: ${e instanceof Error ? e.message : "unreadable"}.`);
    }
  };

  const sample = async () => {
    setErr(null);
    setBusy(true);
    try {
      const r = await makeSeal({ rule: SAMPLE_RULE, amount: 350n, account: SAMPLE_ACCOUNT.address, sign: signAsSample, onStep: () => {} });
      saveLocalSeal({ code: r.code, ruleId: "0", label: SAMPLE_RULE.label, threshold: "100", recordTime: Number(r.record.timestamp), account: SAMPLE_ACCOUNT.address, madeAt: Date.now() });
      router.push(`/verify/${r.code}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not make the sample.");
      setBusy(false);
    }
  };

  return (
    <div className="app-light" data-app-page="" data-testid="verify-index">
      <div className="mx-auto grid max-w-[980px] gap-3 p-3 py-8 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section className="ap grid content-start gap-4 p-5">
          <h1 className="text-[26px] font-medium tracking-[-0.02em]">Check a proof</h1>
          <p className="text-[14px] text-[#6b6b70]">Paste the link a trader sent you. The page checks the proof in this browser and on {CHAIN.name}, the issuer key, the account binding and the time window, and shows only whether the requirement was met and when.</p>
          <textarea className="input" rows={4} placeholder="https://…/verify/AQ…" value={text} onChange={(e) => setText(e.target.value)} data-testid="verify-paste" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-teal" onClick={open} disabled={!text.trim()} data-testid="verify-open">
              Check this link
            </button>
            <button type="button" className="btn btn-soft" onClick={sample} disabled={busy} data-testid="verify-sample">
              {busy ? "Making a sample…" : "Make a fresh sample and check it"}
            </button>
          </div>
          {err ? <p className="alert bad">{err}</p> : null}
          <p className="text-[12px] text-[#8a8a90]">The sample uses the public sample account and a simulated record from the Test issuer (350 units against a minimum of 100). It is made in this browser in about a second.</p>
        </section>
        <aside className="ap grid content-start gap-2 p-4">
          <p className="text-[11px] uppercase tracking-[0.06em] text-[#8a8a90]">Links made in this browser</p>
          {mine.length === 0 ? (
            <p className="text-[13px] text-[#6b6b70]">None yet. Make one on <Link className="underline" href="/prove">Prove</Link>.</p>
          ) : (
            mine.map((s) => (
              <Link key={s.code} href={`/verify/${s.code}`} className="rounded-[8px] border border-[#e5e5e9] p-3 text-[13px] hover:border-[#1cada6]">
                <b className="font-medium">≥{s.threshold} units · {s.ruleId === "0" ? "sample rule" : `rule #${s.ruleId}`}</b>
                <span className="block text-[#6b6b70]">{fmtTime(s.recordTime)} · {shortAddress(s.account)}</span>
              </Link>
            ))
          )}
        </aside>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ /verify/<code> */

async function readRule(ruleId: bigint, listed: RuleView[]): Promise<RuleView | null> {
  if (ruleId === 0n) return SAMPLE_RULE;
  const hit = listed.find((r) => r.ruleId === ruleId);
  if (hit) return hit;
  if (!bookLive()) return null;
  try {
    const raw = await rpcCall<`0x${string}`>("eth_call", [{ to: CONTRACTS.book, data: encodeFunctionData({ abi: BOOK_ABI, functionName: "getRule", args: [ruleId] }) }, "latest"]);
    const r = decodeFunctionResult({ abi: BOOK_ABI, functionName: "getRule", data: raw }) as {
      admin: string;
      threshold: bigint;
      notBefore: number;
      notAfter: number;
      maxAge: number;
      closed: boolean;
      asset: string;
      issuerAx: bigint;
      issuerAy: bigint;
    };
    return {
      ruleId,
      label: `Rule #${ruleId}`,
      asset: r.asset.toLowerCase() as `0x${string}`,
      threshold: r.threshold,
      issuer: { ax: r.issuerAx, ay: r.issuerAy },
      notBefore: Number(r.notBefore),
      notAfter: Number(r.notAfter),
      maxAge: Number(r.maxAge),
      closed: r.closed,
      admin: r.admin,
      onChain: true,
    };
  } catch {
    return null;
  }
}

export function VerifyCode({ code }: { code: string }) {
  const { rules, data: bookData, error: bookError } = useRules();
  // Run the checks once the rule list has answered (or failed), not on every poll.
  const rulesReady = bookData !== null || bookError !== null;
  const decoded = useMemo((): { pkg: SealPackage | null; bad: string | null } => {
    try {
      return { pkg: decodeSeal(code), bad: null };
    } catch (e) {
      return { pkg: null, bad: e instanceof Error ? e.message : "unreadable" };
    }
  }, [code]);
  const { pkg, bad } = decoded;
  const [rule, setRule] = useState<RuleView | null | undefined>(undefined);
  const [browserProof, setBrowserProof] = useState<boolean | null>(null);
  const [chainProof, setChainProof] = useState<{ ok: boolean; how: string } | null>(null);
  const [binding, setBinding] = useState<{ ok: boolean; signer: string | null; sample: boolean } | null>(null);
  const [chainSeal, setSeal] = useState<{ recorded: boolean; detail: string } | null>(null);
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    if (!pkg || !rulesReady) return;
    let dead = false;
    const s = pkg.signals;
    readRule(s[SIGNAL.ruleId], rules).then((r) => !dead && setRule(r));
    verifyInBrowser(s, pkg.proof)
      .then((v) => !dead && setBrowserProof(v.ok))
      .catch(() => !dead && setBrowserProof(false));
    const p = solidityProof(pkg.proof);
    fetch("/api/verify-onchain", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ a: p.a.map(String), b: p.b.map((x) => x.map(String)), c: p.c.map(String), signals: s.map(String) }),
    })
      .then(async (r) => {
        const j = (await r.json()) as { ok?: boolean; how?: string; error?: string };
        if (!dead) setChainProof(r.ok ? { ok: Boolean(j.ok), how: j.how ?? "" } : { ok: false, how: j.error ?? "The chain could not be reached; try again." });
      })
      .catch(() => !dead && setChainProof({ ok: false, how: "The chain could not be reached; try again." }));
    checkBinding(s[SIGNAL.ruleId], s[SIGNAL.nullifier], s[SIGNAL.accountHash], pkg.binding).then((b) => !dead && setBinding({ ...b, sample: isSampleAccount(b.signer) }));
    if (bookLive() && s[SIGNAL.ruleId] > 0n) {
      rpcCall<`0x${string}`>("eth_call", [{ to: CONTRACTS.book, data: encodeFunctionData({ abi: BOOK_ABI, functionName: "nullifierUsed", args: [s[SIGNAL.nullifier]] }) }, "latest"])
        .then((raw) => {
          const used = decodeFunctionResult({ abi: BOOK_ABI, functionName: "nullifierUsed", data: raw }) as boolean;
          if (!dead) setSeal({ recorded: used, detail: used ? "This exact proof is recorded as a seal in ZkrynGateBook." : "Not recorded on chain (a link-only proof). The checks above still hold." });
        })
        .catch(() => {});
    }
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 30_000);
    return () => {
      dead = true;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pkg, rulesReady]);

  if (bad)
    return (
      <div className="app-light grid place-items-center p-10" data-app-page="" data-testid="verify-bad">
        <div className="ap grid max-w-[520px] gap-3 p-6 text-center">
          <SealBadge size={72} state="fail" />
          <p className="text-[18px] font-medium">This link cannot be read</p>
          <p className="text-[14px] text-[#6b6b70]">{bad}</p>
          <Link className="btn btn-soft" href="/verify">
            Paste another link
          </Link>
        </div>
      </div>
    );
  if (!pkg) return <div className="app-light p-10 text-center text-[#6b6b70]" data-app-page="">Reading the link…</div>;

  const s = pkg.signals;
  const seal = bookLive() && s[SIGNAL.ruleId] > 0n ? chainSeal : { recorded: false, detail: s[SIGNAL.ruleId] === 0n ? "Sample rule: link-only, never recorded on chain." : "The gate book is not deployed yet." };
  const result = runChecks({ signals: s, rule: rule ?? null, browserProof, chainProof, binding, nowSec: now, sealOnChain: seal });
  const pending = rule === undefined || result.checks.some((c) => c.state === "pending");
  const threshold = s[SIGNAL.threshold];
  const asset = assetByAddress(s[SIGNAL.asset]);
  const firstFail = result.checks.find((c) => c.state === "fail");
  return (
    <div className="app-light" data-app-page="" data-testid="verify-code">
      <div className="mx-auto grid max-w-[1180px] gap-2 p-2 py-6 lg:grid-cols-[300px_minmax(0,1fr)_340px]">
        <aside className="ap order-3 grid content-start gap-0 p-4 lg:order-1" aria-label="What the link holds">
          <p className="mb-2 text-[11px] uppercase tracking-[0.06em] text-[#8a8a90]">What this link holds</p>
          <div className="kv !border-t-0">
            <span>Rule</span>
            <span>{s[SIGNAL.ruleId] === 0n ? "sample rule" : `#${s[SIGNAL.ruleId]}`}</span>
          </div>
          <div className="kv">
            <span>Asset</span>
            <span>
              <a className="underline" href={explorerAddress(`0x${s[SIGNAL.asset].toString(16).padStart(40, "0")}`)} target="_blank" rel="noreferrer">
                {asset?.ticker ?? "token"}
              </a>
            </span>
          </div>
          <div className="kv">
            <span>Minimum</span>
            <span>{threshold.toString()} units</span>
          </div>
          <div className="kv">
            <span>Record time</span>
            <span>{fmtTime(result.recordTime)}</span>
          </div>
          <div className="kv">
            <span>Account</span>
            <span className="mono text-[11.5px]">{binding?.signer ? shortAddress(binding.signer) : "…"}</span>
          </div>
          <div className="kv">
            <span>Nullifier</span>
            <span className="mono text-[11.5px]">{hex32(s[SIGNAL.nullifier]).slice(0, 10)}…</span>
          </div>
          <div className="kv">
            <span>Exact amount</span>
            <span className="font-medium">not in this link</span>
          </div>
          <p className="mt-3 text-[12px] leading-[17px] text-[#8a8a90]">The link carries a Groth16 proof, eight public signals and a binding signature ({Math.ceil((578 * 4) / 3)} characters). The circuit never outputs the amount, so it cannot be here.</p>
        </aside>

        <section className="ap order-2 min-w-0 p-4" aria-label="Checks">
          <div className="mb-1 flex items-center justify-between">
            <h1 className="text-[20px] font-medium">Verification</h1>
            <span className="chip">{pending ? "checking…" : `${result.checks.filter((c) => c.state === "pass" || c.state === "warn").length}/${result.checks.length} hold`}</span>
          </div>
          <ul className="grid" data-testid="checks">
            {result.checks.map((c) => (
              <CheckRow key={c.id} c={c} />
            ))}
          </ul>
        </section>

        <aside className="ap order-1 grid content-start justify-items-center gap-4 p-6 text-center lg:order-3" aria-label="Verdict">
          <div className="rings relative grid h-[132px] w-[132px] place-items-center">
            {result.met && !pending ? [0, 1, 2].map((i) => <span key={i} className="r" style={{ ["--i" as string]: i, borderColor: "rgba(28,173,166,.4)" }} />) : null}
            <SealBadge size={132} state={pending ? "wait" : result.met ? "met" : "fail"} />
          </div>
          {pending ? (
            <p className="stamp wait" data-testid="verdict">
              Checking…
            </p>
          ) : result.met ? (
            <p className="stamp stamp-go" data-testid="verdict">
              {verdictText(threshold, result.recordTime)}
            </p>
          ) : (
            <p className="stamp fail stamp-go" data-testid="verdict">
              Not met: {firstFail?.label.toLowerCase() ?? "a check failed"}
            </p>
          )}
          {binding?.sample ? <p className="text-[12px] text-[#b45309]">Bound to the public sample account and signed by the Test issuer: a demonstration, not a statement about a real trader.</p> : null}
          <p className="text-[12px] text-[#8a8a90]">A met requirement says a signed record reached the minimum at that time. It says nothing about the position now.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link className="btn btn-soft btn-sm" href="/verify">
              Check another
            </Link>
            <Link className="btn btn-pale btn-sm" href="/prove">
              Make a proof
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}

function CheckRow({ c }: { c: Check }) {
  const ico = c.state === "pass" ? "✓" : c.state === "fail" ? "✕" : c.state === "warn" ? "!" : c.state === "skip" ? "–" : "…";
  return (
    <li className="check" data-state={c.state} data-testid={`check-${c.id}`}>
      <span className="check-ico" aria-hidden="true">
        {c.state === "pending" ? <span className="spin inline-block h-3 w-3 rounded-full border-2 border-[#d5d5db] border-t-[#1cada6]" /> : ico}
      </span>
      <span className="grid gap-0.5">
        <b className="text-[14.5px] font-medium">{c.label}</b>
        <span className="text-[13px] leading-[19px] text-[#6b6b70]">{c.detail}</span>
      </span>
    </li>
  );
}

