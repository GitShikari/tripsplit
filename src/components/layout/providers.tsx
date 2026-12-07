"use client";

import * as React from "react";
import { MotionConfig } from "framer-motion";
import { SWRConfig } from "swr";
import { ConfirmProvider } from "@/components/ui/alert-dialog";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { swrConfig } from "@/lib/client/hooks";
import { ThemeProvider } from "./theme-provider";

/** Every client-side provider the app needs, mounted once in the root layout. */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <SWRConfig value={swrConfig}>
        <MotionConfig reducedMotion="user">
          <TooltipProvider delayDuration={300}>
            <ConfirmProvider>
              {children}
              <Toaster />
            </ConfirmProvider>
          </TooltipProvider>
        </MotionConfig>
      </SWRConfig>
    </ThemeProvider>
  );
}
