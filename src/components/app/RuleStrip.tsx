"use client";

import { useEffect, useRef, useState } from "react";
import { assetByAddress } from "@/config/assets";
import { explorerAddress, shortAddress } from "@/config/brand";
import { verifierLive } from "@/config/contracts";
import type { RuleView } from "@/config/rules";
import { isTestIssuer } from "@/lib/zk/record";
import { useChain } from "@/components/site/useChain";
import { Mark } from "@/components/site/Mark";

const hours = (s: number) => (s >= 86400 && s % 86400 === 0 ? `${s / 86400} d` : `${Math.round(s / 3600)} h`);

/** The reference app's market header, as a rule header: rule picker + the rule's terms + live chain facts. */
export function RuleStrip({ rules, index, onPick }: { rules: RuleView[]; index: number; onPick: (i: number) => void }) {
  const rule = rules[Math.min(index, rules.length - 1)];
  const { data } = useChain();
  const [open, setOpen] = useState(false);
  const asset = assetByAddress(rule.asset);
  const fact = data?.assets.find((a) => a.address.toLowerCase() === rule.asset.toLowerCase());
  const [flash, setFlash] = useState(false);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (data?.block && last.current && data.block !== last.current) {
      setFlash(true);
      const t = setTimeout(() => setFlash(false), 900);
      last.current = data.block;
      return () => clearTimeout(t);
    }
    if (data?.block) last.current = data.block;
  }, [data?.block]);

  return (
    <div className="flex items-center gap-6 overflow-x-auto border-b border-[#e5e5e9] bg-white px-3 py-2" data-testid="rule-strip">
      <div className="relative flex-none">
        <button type="button" className="flex items-center gap-2 rounded-[6px] px-2 py-1 hover:bg-[#f1f1f3]" onClick={() => setOpen((v) => !v)} aria-expanded={open} data-testid="rule-picker">
          <Mark size={20} />
          <span className="text-[17px] font-medium">{rule.onChain ? `Rule #${rule.ruleId}` : "Sample rule"}</span>
          <span className="chip !h-5 !px-1.5 text-[11px]">≥{rule.threshold.toString()}</span>
          <span className="text-[#8a8a90]">▾</span>
        </button>
        {open ? (
          <div className="absolute left-0 top-full z-30 mt-1 grid w-[320px] gap-1 rounded-[10px] border border-[#e5e5e9] bg-white p-1 shadow-xl" role="listbox">
            {rules.map((r, i) => (
              <button
                key={r.ruleId.toString()}
                type="button"
                role="option"
                aria-selected={i === index}
                className="grid rounded-[7px] px-3 py-2 text-left text-[13px] hover:bg-[#f1f1f3] aria-selected:bg-[rgba(28,173,166,.12)]"
                onClick={() => {
                  onPick(i);
                  setOpen(false);
                }}
              >
                <b className="font-medium">{r.onChain ? `Rule #${r.ruleId}` : "Sample rule (not on chain)"}{r.closed ? " · closed" : ""}</b>
                <span className="text-[#6b6b70]">{r.label}</span>
              </button>
            ))}
            {rules.length === 1 ? <p className="px-3 py-2 text-[12px] text-[#8a8a90]">No rules on chain yet. A group admin writes one on /rules.</p> : null}
          </div>
        ) : null}
      </div>
      <Stat l="Asset" v={<a href={explorerAddress(rule.asset)} target="_blank" rel="noreferrer" className="hover:underline">{asset ? asset.ticker : shortAddress(rule.asset)}{fact?.beaconOk ? " · official ✓" : fact?.beaconOk === false ? " · not the stock-token beacon" : ""}</a>} />
      <Stat l="Minimum" v={`${rule.threshold.toString()} units`} />
      <Stat l="Issuer" v={isTestIssuer(rule.issuer) ? <span className="text-[#b45309]">Test issuer (simulated)</span> : "Rule's own key"} />
      <Stat l="Max record age" v={hours(rule.maxAge)} />
      <Stat l="Verifier" v={verifierLive() ? "deployed" : "bytecode via eth_call"} />
      <Stat
        l="Robinhood Chain block"
        v={
          <span className={`mono ${flash ? "flash" : ""}`} data-testid="strip-block">
            {data?.block ? data.block.toLocaleString("en-US") : "…"}
          </span>
        }
      />
    </div>
  );
}

function Stat({ l, v }: { l: string; v: React.ReactNode }) {
  return (
    <div className="stat flex-none">
      <span className="l">{l}</span>
      <span className="v">{v}</span>
    </div>
  );
}
