"use client";

import * as React from "react";

/**
 * Print rules live here (not globals.css): hide the app chrome and our own
 * buttons, force light colours, size charts for A4, keep cards whole.
 */
export const PRINT_CSS = `
@media print {
  @page { size: A4; margin: 12mm; }
  html, body { background: white !important; }
  body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  header:not([data-report-root] header), nav, .fixed, .sticky, [data-print-hide], [data-sonner-toaster] { display: none !important; }
  .pb-bottom-nav { padding-bottom: 0 !important; }
  [data-report-root] { max-width: none !important; padding: 0 !important; }
  [data-report-root] * { box-shadow: none !important; animation: none !important; }
  .print-avoid-break, [data-report-root] section { break-inside: avoid; page-break-inside: avoid; }
  [data-report-root] .report-grid { display: block !important; }
  [data-report-root] .report-grid > * { margin-bottom: 12px; }
  .report-chart { max-width: 170mm; }
  .report-chart .recharts-wrapper, .report-chart .recharts-surface { max-width: 100% !important; height: auto !important; }
  details > summary { display: none; }
}
`;

/**
 * Prints in light colours even when the app is in dark mode and expands the
 * "Show as a table" sections (closed <details> can't be revealed by CSS alone),
 * then restores both.
 */
export function usePrintPreparation() {
  React.useEffect(() => {
    let wasDark = false;
    let opened: HTMLDetailsElement[] = [];
    const before = () => {
      const root = document.documentElement;
      wasDark = root.classList.contains("dark");
      if (wasDark) root.classList.remove("dark");
      opened = Array.from(document.querySelectorAll<HTMLDetailsElement>("[data-report-root] details:not([open])"));
      for (const d of opened) d.open = true;
    };
    const after = () => {
      if (wasDark) document.documentElement.classList.add("dark");
      wasDark = false;
      for (const d of opened) d.open = false;
      opened = [];
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
}
