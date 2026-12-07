"use client";

import * as React from "react";
import Image from "next/image";
import QRCode from "qrcode";
import { Lock, RefreshCw, Share2 } from "lucide-react";
import { toastError } from "@/lib/client/errors";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveSheet, ResponsiveSheetContent, ResponsiveSheetTrigger } from "@/components/ui/responsive-sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { inviteUrl } from "./invite-link";
import { useTripContext } from "./trip-context";
import { useRegenerateJoinCode } from "./trip-lifecycle";

export interface InviteSheetProps {
  /** Controlled mode (e.g. opened from a menu item). Omit both to use an uncontrolled `children` trigger. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Trigger element (rendered with `asChild`). */
  children?: React.ReactNode;
}

/**
 * "Invite friends": join code, link with copy, native share where supported and a QR code.
 * Must be rendered inside the trip layout (reads the trip from context).
 */
export function InviteSheet({ open, onOpenChange, children }: InviteSheetProps) {
  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange}>
      {children ? <ResponsiveSheetTrigger asChild>{children}</ResponsiveSheetTrigger> : null}
      <ResponsiveSheetContent
        title="Invite friends"
        description="Anyone with this code or link can join after logging in."
        size="sm"
      >
        <InviteBody />
      </ResponsiveSheetContent>
    </ResponsiveSheet>
  );
}

function InviteBody() {
  const { trip, isAdmin, isClosed } = useTripContext();
  const [link, setLink] = React.useState("");
  const [qr, setQr] = React.useState<string | null>(null);
  const [qrFailed, setQrFailed] = React.useState(false);
  const [canShare, setCanShare] = React.useState(false);
  const { regenerate, pending: regenerating } = useRegenerateJoinCode();

  React.useEffect(() => {
    setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);

  React.useEffect(() => {
    setLink(inviteUrl(trip.joinCode));
  }, [trip.joinCode]);

  React.useEffect(() => {
    if (!link) return;
    let cancelled = false;
    setQr(null);
    setQrFailed(false);
    // Default colours are black on white and the margin is the QR "quiet zone", so it scans in dark mode too.
    QRCode.toDataURL(link, { width: 480, margin: 4, errorCorrectionLevel: "M" })
      .then((url) => {
        if (!cancelled) setQr(url);
      })
      .catch(() => {
        if (!cancelled) setQrFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [link]);

  const share = async () => {
    try {
      await navigator.share({
        title: `Join ${trip.name} on TripSplit`,
        text: `Join our trip "${trip.name}" on TripSplit. Invite code: ${trip.joinCode}`,
        url: link,
      });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      toastError(e, "Couldn't open the share menu");
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {isClosed ? (
        <p className="flex items-start gap-2 rounded-md bg-warning/10 px-3 py-2.5 text-sm text-foreground">
          <Lock aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
          This trip is closed, so new people can&apos;t join until an admin reopens it.
        </p>
      ) : null}

      <div className="flex items-center justify-between gap-3 rounded-lg bg-secondary/60 p-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Invite code</p>
          <p
            className="mt-1 break-all font-mono text-3xl font-extrabold leading-none tracking-[0.18em] text-primary sm:text-4xl"
            aria-label={`Invite code ${trip.joinCode.split("").join(" ")}`}
          >
            {trip.joinCode}
          </p>
        </div>
        <CopyButton value={trip.joinCode} aria-label="Copy invite code" successMessage="Code copied" variant="outline" />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="invite-link">Invite link</Label>
        <div className="flex gap-2">
          <Input
            id="invite-link"
            readOnly
            value={link}
            onFocus={(e) => e.currentTarget.select()}
            className="min-w-0 flex-1 text-muted-foreground"
          />
          <CopyButton value={link} aria-label="Copy invite link" successMessage="Link copied" disabled={!link} />
        </div>
      </div>

      {canShare ? (
        <Button onClick={share} block disabled={!link}>
          <Share2 aria-hidden />
          Share invite
        </Button>
      ) : null}

      <div className="flex flex-col items-center gap-2">
        {qr ? (
          <Image
            src={qr}
            alt={`QR code that opens the invite link for ${trip.name}`}
            width={192}
            height={192}
            unoptimized
            className="size-48 rounded-lg border bg-white"
          />
        ) : qrFailed ? (
          <p className="py-6 text-sm text-muted-foreground">Couldn&apos;t draw the QR code. The link above still works.</p>
        ) : (
          <Skeleton className="size-48 rounded-lg" />
        )}
        <p className="text-xs text-muted-foreground">Point a friend&apos;s camera here to open the invite.</p>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        New members share costs from the day they join. Admins can change that date later in Members.
      </p>

      {isAdmin ? (
        <Button variant="outline" onClick={() => void regenerate()} loading={regenerating} className="self-start">
          {regenerating ? null : <RefreshCw aria-hidden />}
          Generate a new code
        </Button>
      ) : null}
    </div>
  );
}
