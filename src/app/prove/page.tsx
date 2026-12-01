import { ProveApp } from "@/components/app/ProveApp";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/prove",
  title: "Make a threshold proof | Zkryn",
  description: "Prove that a signed position record meets a group's minimum without showing the amount. The Groth16 proof is made in your browser; the sample account and sample rule work without a wallet.",
});

export default function Page() {
  return <ProveApp />;
}
