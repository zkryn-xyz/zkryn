import { RulesApp } from "@/components/app/RulesApp";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/rules",
  title: "Rules and seals | Zkryn",
  description: "Entry rules written by group admins in ZkrynGateBook on Robinhood Chain, and the seals recorded against them. Seals hold no amount. Dry run a rule without a wallet.",
});

export default function Page() {
  return <RulesApp />;
}
