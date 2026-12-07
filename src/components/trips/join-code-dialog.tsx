"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

/** Accepts a bare code or a pasted invite link and returns the normalised code, or null. */
export function extractJoinCode(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withoutQuery = trimmed.split(/[?#]/)[0].replace(/\/+$/, "");
  const last = withoutQuery.split("/").pop() ?? "";
  const code = last.toUpperCase();
  return /^[A-Z0-9]{4,12}$/.test(code) ? code : null;
}

/** "Join with code" — wraps its child (the trigger button) and sends the visitor to /join/CODE. */
export function JoinCodeDialog({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [value, setValue] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = extractJoinCode(value);
    if (!code) {
      setError(value.trim() ? "That doesn't look like an invite code. Codes are 4–12 letters and numbers." : "Enter the invite code you were sent.");
      return;
    }
    setPending(true);
    router.push(`/join/${encodeURIComponent(code)}`);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          setValue("");
          setError(null);
          setPending(false);
        }
      }}
    >
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} noValidate className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Join with a code</DialogTitle>
            <DialogDescription>Ask the trip admin for the invite code or link. You can paste either.</DialogDescription>
          </DialogHeader>
          <Field label="Invite code" error={error}>
            <Input
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setError(null);
              }}
              placeholder="e.g. K7M2QX"
              autoCapitalize="characters"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              leading={<KeyRound aria-hidden />}
              className="font-mono uppercase tracking-widest"
              autoFocus
            />
          </Field>
          <DialogFooter className="mt-1">
            <Button type="submit" loading={pending}>
              Continue
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
