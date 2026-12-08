"use client";

import { Download, Printer } from "lucide-react";
import { api } from "@/lib/client/api";
import { Button } from "@/components/ui/button";

export function ReportActions({ tripId }: { tripId: string }) {
  return (
    <div className="flex shrink-0 flex-wrap gap-2" data-print-hide>
      <Button variant="outline" asChild>
        <a href={api.exportUrl(tripId)} download>
          <Download aria-hidden />
          Export CSV
        </a>
      </Button>
      <Button variant="outline" onClick={() => window.print()}>
        <Printer aria-hidden />
        Print / Save as PDF
      </Button>
    </div>
  );
}
