"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

const chartFallback = () => <Skeleton className="h-48 w-full rounded-md" />;
export const PerPersonChart = dynamic(() => import("./report-charts").then((m) => m.PerPersonChart), {
  ssr: false,
  loading: chartFallback,
});
export const CategoryDonut = dynamic(() => import("./report-charts").then((m) => m.CategoryDonut), {
  ssr: false,
  loading: chartFallback,
});
export const ShareByCategoryChart = dynamic(() => import("./report-charts").then((m) => m.ShareByCategoryChart), {
  ssr: false,
  loading: chartFallback,
});
export const DailyTrendCharts = dynamic(() => import("./report-charts").then((m) => m.DailyTrendCharts), {
  ssr: false,
  loading: chartFallback,
});
export const PaidVsConsumedChart = dynamic(() => import("./report-charts").then((m) => m.PaidVsConsumedChart), {
  ssr: false,
  loading: chartFallback,
});
