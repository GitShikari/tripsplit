"use client";

import { ReportView } from "@/components/money/report/report-view";

export default function AnalysisPage({ params }: { params: { tripId: string } }) {
  return <ReportView tripId={decodeURIComponent(params.tripId)} />;
}
