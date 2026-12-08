"use client";

import { Lock, LockOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useTripContext } from "../trip-context";
import { useTripLifecycle } from "../trip-lifecycle";

export function LifecycleCard() {
  const { isClosed } = useTripContext();
  const { closeTrip, reopenTrip, pending } = useTripLifecycle();
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 p-5">
        <h3 className="text-lg font-bold">{isClosed ? "Trip is closed" : "Wrapping up?"}</h3>
        <p className="text-sm text-muted-foreground">
          {isClosed
            ? "Expenses and the route are locked. Reopen the trip if something still needs changing."
            : "Close the trip once everyone has settled. Expenses and the route get locked so the final balances can't shift."}
        </p>
        {isClosed ? (
          <Button variant="outline" onClick={reopenTrip} loading={pending === "reopen"} className="self-start">
            {pending === "reopen" ? null : <LockOpen aria-hidden />}
            Reopen trip
          </Button>
        ) : (
          <Button variant="outline" onClick={closeTrip} loading={pending === "close"} className="self-start">
            {pending === "close" ? null : <Lock aria-hidden />}
            Close trip
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
