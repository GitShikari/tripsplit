"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { mutate } from "swr";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { api } from "@/lib/client/api";
import { toastError } from "@/lib/client/errors";
import { keys } from "@/lib/client/hooks";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useTripContext } from "../trip-context";

export function DangerZone() {
  const { tripId, trip } = useTripContext();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [typed, setTyped] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const matches = typed.trim() === trip.name.trim();

  const remove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matches) return;
    setPending(true);
    try {
      await api.deleteTrip(tripId);
      toast.success(`Deleted “${trip.name}”`);
      router.replace("/trips");
      void mutate(keys.trips);
    } catch (err) {
      toastError(err, "Couldn't delete the trip");
      setPending(false);
    }
  };

  return (
    <>
      <Card className="flex flex-col gap-3 border-danger/40 p-5 sm:p-6">
        <h2 className="text-lg font-bold text-danger">Danger zone</h2>
        <p className="text-sm text-muted-foreground">
          Deleting the trip removes its route, expenses, payments and activity for everyone. This can&apos;t be undone.
        </p>
        <div>
          <Button variant="danger" onClick={() => setOpen(true)}>
            <Trash2 aria-hidden />
            Delete trip
          </Button>
        </div>
      </Card>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (pending) return;
          setOpen(o);
          if (!o) setTyped("");
        }}
      >
        <DialogContent>
          <form onSubmit={remove} className="flex flex-col gap-5" noValidate>
            <DialogHeader>
              <DialogTitle>Delete this trip for everyone?</DialogTitle>
              <DialogDescription>
                All expenses, payments and the route will be permanently deleted. Consider exporting the CSV first.
              </DialogDescription>
            </DialogHeader>
            <Field label={`Type “${trip.name}” to confirm`}>
              <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} />
            </Field>
            <DialogFooter className="mt-1">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" disabled={!matches} loading={pending}>
                Delete trip
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
