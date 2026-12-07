"use client";

// Placeholder created by the UI-foundation agent to verify the app shell.
// The Trips feature agent replaces this file with the real dashboard.
import { PageContainer } from "@/components/layout/page-container";
import { useCurrentUser } from "@/components/layout/app-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export default function TripsPlaceholderPage() {
  const user = useCurrentUser();
  return (
    <PageContainer>
      <PageHeader eyebrow={`Hi, ${user.displayName}`} title="Your trips" />
      <EmptyState
        image={{ src: "/images/empty-trips.png", alt: "" }}
        title="No trips yet"
        description="The trips dashboard is on its way."
      />
    </PageContainer>
  );
}
