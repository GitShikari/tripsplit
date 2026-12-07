"use client";

/**
 * Recharts visualisations for the trip report. Loaded with next/dynamic
 * (ssr: false) because ResponsiveContainer measures the DOM. Every chart has a
 * table next to it in report-view.tsx as its text alternative, so the SVGs are
 * hidden from assistive tech. Colours are CSS-variable tokens so both themes work.
 */
import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from "recharts";
import type { Category, Currency, DateStr } from "@/lib/contracts";
import { formatMinor } from "@/lib/domain";
import { CATEGORY_META } from "@/components/ui/category-icon";
import { formatShortDate } from "../format";
import { CONSUMED_COLOR, PAID_COLOR } from "./chart-colors";

const AXIS_TICK = { fill: "hsl(var(--muted-foreground))", fontSize: 11 } as const;
const GRID = "hsl(var(--border))";
const CURSOR = { fill: "hsl(var(--muted))", opacity: 0.6 } as const;

const compact = (currency: Currency) => (v: number) => formatMinor(v, currency, { compact: true });

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

interface NameTickProps {
  x?: number;
  y?: number;
  payload?: { value?: string };
}

/** Left-axis person label, truncated so it never clips at 375 px. */
function NameTick({ x = 0, y = 0, payload }: NameTickProps) {
  const name = String(payload?.value ?? "");
  return (
    <text x={x - 6} y={y} dy={4} textAnchor="end" fontSize={12} fontWeight={600} fill="hsl(var(--foreground))">
      <title>{name}</title>
      {truncate(name, 11)}
    </text>
  );
}

type MoneyTooltipProps = TooltipProps<number, string> & {
  currency: Currency;
  labelFormat?: (label: string) => string;
};

function MoneyTooltip({ active, payload, label, currency, labelFormat }: MoneyTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const heading = label !== undefined && label !== null ? String(label) : undefined;
  return (
    <div className="min-w-[9rem] rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-elevated">
      {heading ? <p className="mb-1 font-semibold">{labelFormat ? labelFormat(heading) : heading}</p> : null}
      <ul className="flex flex-col gap-0.5">
        {payload
          .filter((p) => typeof p.value === "number" && p.value !== 0)
          .map((p) => (
            <li key={String(p.dataKey ?? p.name)} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: seriesColor(p) }} />
                {p.name}
              </span>
              <span className="font-semibold tabular-nums">{formatMinor(Number(p.value), currency)}</span>
            </li>
          ))}
      </ul>
    </div>
  );
}

/** Bars report their colour as `color`; pie slices only carry it on their datum's `fill`. */
function seriesColor(p: { color?: string; payload?: unknown }): string | undefined {
  if (p.color) return p.color;
  const datum = p.payload;
  if (typeof datum === "object" && datum !== null && "fill" in datum) {
    const fill = (datum as { fill: unknown }).fill;
    if (typeof fill === "string") return fill;
  }
  return undefined;
}

const barHeight = (rows: number, per = 40) => Math.max(140, rows * per + 36);

// ───────────────────────── per-person share ─────────────────────────

