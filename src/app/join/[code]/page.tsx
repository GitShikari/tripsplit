import type { Metadata } from "next";
import { JoinView } from "@/components/trips/join-view";

export const metadata: Metadata = { title: "Join a trip", robots: { index: false, follow: false } };

export default function JoinPage({ params }: { params: { code: string } }) {
  return <JoinView code={decodeURIComponent(params.code)} />;
}
