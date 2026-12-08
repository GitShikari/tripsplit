"use client";

import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import { InviteSheet } from "../invite-sheet";
import { useTripContext } from "../trip-context";

export function InviteCard() {
  const { trip, isClosed } = useTripContext();
  return (
    <Card variant="muted">
      <CardContent className="flex flex-col gap-4 p-5">
        <div>
          <h3 className="text-lg font-bold">Invite your group</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {isClosed
              ? "This trip is closed, so new people can't join."
              : "Share the code or link. Friends who join later share costs from the day they join."}
          </p>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-md border bg-card px-4 py-3">
          <span className="font-mono text-2xl font-extrabold tracking-[0.18em] text-primary">{trip.joinCode}</span>
          <CopyButton value={trip.joinCode} aria-label="Copy invite code" successMessage="Code copied" variant="ghost" />
        </div>
        <InviteSheet>
          <Button variant="outline" block>
            <UserPlus aria-hidden />
            Share link or QR code
          </Button>
        </InviteSheet>
      </CardContent>
    </Card>
  );
}