export function PerPersonChart({ data, currency }: { data: { name: string; share: number }[]; currency: Currency }) {
  return (
    <div aria-hidden className="report-chart w-full" style={{ height: barHeight(data.length) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 4 }}>
          <CartesianGrid horizontal={false} stroke={GRID} strokeDasharray="3 3" />
          <XAxis type="number" tickFormatter={compact(currency)} tick={AXIS_TICK} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="name" width={88} tick={<NameTick />} axisLine={false} tickLine={false} interval={0} />
          <Tooltip cursor={CURSOR} content={<MoneyTooltip currency={currency} />} />
          <Bar dataKey="share" name="Consumed" fill={PAID_COLOR} radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ───────────────────────── category donut ─────────────────────────

export function CategoryDonut({
  data,
  currency,
  totalMinor,
}: {
  data: { category: Category; amountMinor: number }[];
  currency: Currency;
  totalMinor: number;
}) {
  const rows = data.map((d) => ({ ...d, name: CATEGORY_META[d.category].label }));
  return (
    <div aria-hidden className="report-chart relative mx-auto aspect-square w-full max-w-[15rem]">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Tooltip content={<MoneyTooltip currency={currency} />} />
          <Pie
            data={rows}
            dataKey="amountMinor"
            nameKey="name"
            innerRadius="62%"
            outerRadius="98%"
            paddingAngle={rows.length > 1 ? 1.5 : 0}
            stroke="hsl(var(--card))"
            strokeWidth={2}
            isAnimationActive={false}
          >
            {rows.map((r) => (
              <Cell key={r.category} fill={CATEGORY_META[r.category].color} />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xs font-medium text-muted-foreground">Total</span>
        <span className="text-lg font-extrabold tabular-nums">{formatMinor(totalMinor, currency, { compact: true })}</span>
      </div>
    </div>
  );
}

// ───────────────────────── per person × category (stacked) ─────────────────────────

export function ShareByCategoryChart({
  data,
  categories,
  currency,
}: {
  data: ({ name: string } & Partial<Record<Category, number>>)[];
  categories: Category[];
  currency: Currency;
}) {
  return (
    <div aria-hidden className="report-chart w-full" style={{ height: barHeight(data.length) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 4 }}>
          <CartesianGrid horizontal={false} stroke={GRID} strokeDasharray="3 3" />
          <XAxis type="number" tickFormatter={compact(currency)} tick={AXIS_TICK} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="name" width={88} tick={<NameTick />} axisLine={false} tickLine={false} interval={0} />
          <Tooltip cursor={CURSOR} content={<MoneyTooltip currency={currency} />} />
          {categories.map((c) => (
            <Bar
              key={c}
              dataKey={c}
              name={CATEGORY_META[c].label}
              stackId="share"
              fill={CATEGORY_META[c].color}
              stroke="hsl(var(--card))"
              strokeWidth={1}
              maxBarSize={22}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ───────────────────────── day-wise trend ─────────────────────────

/**
 * Daily spend (bars) and the running total (line) as two aligned charts on
 * one x-axis each, rather than one chart with two y-scales, which misleads.
 */
export function DailyTrendCharts({
  data,
  currency,
}: {
  data: { date: DateStr; amountMinor: number; cumulativeMinor: number }[];
  currency: Currency;
}) {
  const fmtDate = (d: string) => formatShortDate(d);
  const many = data.length > 10;
  return (
    <div aria-hidden className="flex flex-col gap-4">
      <div>
        <p className="mb-1 text-xs font-semibold text-muted-foreground">Spent each day</p>
        <div className="report-chart h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="3 3" />
              <XAxis
                dataKey="date"
                tickFormatter={fmtDate}
                tick={AXIS_TICK}
                axisLine={false}
                tickLine={false}
                interval={many ? "preserveStartEnd" : 0}
                minTickGap={8}
              />
              <YAxis tickFormatter={compact(currency)} tick={AXIS_TICK} axisLine={false} tickLine={false} width={52} />
              <Tooltip cursor={CURSOR} content={<MoneyTooltip currency={currency} labelFormat={fmtDate} />} />
              <Bar dataKey="amountMinor" name="Spent" fill={PAID_COLOR} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div>
        <p className="mb-1 text-xs font-semibold text-muted-foreground">Running total</p>
        <div className="report-chart h-36 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="3 3" />
              <XAxis
                dataKey="date"
                tickFormatter={fmtDate}
                tick={AXIS_TICK}
                axisLine={false}
                tickLine={false}
                interval={many ? "preserveStartEnd" : 0}
                minTickGap={8}
                // Keeps the first/last date labels from being clipped at the chart edges.
                padding={{ left: 18, right: 18 }}
              />
              <YAxis tickFormatter={compact(currency)} tick={AXIS_TICK} axisLine={false} tickLine={false} width={52} />
              <Tooltip
                cursor={{ stroke: "hsl(var(--muted-foreground))", strokeDasharray: "3 3" }}
                content={<MoneyTooltip currency={currency} labelFormat={fmtDate} />}
              />
              <Line
                type="monotone"
                dataKey="cumulativeMinor"
                name="Running total"
                stroke={CONSUMED_COLOR}
                strokeWidth={2}
                dot={data.length <= 14 ? { r: 3, fill: CONSUMED_COLOR, stroke: "hsl(var(--card))", strokeWidth: 2 } : false}
                activeDot={{ r: 5, stroke: "hsl(var(--card))", strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

// ───────────────────────── paid vs consumed ─────────────────────────

export function PaidVsConsumedChart({
  data,
  currency,
}: {
  data: { name: string; paid: number; consumed: number }[];
  currency: Currency;
}) {
  return (
    <div aria-hidden className="report-chart w-full" style={{ height: barHeight(data.length, 56) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 4 }} barGap={2}>
          <CartesianGrid horizontal={false} stroke={GRID} strokeDasharray="3 3" />
          <XAxis type="number" tickFormatter={compact(currency)} tick={AXIS_TICK} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="name" width={88} tick={<NameTick />} axisLine={false} tickLine={false} interval={0} />
          <Tooltip cursor={CURSOR} content={<MoneyTooltip currency={currency} />} />
          <Bar dataKey="paid" name="Paid" fill={PAID_COLOR} radius={[0, 4, 4, 0]} maxBarSize={16} isAnimationActive={false} />
          <Bar dataKey="consumed" name="Consumed" fill={CONSUMED_COLOR} radius={[0, 4, 4, 0]} maxBarSize={16} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
