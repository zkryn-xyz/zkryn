import { BRAND, CHAIN, LAUNCHPAD, TOKEN, buyUrl, chartUrl } from "@/config/brand";
import { CaBox } from "@/components/site/CaCopy";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/token",
  title: `${BRAND.symbol} | Zkryn`,
  description: `${BRAND.symbol} is the community token of ${BRAND.name} on ${CHAIN.name}. Nothing on the site needs it; token features are Concept until built.`,
});

export default function TokenPage() {
  const chart = chartUrl(BRAND.ca);
  return (
    <div className="wrap pb-10 pt-20">
      <div className="flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/mark-tile.webp?v=50d0f2be" alt={`${BRAND.symbol} token logo`} width={56} height={56} className="h-14 w-14 rounded-[12px] border border-white/15" data-testid="token-logo" />
        <p className="tag">Token</p>
      </div>
      <h1 className="h2 mt-4 max-w-[860px]">
        {BRAND.symbol}. <span className="dim">The community token of {BRAND.name} on {CHAIN.name}. Every proof, check and rule works without it.</span>
      </h1>
      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <div className="panel grid content-start gap-4 p-6">
          <h2 className="h3">Contract address</h2>
          <CaBox testid="token-ca" />
          <div className="kv">
            <span>Name / ticker</span>
            <span>
              {BRAND.tokenName} / {BRAND.symbol}
            </span>
          </div>
          <div className="kv">
            <span>Network</span>
            <span>
              {CHAIN.name} ({CHAIN.id}), gas in {CHAIN.nativeSymbol}
            </span>
          </div>
          <div className="kv">
            <span>Status</span>
            <span>{TOKEN.isLive ? "live" : "TBA: the address is published here at launch"}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <a className="btn btn-white" href={buyUrl()} target="_blank" rel="noreferrer">
              {TOKEN.isLive ? `Buy on ${LAUNCHPAD.name}` : "At launch"}
            </a>
            {chart ? (
              <a className="btn btn-dark" href={chart} target="_blank" rel="noreferrer">
                Chart
              </a>
            ) : null}
          </div>
          <p className="text-[13px] text-faint">This page is the only address source. Zkryn never sends direct messages first and never asks for a key or seed phrase.</p>
        </div>
        <div className="panel grid content-start gap-3 p-6">
          <h2 className="h3">Token features (Concept)</h2>
          <p className="body-m text-[14px]">None of these is built. They are listed so it is clear what does not exist yet:</p>
          <ul className="body-m grid gap-1 text-[14px]">
            <li>· group admins publishing many rules at once</li>
            <li>· a hosted issuer service for venues that want to sign positions</li>
            <li>· alerts when a seal for a rule passes its maximum age</li>
          </ul>
          <p className="text-[13px] text-faint">No returns, no promises about price. A community token can lose all its value. Not financial advice.</p>
        </div>
      </div>
    </div>
  );
}
