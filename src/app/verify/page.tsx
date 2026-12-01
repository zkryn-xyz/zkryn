import { VerifyIndex } from "@/components/app/VerifyApp";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/verify",
  title: "Check a threshold proof | Zkryn",
  description: "Paste a verification link: the proof is checked in your browser and on Robinhood Chain, with the issuer key, the account binding and the time window. Only 'requirement met at <time>' is shown.",
});

export default function Page() {
  return <VerifyIndex />;
}
