"use client";

import type { Category, Currency, SummaryDTO } from "@/lib/contracts";
import { formatMinor } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { CATEGORY_META, CategoryIcon } from "@/components/ui/category-icon";
import { Money } from "@/components/ui/money";
import { formatPercent, plural } from "../format";
import type { MemberLookup } from "../use-member-lookup";
import { CategoryDonut, ShareByCategoryChart } from "./report-charts-lazy";
import { SectionCard, td, tdNum, th, thNum } from "./report-shared";

export function CategorySection({ summary, lookup, currency }: { summary: SummaryDTO; lookup: MemberLookup; currency: Currency }) {
  const categories = summary.byCategory.map((c) => c.category);
  const people = Array.from(new Set(summary.shareByCategory.map((s) => s.userId)));
  const byPerson = new Map<string, Partial<Record<Category, number>>>();
  for (const s of summary.shareByCategory) {
    const row = byPerson.get(s.userId) ?? {};
    row[s.category] = (row[s.category] ?? 0) + s.amountMinor;
    byPerson.set(s.userId, row);
  }
  const shareTotal = (id: string) => Object.values(byPerson.get(id) ?? {}).reduce((a, b) => a + (b ?? 0), 0);
  const ordered = people.sort((a, b) => shareTotal(b) - shareTotal(a));
  const stacked = ordered.map((id) => ({ name: lookup.label(id), ...(byPerson.get(id) ?? {}) }));

  return (
    <SectionCard id="categories" title="Category breakdown" description="Where the money went. Percentages are rounded for display.">
      <div className="flex flex-col gap-8">
        <div className="report-grid grid gap-6 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] sm:items-center">
          <CategoryDonut data={summary.byCategory} currency={currency} totalMinor={summary.totalMinor} />
          <table className="w-full text-sm">
            <caption className="sr-only">Spending by category</caption>
            <thead>
              <tr className="border-b">
                <th scope="col" className={th}>
                  Category
                </th>
                <th scope="col" className={thNum}>
                  Amount
                </th>
                <th scope="col" className={thNum}>
                  Share
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {summary.byCategory.map((c) => (
                <tr key={c.category}>
                  <th scope="row" className={cn(td, "text-left font-normal")}>
                    <span className="flex items-center gap-2">
                      <span aria-hidden className={cn("size-3 shrink-0 rounded-sm", CATEGORY_META[c.category].className.solidBg)} />
                      <CategoryIcon category={c.category} variant="plain" decorative />
                      <span className="font-medium">{CATEGORY_META[c.category].label}</span>
                      <span className="hidden text-xs text-muted-foreground min-[400px]:inline">{plural(c.count, "expense")}</span>
                    </span>
                  </th>
                  <td className={cn(tdNum, "font-semibold")}>
                    <Money minor={c.amountMinor} currency={currency} />
                  </td>
                  <td className={cn(tdNum, "text-muted-foreground")}>{formatPercent(c.amountMinor, summary.totalMinor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {ordered.length > 0 ? (
          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-bold">Each person by category</h3>
            <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs" aria-label="Legend">
              {categories.map((c) => (
                <li key={c} className="flex items-center gap-1.5">
                  <span aria-hidden className={cn("size-2.5 rounded-sm", CATEGORY_META[c].className.solidBg)} />
                  {CATEGORY_META[c].label}
                </li>
              ))}
            </ul>
            <ShareByCategoryChart data={stacked} categories={categories} currency={currency} />
            <details className="group rounded-md border px-3 py-2 text-sm">
              <summary className="flex min-h-9 cursor-pointer items-center font-semibold text-primary">Show as a table</summary>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[32rem] text-sm">
                  <caption className="sr-only">Each person&apos;s consumption by category</caption>
                  <thead>
                    <tr className="border-b">
                      <th scope="col" className={th}>
                        Person
                      </th>
                      {categories.map((c) => (
                        <th key={c} scope="col" className={thNum}>
                          {CATEGORY_META[c].label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {ordered.map((id) => (
                      <tr key={id}>
                        <th scope="row" className={cn(td, "text-left font-medium")}>
                          {lookup.label(id)}
                        </th>
                        {categories.map((c) => (
                          <td key={c} className={tdNum}>
                            {formatMinor(byPerson.get(id)?.[c] ?? 0, currency)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </div>
        ) : null}
      </div>
    </SectionCard>
  );
}
