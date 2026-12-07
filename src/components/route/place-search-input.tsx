"use client";

import * as React from "react";
import { LoaderCircle, MapPin, Search } from "lucide-react";
import type { GeoResult } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";

export interface PlaceSearchInputProps {
  value: string;
  onChange: (text: string) => void;
  onPick: (result: GeoResult) => void;
  placeholder?: string;
  autoFocus?: boolean;
  inputRef?: React.Ref<HTMLInputElement>;
  maxLength?: number;
}

const DEBOUNCE_MS = 350;

/**
 * Free-text place field with optional search suggestions (combobox pattern). Searching
 * is a nicety: any typed name is valid, and if the geocoder is down the list just stays empty.
 */
export function PlaceSearchInput({
  value,
  onChange,
  onPick,
  placeholder,
  autoFocus,
  inputRef,
  maxLength = 80,
}: PlaceSearchInputProps) {
  const listId = React.useId();
  const [results, setResults] = React.useState<GeoResult[]>([]);
  const [open, setOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [active, setActive] = React.useState(-1);
  // Only search after the user types — not for the pre-filled name of an existing stop.
  const [query, setQuery] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (query === null) return;
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    const t = setTimeout(() => {
      api
        .geoSearch(q, ctrl.signal)
        .then((res) => {
          setResults(res.results.slice(0, 6));
          setActive(-1);
          setOpen(true);
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setResults([]);
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  const pick = (r: GeoResult) => {
    onPick(r);
    setOpen(false);
    setResults([]);
    setQuery(null);
  };

  const showList = open && results.length > 0;

  return (
    <div className="relative">
      <Input
        ref={inputRef}
        value={value}
        autoFocus={autoFocus}
        maxLength={maxLength}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        leading={<Search aria-hidden />}
        trailing={loading ? <LoaderCircle aria-hidden className="mr-3 animate-spin" /> : undefined}
        onChange={(e) => {
          onChange(e.target.value);
          setQuery(e.target.value);
        }}
        onFocus={() => results.length > 0 && setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (!showList) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => (i + 1) % results.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => (i <= 0 ? results.length - 1 : i - 1));
          } else if (e.key === "Enter" && active >= 0) {
            const r = results[active];
            if (r) {
              e.preventDefault();
              pick(r);
            }
          } else if (e.key === "Escape") {
            // Close the list without closing the sheet around it.
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
          }
        }}
      />
      {showList ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Place suggestions"
          className="absolute inset-x-0 top-full z-10 mt-1 max-h-64 overflow-y-auto rounded-lg border bg-popover p-1.5 shadow-elevated animate-in fade-in-0"
        >
          {results.map((r, i) => (
            <li
              key={`${r.lat},${r.lng},${i}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // mousedown keeps focus in the input so onBlur doesn't close the list before the click lands
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(r)}
              className={cn(
                "flex min-h-11 cursor-pointer items-start gap-2.5 rounded-sm px-2.5 py-2 text-sm",
                i === active ? "bg-muted" : "hover:bg-muted",
              )}
            >
              <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
              <span className="min-w-0">
                <span className="block font-semibold">{r.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{r.displayName}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
