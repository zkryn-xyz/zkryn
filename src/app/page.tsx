import Link from "next/link";
import { ASSETS } from "@/config/assets";
import { BRAND, CHAIN } from "@/config/brand";
import { CaBox } from "@/components/site/CaCopy";
import { ArrowRight, CheckIcon, ClockIcon, LockIcon, ShieldIcon } from "@/components/site/Icons";
import { JsonLd } from "@/components/JsonLd";
import { SealBadge } from "@/components/app/SealBadge";
import { AssetFacts, LiveChip } from "@/components/home/LiveChip";
import { appLd, faqLd, pageMeta, HOME_DESCRIPTION, HOME_TITLE } from "@/lib/seo";
import { FAQ } from "@/lib/faq";
import manifest from "../../public/zk/manifest.json";

export const metadata = pageMeta({ path: "/", title: HOME_TITLE, description: HOME_DESCRIPTION });

/* Example rules for the marquee: illustrations of what a group admin could write, not rules that exist. */
const RULE_ROWS = [
  ["≥100 TSLA units", "record ≤ 7 d old", "≥25 NVDA units", "window: this month", "≥10 SPY units", "record ≤ 24 h old", "issuer: Test issuer"],
  ["≥500 NVDA units", "one seal per record", "≥50 TSLA units", "admin can close", "≥1 SPY unit", "record ≤ 1 h old", "bound to msg.sender"],
  ["≥250 SPY units", "nullifier per rule", "≥100 NVDA units", "window: 30 days", "≥75 TSLA units", "no amount on chain", "handover to a multisig"],
];

function TwoTone({ lead, rest, as = "h2", className = "h2" }: { lead: string; rest: string; as?: "h1" | "h2"; className?: string }) {
  const Tag = as;
  return (
    <Tag className={className} data-dim-words="">
      {lead}{" "}
      <span className="dim">
        {rest.split(" ").map((w, i) => (
          <span key={i} className="w lit">
            {w}{" "}
          </span>
        ))}
      </span>
    </Tag>
  );
}

