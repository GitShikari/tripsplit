"use client";

import type { Currency, SummaryDTO } from "@/lib/contracts";
import { formatMinor } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { Money } from "@/components/ui/money";
import { formatShortDate } from "../format";
import { DailyTrendCharts } from "./report-charts-lazy";
import { SectionCard, td, tdNum, th, thNum } from "./report-shared";

export function DailySection({ summary, currency }: { summary: SummaryDTO; currency: Currency }) {
  const days = summary.byDay;
  const peak = days.reduce<SummaryDTO["byDay"][number] | null>((best, d) => (!best || d.amountMinor > best.amountMinor ? d : best), null);
  return (
    <SectionCard
      id="daily"
      title="Day-wise spending"
      description={
        peak && days.length > 1
          ? `Busiest day: ${formatShortDate(peak.date)} with ${formatMinor(peak.amountMinor, currency)}.`
          : "Spending per day and the running total."
      }
    >
      <DailyTrendCharts data={days} currency={currency} />
      <details className="mt-4 rounded-md border px-3 py-2 text-sm">
        <summary className="flex min-h-9 cursor-pointer items-center font-semibold text-primary">Show as a table</summary>
        <table className="mt-2 w-full text-sm">
          <caption className="sr-only">Spending per day</caption>
          <thead>
            <tr className="border-b">
              <th scope="col" className={th}>
                Day
              </th>
              <th scope="col" className={thNum}>
                Spent
              </th>
              <th scope="col" className={thNum}>
                Running total
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {days.map((d) => (
              <tr key={d.date}>
                <th scope="row" className={cn(td, "text-left font-medium")}>
                  {formatShortDate(d.date)}
                </th>
                <td className={cn(tdNum, d.amountMinor === 0 && "text-muted-foreground")}>
                  <Money minor={d.amountMinor} currency={currency} />
                </td>
                <td className={tdNum}>
                  <Money minor={d.cumulativeMinor} currency={currency} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </SectionCard>
  );
}
