"use client";

import * as React from "react";
import { Eye, Lock } from "lucide-react";
import { toast } from "sonner";
import type { TripDetailResponse } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { toastError } from "@/lib/client/errors";
import { revalidateTrip } from "@/lib/client/hooks";
import { useConfirm } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { formatShortDate } from "../format";

export function StatusBanner({ tripId, detail }: { tripId: string; detail: TripDetailResponse }) {
  const confirm = useConfirm();
  const [closing, setClosing] = React.useState(false);
  const { trip, me } = detail;
  const isAdmin = me.role === "admin";

  if (trip.status === "closed") {
    return (
      <div className="print-avoid-break flex items-start gap-3 rounded-lg border border-success/30 bg-success/10 p-4 text-sm">
        <Lock aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
        <p>
          <span className="font-semibold text-success">Final report.</span>{" "}
          <span className="text-foreground/80">
            The trip was closed{trip.closedAt ? ` on ${formatShortDate(localDateOf(trip.closedAt))}` : ""}, so expenses are
            locked. Settle-up payments can still be recorded.
          </span>
        </p>
      </div>
    );
  }

  const close = async () => {
    const ok = await confirm({
      title: "Close this trip?",
      description:
        "Expenses and the route will be locked and this report becomes final. People can still record settle-up payments. An admin can reopen the trip from settings.",
      confirmLabel: "Close trip",
    });
    if (!ok) return;
    setClosing(true);
    try {
      await api.closeTrip(tripId);
      toast.success("Trip closed", { description: "The report is now final." });
      await revalidateTrip(tripId);
    } catch (e) {
      toastError(e, "Couldn't close the trip");
    } finally {
      setClosing(false);
    }
  };

  return (
    <div className="print-avoid-break flex flex-col gap-3 rounded-lg border border-warning/30 bg-warning/10 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <Eye aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
        <p>
          <span className="font-semibold text-warning">Preview — final once the admin closes the trip.</span>{" "}
          <span className="text-foreground/80">Numbers update live as expenses and payments are added.</span>
        </p>
      </div>
      {isAdmin ? (
        <Button variant="outline" size="sm" onClick={close} loading={closing} className="shrink-0 self-start sm:self-auto" data-print-hide>
          {closing ? null : <Lock aria-hidden />}
          Close trip
        </Button>
      ) : null}
    </div>
  );
}

/** Calendar day of an ISO instant in the viewer's timezone. */
function localDateOf(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
