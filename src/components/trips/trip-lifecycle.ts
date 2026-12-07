"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { mutate } from "swr";
import { toast } from "sonner";
import { api } from "@/lib/client/api";
import { toastError } from "@/lib/client/errors";
import { keys, revalidateTrip } from "@/lib/client/hooks";
import { useConfirm } from "@/components/ui/alert-dialog";
import { useTripContext } from "./trip-context";

/** Close / reopen with confirmation, shared by the overview and settings. Admin-only on the server. */
export function useTripLifecycle() {
  const { tripId } = useTripContext();
  const confirm = useConfirm();
  const router = useRouter();
  const [pending, setPending] = React.useState<"close" | "reopen" | null>(null);

  const closeTrip = React.useCallback(async () => {
    const ok = await confirm({
      title: "Close this trip?",
      description:
        "Closing locks expenses and the route so balances stay final. Everyone can still see the trip and record settlement payments, and no new members can join. You can reopen it any time.",
      confirmLabel: "Close trip",
      tone: "danger",
    });
    if (!ok) return;
    setPending("close");
    try {
      const res = await api.closeTrip(tripId);
      await mutate(keys.trip(tripId), res, { revalidate: false });
      await revalidateTrip(tripId);
      toast.success("Trip closed");
      router.push(`/trips/${encodeURIComponent(tripId)}/analysis`);
    } catch (e) {
      toastError(e, "Couldn't close the trip");
    } finally {
      setPending(null);
    }
  }, [confirm, router, tripId]);

  const reopenTrip = React.useCallback(async () => {
    const ok = await confirm({
      title: "Reopen this trip?",
      description: "Members will be able to add expenses and edit the route again.",
      confirmLabel: "Reopen trip",
    });
    if (!ok) return;
    setPending("reopen");
    try {
      const res = await api.reopenTrip(tripId);
      await mutate(keys.trip(tripId), res, { revalidate: false });
      await revalidateTrip(tripId);
      toast.success("Trip reopened");
    } catch (e) {
      toastError(e, "Couldn't reopen the trip");
    } finally {
      setPending(null);
    }
  }, [confirm, tripId]);

  return { closeTrip, reopenTrip, pending };
}

/** Admin: replace the invite code (old links stop working). Resolves true when a new code was issued. */
export function useRegenerateJoinCode() {
  const { tripId } = useTripContext();
  const confirm = useConfirm();
  const [pending, setPending] = React.useState(false);

  const regenerate = React.useCallback(async (): Promise<boolean> => {
    const ok = await confirm({
      title: "Generate a new invite code?",
      description:
        "The current code, link and QR code will stop working straight away. People already on the trip aren't affected.",
      confirmLabel: "Generate new code",
      tone: "danger",
    });
    if (!ok) return false;
    setPending(true);
    try {
      const res = await api.regenerateJoinCode(tripId);
      await mutate(keys.trip(tripId), res, { revalidate: false });
      await revalidateTrip(tripId);
      toast.success("New invite code generated");
      return true;
    } catch (e) {
      toastError(e, "Couldn't generate a new code");
      return false;
    } finally {
      setPending(false);
    }
  }, [confirm, tripId]);

  return { regenerate, pending };
}
