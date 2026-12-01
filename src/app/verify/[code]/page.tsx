import { VerifyCode } from "@/components/app/VerifyApp";
import { pageMeta } from "@/lib/seo";

// Each link is a different proof: never indexed, the page reads only the code in the URL.
export const metadata = pageMeta({
  path: "/verify",
  title: "Proof check | Zkryn",
  description: "A threshold proof checked in the browser and on Robinhood Chain. The exact amount is not part of the link.",
  noindex: true,
});

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <VerifyCode code={decodeURIComponent(code).slice(0, 2000)} />;
}
