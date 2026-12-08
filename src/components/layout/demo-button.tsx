"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { mutate } from "swr";
import { Sparkles } from "lucide-react";
import { api } from "@/lib/client/api";
import { toastError } from "@/lib/client/errors";
import { keys } from "@/lib/client/hooks";
import { warmDemoRoutes } from "@/lib/client/warm";
import { Button, type ButtonProps } from "@/components/ui/button";

/**
 * "Try the live demo": creates a private sandbox trip (signed in as its admin)
 * and opens it. Used on the landing page, auth pages and the 404 page.
 */
export function DemoButton({
  children = "Try the live demo",
  showIcon = true,
  ...props
}: Omit<ButtonProps, "onClick" | "loading"> & { showIcon?: boolean }) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);

  React.useEffect(() => {
    warmDemoRoutes();
    // The trip screen's code is the other half of the wait after clicking.
    router.prefetch("/trips");
  }, [router]);

  const start = async () => {
    setPending(true);
    try {
      const { tripId } = await api.demo();
      await mutate(keys.me);
      router.push(`/trips/${encodeURIComponent(tripId)}`);
      // Keep the pending state until navigation unmounts us.
    } catch (e) {
      toastError(e, "Couldn't start the demo");
      setPending(false);
    }
  };

  return (
    <Button onClick={start} onPointerEnter={warmDemoRoutes} onFocus={warmDemoRoutes} loading={pending} {...props}>
      {showIcon && !pending ? <Sparkles aria-hidden /> : null}
      {pending ? "Setting up your demo trip…" : children}
    </Button>
  );
}
