import { RefreshCw } from "lucide-react";

/** Shown after a save hit a version conflict and the latest server copy was loaded into the form. */
export function ExpenseConflictNotice() {
  return (
    <div role="alert" className="flex items-start gap-2.5 rounded-md bg-info/10 px-3 py-2.5 text-sm text-info">
      <RefreshCw aria-hidden className="mt-0.5 size-4 shrink-0" />
      <p>
        <span className="font-semibold">Someone else changed this expense.</span> Their latest version is loaded below — make
        your change again and save.
      </p>
    </div>
  );
}