export default function Home() {
  return (
    <>
      <JsonLd data={[appLd, faqLd(FAQ)]} />

      {/* 1. hero */}
      <section className="relative overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(900px 420px at 80% 0%, rgba(45,212,191,.10), transparent 60%)" }} />
        <div className="wrap relative pt-20 sm:pt-28">
          <LiveChip className="hero-reveal mb-6" />
          <h1 className="h1 hero-h1 max-w-[980px]" data-testid="hero-title">
            {BRAND.slogan}
          </h1>
          <p className="lead hero-reveal mt-5 max-w-[640px]" style={{ ["--d" as string]: "0.2s" }}>
            {BRAND.tagline} A group sets a minimum; you show it is met, with a zero-knowledge proof made in your own browser. The group sees “requirement met at a time”, never the number.
          </p>
          <ul className="hero-reveal mt-6 flex flex-wrap gap-x-8 gap-y-3 text-[17px] font-medium text-muted" style={{ ["--d" as string]: "0.28s" }}>
            <li className="flex items-center gap-2">
              <LockIcon size={18} /> Proof made in your browser
            </li>
            <li className="flex items-center gap-2">
              <ShieldIcon size={18} /> Checked on {CHAIN.name}
            </li>
            <li className="flex items-center gap-2">
              <ClockIcon size={18} /> No wallet needed to try
            </li>
          </ul>
          <div className="hero-reveal mt-10 flex flex-wrap gap-3" style={{ ["--d" as string]: "0.36s" }}>
            <Link href="/prove" className="btn btn-white btn-xl" data-testid="hero-cta">
              Make a proof <ArrowRight size={18} />
            </Link>
            <Link href="/verify" className="btn btn-dark btn-xl">
              Check a proof
            </Link>
          </div>
          <HeroFrame />
        </div>
      </section>

      {/* 2. built with */}
      <section className="wrap mt-24" aria-label="Built with">
        <p className="tag shimmer text-center !text-[13px] !tracking-[0.14em]">Built with open-source parts</p>
        <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-10 gap-y-4 text-[19px] font-medium tracking-[-0.01em] text-muted" data-stagger="">
          {["circom 2", "snarkjs", "Groth16 · BN254", "Poseidon", "EdDSA · Baby Jubjub", CHAIN.name].map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <p className="mt-4 text-center text-[13px] text-faint">Open-source tools this site runs, not partners.</p>
      </section>

      {/* 3. rules marquee */}
      <section className="mt-32" aria-labelledby="rules-h">
        <div className="wrap" data-reveal="">
          <TwoTone lead="One minimum, many groups." rest="A group admin writes the asset, the minimum units, whose records count and how old they may be. Traders prove they meet it." />
          <div className="mt-6 flex gap-2">
            <span className="chip">Example rules</span>
            <span className="chip">{ASSETS.length} official stock tokens today</span>
          </div>
        </div>
        <div className="mt-10 grid gap-3" aria-label="Example rules (illustrations)">
          {RULE_ROWS.map((row, i) => (
            <div key={i} className="marquee">
              <div className={`marquee-track ${i % 2 ? "rev" : ""}`} style={{ ["--dur" as string]: `${60 + i * 15}s` }}>
                {[...row, ...row].map((t, k) => (
                  <span key={k} className={`chip !h-11 !px-5 !text-[15px] ${t.startsWith("≥") ? "teal" : ""}`} aria-hidden={k >= row.length ? "true" : undefined}>
                    {t.startsWith("≥") ? <SealDot /> : null}
                    {t}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. three cards */}
      <section className="wrap mt-36" aria-labelledby="how-h">
        <div data-reveal="">
          <TwoTone lead="Prove it, keep it." rest="The issuer signs your record, your browser proves the rule is met, the group checks a link." />
        </div>
        <div className="mt-12 grid gap-8 md:grid-cols-3" data-stagger="">
          <article>
            <div className="panel relative grid h-[260px] place-items-center overflow-hidden px-8">
              <div className="w-full rounded-[14px] border border-dashed border-white/15 bg-white/[.03] p-4 text-[14px]">
                <div className="kv !border-t-0">
                  <span>Asset</span>
                  <span>TSLA token</span>
                </div>
                <div className="kv">
                  <span>Units</span>
                  <span className="blurred mono">350</span>
                </div>
                <div className="kv">
                  <span>Signed by</span>
                  <span className="text-warn">Test issuer</span>
                </div>
              </div>
            </div>
            <h3 className="h3 mt-5">Your record, signed.</h3>
            <p className="body-m mt-2">An issuer signs asset, units, time and your account (EdDSA with Poseidon). In this demo the issuer is a public test key, so every record is simulated.</p>
          </article>
          <article>
            <div className="panel relative grid h-[260px] place-items-center overflow-hidden" data-fill="">
              <div className="rings relative h-44 w-44" aria-hidden="true">
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className="r" style={{ ["--i" as string]: i }} />
                ))}
                <div className="absolute inset-0 grid place-items-center">
                  <SealBadge size={92} state="met" />
                </div>
              </div>
              <div className="absolute inset-x-8 bottom-6 h-[3px] overflow-hidden rounded-full bg-white/10">
                <div className="fill h-full w-full rounded-full bg-[var(--teal)]" />
              </div>
            </div>
            <h3 className="h3 mt-5">Proof in your browser.</h3>
            <p className="body-m mt-2">A circom circuit checks the signature and that units ≥ minimum. snarkjs makes a Groth16 proof in the tab; the units never leave it.</p>
          </article>
          <article>
            <div className="panel stamp-in relative grid h-[260px] place-items-center overflow-hidden px-6">
              <p className="stamp text-[15px]">
                <CheckIcon size={16} /> Requirement ≥100 units met at 14:02 UTC
              </p>
              <p className="absolute bottom-5 text-[12px] text-faint">Illustration</p>
            </div>
            <h3 className="h3 mt-5">Checked by a link.</h3>
            <p className="body-m mt-2">The group opens your link: the proof is checked in their browser and on {CHAIN.name}, with the issuer, your account binding and the time window.</p>
          </article>
        </div>
      </section>

      {/* 5. screens */}
      <section className="mt-36" aria-labelledby="screens-h">
        <div className="wrap" data-reveal="">
          <TwoTone lead="Make it. Bind it. Share it." rest="Three screens, one seal: prove a rule, check a link, write a rule for your group." />
          <div className="hair mt-10" />
        </div>
        <div className="wrap mt-10 grid gap-6 md:grid-cols-3" data-stagger="">
          <ScreenCard href="/prove" title="Prove" note="Pick a rule, set a simulated position, generate. Each step shows its real time.">
            <MiniProve />
          </ScreenCard>
          <ScreenCard href="/verify" title="Verify" note="Six checks, then one line: met or not, and when.">
            <MiniVerify />
          </ScreenCard>
          <ScreenCard href="/rules" title="Rules" note="Any wallet can write a rule; dry run it first, no wallet needed.">
            <MiniRules />
          </ScreenCard>
        </div>
      </section>

      {/* 6. bento of real facts */}
      <section className="wrap mt-36" aria-label="Facts">
        <div className="grid gap-4 md:grid-cols-6" data-stagger="">
          <div className="panel grid content-between gap-6 p-8 md:col-span-3 md:row-span-2">
            <p className="text-[48px] font-medium leading-[1] tracking-[-0.02em]">
              Zero amounts
              <br />
              <span className="text-muted">in any seal.</span>
            </p>
            <p className="body-m max-w-[420px] text-[15px]">The circuit has two outputs, the account hash and a nullifier. The gate book stores rule, account, record time and nullifier. There is no field for units anywhere.</p>
          </div>
          <div className="panel grid content-between gap-4 p-6 md:col-span-3">
            <p className="text-[15px] text-muted">Circuit size</p>
            <p className="text-[56px] font-medium leading-none tracking-[-0.02em]">{(manifest.constraints.nonLinear + manifest.constraints.linear).toLocaleString("en-US")}</p>
            <p className="tag">constraints · circom 2.2.3</p>
          </div>
          <div className="panel grid content-between gap-4 p-6 md:col-span-2">
            <p className="text-[15px] text-muted">On-chain verify</p>
            <p className="text-[44px] font-medium leading-none">237,840</p>
            <p className="tag">gas, measured on a {CHAIN.name} fork</p>
          </div>
          <div className="panel grid content-between gap-4 p-6 md:col-span-1" style={{ background: "linear-gradient(160deg, rgba(45,212,191,.16), rgba(255,255,255,.02))" }}>
            <p className="text-[44px] font-medium leading-none">1</p>
            <p className="tag">setup contributor · demo only</p>
          </div>
          <div className="panel grid gap-4 p-6 md:col-span-6 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[15px] text-muted">Assets a rule can name, read live from {CHAIN.name}</p>
              <LiveChip />
            </div>
            <AssetFacts />
          </div>
        </div>
      </section>

      {/* 7. what a seal shows */}
      <section className="wrap mt-36" aria-labelledby="shows-h">
        <h2 id="shows-h" className="text-[36px] font-medium tracking-[-0.025em]" data-reveal="">
          What a seal shows, and what it never shows
        </h2>
        <div className="mt-8 overflow-x-auto" data-reveal="">
          <table className="tbl min-w-[720px]">
            <thead>
              <tr>
                <th>Item</th>
                <th>In the link</th>
                <th>On chain (seal)</th>
                <th>How it is checked</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["Requirement met", "yes", "yes", "Groth16 proof: units ≥ minimum inside the circuit"],
                ["Record time", "yes", "yes", "public signal; the rule's window and maximum age"],
                ["Account", "as a Poseidon hash + signature", "address (msg.sender)", "binding signature, or msg.sender on chain"],
                ["Rule, asset, minimum, issuer key", "yes", "rule number", "must equal the rule's terms"],
                ["Exact units", "no", "no", "never an input outside the circuit"],
                ["Issuer's signature", "no", "no", "checked inside the circuit only"],
              ].map((r) => (
                <tr key={r[0]}>
                  <td className="font-medium">{r[0]}</td>
                  <td className={r[1] === "no" ? "text-good" : ""}>{r[1]}</td>
                  <td className={r[2] === "no" ? "text-good" : ""}>{r[2]}</td>
                  <td className="text-muted">{r[3]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 8. FAQ */}
      <section className="wrap mt-36 grid gap-10 lg:grid-cols-[1fr_1.4fr]" aria-labelledby="faq-h">
        <div data-reveal="">
          <h2 id="faq-h" className="text-[30px] font-semibold tracking-[-0.025em]">
            Questions
          </h2>
          <p className="body-m mt-3 max-w-[360px]">What is real today, what is simulated, and what is still Concept.</p>
          <CaBox className="mt-6 max-w-[380px]" testid="home-ca" />
        </div>
        <div className="faq" data-reveal="">
          {FAQ.map((f) => (
            <details key={f.q}>
              <summary>
                {f.q}
                <span className="pl" aria-hidden="true">
                  +
                </span>
              </summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* 9. final CTA with rays */}
      <section className="relative mt-36 overflow-hidden pb-10 pt-28" aria-labelledby="cta-h">
        <div aria-hidden="true" className="absolute inset-0" style={{ maskImage: "linear-gradient(to bottom, transparent, #000 25%, #000 70%, transparent)", WebkitMaskImage: "linear-gradient(to bottom, transparent, #000 25%, #000 70%, transparent)" }}>
          {[
            [8, 0, 18],
            [26, -6, 21],
            [46, 3, 14],
            [64, -3, 22],
            [80, 6, 19],
          ].map(([left, r, d], i) => (
            <span key={i} className="ray" style={{ left: `${left}%`, ["--r" as string]: `${r}deg`, ["--dur" as string]: `${d}s` }} />
          ))}
        </div>
        <div className="wrap relative text-center" data-reveal="">
          <h2 id="cta-h" className="mx-auto max-w-[900px] text-[clamp(36px,5vw,72px)] font-medium leading-[1] tracking-[-0.025em]">
            Show the rule is met. <span className="text-muted">Keep the number.</span>
          </h2>
          <p className="lead mx-auto mt-6 max-w-[560px]">Make a proof with the sample account in about a second, then open the link the way a group would.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/prove" className="btn btn-white">
              Make a proof <ArrowRight size={14} />
            </Link>
            <Link href="/verify" className="btn btn-dark">
              Check a proof
            </Link>
            <Link href="/setup" className="btn btn-dark">
              Read the setup
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

function SealDot() {
  return <span className="inline-block h-2 w-2 rounded-full bg-[var(--teal)]" aria-hidden="true" />;
}

function ScreenCard({ href, title, note, children }: { href: string; title: string; note: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="group block">
      <div className="panel overflow-hidden p-4 transition-colors group-hover:border-white/20">
        <div className="app-light !min-h-0 rounded-[10px] p-3">{children}</div>
      </div>
      <p className="mt-4 text-[22px] font-medium">{title}</p>
      <p className="body-m mt-1 text-[15px]">{note}</p>
    </Link>
  );
}

function MiniProve() {
  return (
    <div className="grid gap-2 text-[12px]" aria-hidden="true">
      <div className="ap flex items-center gap-3 px-3 py-2">
        <b className="font-medium">Sample rule</b>
        <span className="chip !h-5 text-[10px]">≥100</span>
        <span className="text-[#8a8a90]">TSLA · 7 d</span>
      </div>
      <div className="ap grid gap-2 p-3">
        <div className="seg">
          <button type="button" aria-pressed="true" tabIndex={-1}>
            Sample
          </button>
          <button type="button" aria-pressed="false" tabIndex={-1}>
            Wallet
          </button>
        </div>
        <div className="input flex items-center justify-between !h-9 text-[12px]">
          <span className="blurred">350</span>
          <span className="chip warn !h-5 text-[10px]">Simulation</span>
        </div>
        <span className="btn btn-teal !h-9 text-[12px]">Generate proof</span>
      </div>
    </div>
  );
}

function MiniVerify() {
  return (
    <div className="ap grid gap-0 p-3 text-[12px]" aria-hidden="true">
      {["Proof verifies in this browser", "Proof verifies on Robinhood Chain", "Proof answers this rule", "Bound to the account"].map((t) => (
        <div key={t} className="check !py-2" data-state="pass">
          <span className="check-ico !h-5 !w-5 !text-[10px]">✓</span>
          <span>{t}</span>
        </div>
      ))}
      <span className="stamp mt-2 justify-center !py-1.5 text-[11px]">Requirement ≥100 units met</span>
    </div>
  );
}

function MiniRules() {
  return (
    <div className="ap p-3 text-[12px]" aria-hidden="true">
      <table className="tbl !text-[12px]">
        <thead>
          <tr>
            <th>#</th>
            <th>Asset</th>
            <th>Min</th>
            <th>Age</th>
          </tr>
        </thead>
        <tbody>
          {[
            ["0", "TSLA", "100", "7 d"],
            ["—", "NVDA", "25", "24 h"],
            ["—", "SPY", "10", "1 h"],
          ].map((r, i) => (
            <tr key={i}>
              {r.map((c, k) => (
                <td key={k} className="!py-2">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <span className="btn btn-soft mt-2 !h-8 w-full text-[12px]">Dry run (no wallet)</span>
    </div>
  );
}

function HeroFrame() {
  return (
    <div className="hero-reveal-image relative mt-20 lg:mt-28" aria-label="The proof screen, drawn">
      <div className="frame">
        <div className="app-light !min-h-0 p-2">
          <div className="flex items-center gap-6 overflow-hidden rounded-[8px] border border-[#e5e5e9] bg-white px-3 py-2 text-[13px]">
            <b className="flex-none text-[16px] font-medium">Sample rule</b>
            {[
              ["Asset", "TSLA · official ✓"],
              ["Minimum", "100 units"],
              ["Issuer", "Test issuer (simulated)"],
              ["Max record age", "7 d"],
              ["Verifier", "bytecode via eth_call"],
            ].map(([l, v]) => (
              <div key={l} className="stat flex-none">
                <span className="l">{l}</span>
                <span className="v">{v}</span>
              </div>
            ))}
          </div>
          <div className="mt-2 grid gap-2 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <div className="ap grid gap-3 p-4 sm:grid-cols-2">
              <div className="rounded-[10px] border border-dashed border-[#d5d5db] bg-[#fafafa] p-4 text-[13px]">
                <p className="mb-2 text-[11px] uppercase tracking-[0.06em] text-[#8a8a90]">Position record · simulated</p>
                <div className="kv !border-t-0">
                  <span>Asset</span>
                  <span>TSLA</span>
                </div>
                <div className="kv">
                  <span>Units</span>
                  <span className="blurred mono">350</span>
                </div>
                <div className="kv">
                  <span>Issuer</span>
                  <span>Test issuer</span>
                </div>
              </div>
              <div className="grid content-center justify-items-center gap-3">
                <div className="rings relative h-28 w-28">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="r" style={{ ["--i" as string]: i, borderColor: "rgba(28,173,166,.45)" }} />
                  ))}
                  <SealBadge size={112} state="met" />
                </div>
              </div>
            </div>
            <div className="ap grid content-start gap-2 p-4 text-[13px]">
              {["Record signed", "Groth16 proof", "Checked against the key", "Binding signed", "Link packed"].map((t) => (
                <div key={t} className="flex justify-between">
                  <span>✓ {t}</span>
                  <span className="mono text-[11px] text-[#8a8a90]">done</span>
                </div>
              ))}
              <span className="btn btn-teal mt-2 !h-10 text-[13px]">Generate proof</span>
            </div>
          </div>
        </div>
      </div>
      <div className="stamp-go absolute bottom-5 right-5 hidden rounded-[14px] bg-[#0a0a0a] p-1 shadow-2xl md:block">
        <p className="stamp text-[15px]">
          <CheckIcon size={16} /> Requirement ≥100 units met
        </p>
      </div>
    </div>
  );
}
