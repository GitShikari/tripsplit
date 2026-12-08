"use client";

import { Lock, LockOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useTripContext } from "../trip-context";
import { useTripLifecycle } from "../trip-lifecycle";

export function StatusCard() {
  const { isClosed } = useTripContext();
  const { closeTrip, reopenTrip, pending } = useTripLifecycle();
  return (
    <Card className="flex flex-col gap-3 p-5 sm:p-6">
      <h2 className="text-lg font-bold">{isClosed ? "Reopen trip" : "Close trip"}</h2>
      <p className="text-sm text-muted-foreground">
        {isClosed
          ? "This trip is closed: expenses and the route are locked and nobody new can join. Reopen it to make changes."
          : "Closing locks expenses and the route so the final balances can't shift. Settlement payments can still be recorded. You can reopen it later."}
      </p>
      <div>
        {isClosed ? (
          <Button variant="outline" onClick={reopenTrip} loading={pending === "reopen"}>
            {pending === "reopen" ? null : <LockOpen aria-hidden />}
            Reopen trip
          </Button>
        ) : (
          <Button variant="outline" onClick={closeTrip} loading={pending === "close"}>
            {pending === "close" ? null : <Lock aria-hidden />}
            Close trip
          </Button>
        )}
      </div>
    </Card>
  );
}
