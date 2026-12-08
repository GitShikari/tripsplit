"use client";

import { Download } from "lucide-react";
import { api } from "@/lib/client/api";
import { PageContainer } from "@/components/layout/page-container";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { DangerZone } from "./settings/danger-zone";
import { DetailsForm } from "./settings/details-form";
import { JoinCodeCard } from "./settings/join-code-card";
import { ReadOnlySummary } from "./settings/read-only-summary";
import { StatusCard } from "./settings/status-card";
import { useTripContext } from "./trip-context";

export function SettingsView() {
  const { tripId, trip, isAdmin } = useTripContext();
  const exportLink = (
    <Button asChild variant="outline">
      <a href={api.exportUrl(tripId)} download>
        <Download aria-hidden />
        Export CSV
      </a>
    </Button>
  );

  return (
    <PageContainer size="narrow" className="pb-bottom-nav flex flex-col gap-6">
      <PageHeader
        back={{ href: `/trips/${encodeURIComponent(tripId)}`, label: "Overview" }}
        title="Trip settings"
        description={isAdmin ? "Change the basics, manage the invite code or wrap the trip up." : "Only admins can change these. Here's the summary."}
      />

      {isAdmin ? <DetailsForm key={trip.id} /> : <ReadOnlySummary />}

      <Card className="flex flex-col gap-3 p-5 sm:p-6">
        <h2 className="text-lg font-bold">Export</h2>
        <p className="text-sm text-muted-foreground">
          Download every expense, each person&apos;s balance and the settlement plan as a spreadsheet-ready CSV.
        </p>
        <div>{exportLink}</div>
      </Card>

      {isAdmin ? (
        <>
          <JoinCodeCard />
          <StatusCard />
          <DangerZone />
        </>
      ) : null}
    </PageContainer>
  );
}
