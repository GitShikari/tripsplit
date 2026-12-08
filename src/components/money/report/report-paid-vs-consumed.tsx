"use client";

import type { Currency, SummaryDTO } from "@/lib/contracts";
import { cn } from "@/lib/utils";
import { Money } from "@/components/ui/money";
import type { MemberLookup } from "../use-member-lookup";
import { CONSUMED_COLOR, PAID_COLOR } from "./chart-colors";
import { PaidVsConsumedChart } from "./report-charts-lazy";
import { PersonCell, SectionCard, td, tdNum, th, thNum } from "./report-shared";

export function PaidVsConsumedSection({
  balances,
  lookup,
  currency,
}: {
  balances: SummaryDTO["balances"];
  lookup: MemberLookup;
  currency: Currency;
}) {
  const rows = [...balances].sort((a, b) => b.paidMinor - b.shareMinor - (a.paidMinor - a.shareMinor));
  const data = rows.map((b) => ({ name: lookup.label(b.userId), paid: b.paidMinor, consumed: b.shareMinor }));
  return (
    <SectionCard
      id="paid-vs-consumed"
      title="Paid vs consumed"
      description="Who fronted the money versus who used it. The difference is what the group owes them (before settle-up payments)."
    >
      <div className="flex flex-col gap-6">
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Legend">
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-sm" style={{ backgroundColor: PAID_COLOR }} />
            Paid
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-sm" style={{ backgroundColor: CONSUMED_COLOR }} />
            Consumed
          </li>
        </ul>
        <div className="report-grid grid gap-6 lg:grid-cols-2 lg:items-start">
          <PaidVsConsumedChart data={data} currency={currency} />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Paid, consumed and difference per person</caption>
              <thead>
                <tr className="border-b">
                  <th scope="col" className={th}>
                    Person
                  </th>
                  <th scope="col" className={thNum}>
                    Paid
                  </th>
                  <th scope="col" className={thNum}>
                    Consumed
                  </th>
                  <th scope="col" className={thNum}>
                    Difference
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((b) => {
                  const diff = b.paidMinor - b.shareMinor;
                  return (
                    <tr key={b.userId}>
                      <th scope="row" className={cn(td, "min-w-[6.5rem] max-w-0 pr-2 text-left font-normal")}>
                        <PersonCell userId={b.userId} lookup={lookup} />
                      </th>
                      <td className={tdNum}>
                        <Money minor={b.paidMinor} currency={currency} compact />
                      </td>
                      <td className={tdNum}>
                        <Money minor={b.shareMinor} currency={currency} compact />
                      </td>
                      <td className={tdNum}>
                        <Money
                          minor={diff}
                          currency={currency}
                          compact
                          balance
                          labelLayout="stacked"
                          labels={{ positive: "paid more", negative: "paid less", zero: "even" }}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </SectionCard>
  );
}
