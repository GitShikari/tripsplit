"use client";

import { KeyRound, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import { useTripContext } from "../trip-context";
import { useRegenerateJoinCode } from "../trip-lifecycle";

export function JoinCodeCard() {
  const { trip } = useTripContext();
  const { regenerate, pending } = useRegenerateJoinCode();
  return (
    <Card className="flex flex-col gap-4 p-5 sm:p-6">
      <div>
        <h2 className="text-lg font-bold">Invite code</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Generating a new code stops the old link and QR code from working. Current members aren&apos;t affected.
        </p>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-md border bg-muted/50 px-4 py-3">
        <span className="flex items-center gap-2 font-mono text-xl font-extrabold tracking-[0.18em] text-primary">
          <KeyRound aria-hidden className="size-5 text-muted-foreground" />
          {trip.joinCode}
        </span>
        <CopyButton value={trip.joinCode} aria-label="Copy invite code" successMessage="Code copied" variant="ghost" />
      </div>
      <div>
        <Button variant="outline" onClick={() => void regenerate()} loading={pending}>
          {pending ? null : <RefreshCw aria-hidden />}
          Generate a new code
        </Button>
      </div>
    </Card>
  );
}
