"use client";

import * as React from "react";
import { ExternalLink, Smartphone } from "lucide-react";
import QRCode from "qrcode";
import { currencySymbol, formatMinor, minorToInputString, parseAmountToMinor } from "@/lib/domain";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ResponsiveSheet, ResponsiveSheetContent } from "@/components/ui/responsive-sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { buildUpiLink } from "./upi";

export interface UpiTarget {
  fromUserId: string;
  toUserId: string;
  amountMinor: number;
  payeeName: string;
  upiId: string;
}

interface UpiPaySheetProps {
  target: UpiTarget | null;
  tripName: string;
  /** "You" when the current user is the payer, else their name. */
  payerLabel: string;
  payeeColor: string | null;
  onOpenChange: (open: boolean) => void;
  /** Called with the amount actually paid, to record it. */
  onRecord: (amountMinor: number) => void;
}

export function UpiPaySheet(props: UpiPaySheetProps) {
  // Keep the last content mounted while the sheet animates closed.
  const last = React.useRef(props.target);
  if (props.target) last.current = props.target;
  const shown = props.target ?? last.current;
  return (
    <ResponsiveSheet open={props.target !== null} onOpenChange={props.onOpenChange}>
      {shown ? (
        <UpiPayContent
          key={`${shown.fromUserId}-${shown.toUserId}-${shown.amountMinor}`}
          tripName={props.tripName}
          payerLabel={props.payerLabel}
          payeeColor={props.payeeColor}
          onRecord={props.onRecord}
          target={shown}
        />
      ) : null}
    </ResponsiveSheet>
  );
}

function UpiPayContent({
  target,
  tripName,
  payerLabel,
  payeeColor,
  onRecord,
}: Omit<UpiPaySheetProps, "onOpenChange"> & { target: UpiTarget }) {
  const [amount, setAmount] = React.useState(minorToInputString(target.amountMinor, "INR"));
  const amountMinor = parseAmountToMinor(amount, "INR");
  const valid = amountMinor !== null && amountMinor > 0;
  const link = valid
    ? buildUpiLink({ upiId: target.upiId, name: target.payeeName, amountMinor, note: `TripSplit · ${tripName}` })
    : null;

  const [qr, setQr] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!link) {
      setQr(null);
      return;
    }
    let cancelled = false;
    // Default colours are black on white; margin 4 is the quiet zone scanners need.
    QRCode.toDataURL(link, { margin: 4, width: 480, errorCorrectionLevel: "M" })
      .then((url) => {
        if (!cancelled) setQr(url);
      })
      .catch(() => {
        if (!cancelled) setQr(null);
      });
    return () => {
      cancelled = true;
    };
  }, [link]);

  return (
    <ResponsiveSheetContent
      size="sm"
      title={`Pay ${target.payeeName} via UPI`}
      description={`${payerLabel === "You" ? "Open" : `${payerLabel} can open`} any UPI app with the amount filled in, or scan the code from another phone.`}
      footer={
        <>
          <Button variant="outline" onClick={() => valid && amountMinor !== null && onRecord(amountMinor)} disabled={!valid}>
            I&apos;ve paid — record it
          </Button>
          {link ? (
            <Button asChild>
              <a href={link}>
                <Smartphone aria-hidden />
                Open UPI app
              </a>
            </Button>
          ) : (
            <Button disabled>
              <Smartphone aria-hidden />
              Open UPI app
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-3 rounded-lg bg-muted/70 p-3">
          <Avatar name={target.payeeName} color={payeeColor} size="md" decorative />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{target.payeeName}</p>
            <p className="flex items-center gap-1 truncate text-sm text-muted-foreground">
              <span className="truncate">{target.upiId}</span>
            </p>
          </div>
          <CopyButton value={target.upiId} label="Copy" />
        </div>

        <Field label="Amount" hint={`Suggested: ${formatMinor(target.amountMinor, "INR")}. Change it to pay part now.`}>
          <Input
            inputMode="decimal"
            autoComplete="off"
            leading={currencySymbol("INR")}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="text-lg font-semibold"
            aria-invalid={!valid || undefined}
          />
        </Field>

        <div className="flex flex-col items-center gap-2">
          <div className="rounded-xl border bg-white p-2 shadow-card">
            {qr && link ? (
              // eslint-disable-next-line @next/next/no-img-element -- data URL, nothing for next/image to optimise
              <img
                src={qr}
                alt={`QR code to pay ${target.payeeName} ${amountMinor !== null ? formatMinor(amountMinor, "INR") : ""} by UPI`}
                width={208}
                height={208}
                className="size-52"
              />
            ) : (
              <Skeleton className="size-52 bg-muted" />
            )}
          </div>
          <p className="text-center text-xs text-muted-foreground">
            {valid ? "Scan with any UPI app (GPay, PhonePe, Paytm, BHIM…)." : "Enter a valid amount to make a code."}
          </p>
          {link ? (
            <a
              href={link}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
            >
              <ExternalLink aria-hidden className="size-3.5" />
              Payment link
            </a>
          ) : null}
        </div>
      </div>
    </ResponsiveSheetContent>
  );
}
