"use client";

import type { Currency, SummaryDTO } from "@/lib/contracts";
import { cn } from "@/lib/utils";
import { Money } from "@/components/ui/money";
import { formatPercent } from "../format";
import type { MemberLookup } from "../use-member-lookup";
import { PerPersonChart } from "./report-charts-lazy";
import { PersonCell, SectionCard, td, tdNum, th, thNum } from "./report-shared";

export function PerPersonSection({
  summary,
  balances,
  lookup,
  currency,
}: {
  summary: SummaryDTO;
  balances: SummaryDTO["balances"];
  lookup: MemberLookup;
  currency: Currency;
}) {
  const rows = [...balances].sort((a, b) => b.shareMinor - a.shareMinor);
  const data = rows.map((b) => ({ name: lookup.label(b.userId), share: b.shareMinor }));
  return (
    <SectionCard id="per-person" title="Per-person spend" description="What each person consumed — their share of every expense they were part of.">
      <div className="report-grid grid gap-6 lg:grid-cols-2 lg:items-center">
        <PerPersonChart data={data} currency={currency} />
        <table className="w-full text-sm">
          <caption className="sr-only">Each person&apos;s share of the trip</caption>
          <thead>
            <tr className="border-b">
              <th scope="col" className={th}>
                Person
              </th>
              <th scope="col" className={thNum}>
                Consumed
              </th>
              <th scope="col" className={thNum}>
                Of total
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((b) => (
              <tr key={b.userId}>
                <th scope="row" className={cn(td, "min-w-[6.5rem] max-w-0 pr-2 text-left font-normal")}>
                  <PersonCell userId={b.userId} lookup={lookup} />
                </th>
                <td className={cn(tdNum, "font-semibold")}>
                  <Money minor={b.shareMinor} currency={currency} />
                </td>
                <td className={cn(tdNum, "text-muted-foreground")}>{formatPercent(b.shareMinor, summary.totalMinor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
}
