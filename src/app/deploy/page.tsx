import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { DeployPanel } from "@/components/app/DeployPanel";

export const metadata: Metadata = { title: "Deploy (local owner tool)", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Owner tool, local only: on any public host this route is a 404.
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export default async function DeployPage() {
  const host = (await headers()).get("host") ?? "";
  if (!LOCAL_HOST.test(host)) notFound();
  return <DeployPanel />;
}
