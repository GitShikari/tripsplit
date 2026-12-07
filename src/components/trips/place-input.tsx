"use client";

import * as React from "react";
import { MapPin } from "lucide-react";
import type { GeoResult } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

export interface PickedPlace {
  name: string;
  lat: number;
  lng: number;
}

export interface PlaceInputProps {
  /** Controlled text. Free text is always valid — suggestions are optional. */
  value: string;
  /** Fires on every keystroke. Treat it as "the user is typing a name": clear any coordinates picked earlier. */
  onChange: (name: string) => void;
  /** Fires when a suggestion is chosen (after `onChange(name)`), with its coordinates. */
  onPick?: (place: PickedPlace) => void;
  placeholder?: string;
  disabled?: boolean;
  maxLength?: number;
  autoFocus?: boolean;
  className?: string;
  /** Accessible name when used outside a `<Field>`. */
  "aria-label"?: string;
  /** Debounce before searching, in ms. */
  debounceMs?: number;
}

const MIN_CHARS = 2;

/**
 * Text input with optional place suggestions from `api.geoSearch` (debounced, aborts stale
 * requests, fails soft). Implements the ARIA combobox/listbox pattern: Arrow keys move,
 * Enter picks, Escape closes. Inside a `<Field>` the label wiring (id, aria-describedby, aria-invalid) is applied by `Input`.
 */
export function PlaceInput({
  value,
  onChange,
  onPick,
  placeholder,
  disabled,
  maxLength = 80,
  autoFocus,
  className,
  debounceMs = 350,
  ...aria
}: PlaceInputProps) {
  const listId = React.useId();
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<GeoResult[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [searched, setSearched] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(-1);
  const rootRef = React.useRef<HTMLDivElement>(null);

  // Searching is driven by what the user typed (`query`), never by programmatic value changes
  // such as picking a suggestion or prefilling the form.
  React.useEffect(() => {
    const q = query.trim();
    if (q.length < MIN_CHARS) {
      setResults([]);
      setLoading(false);
      setSearched(false);
      return;
    }
    setLoading(true);
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await api.geoSearch(q, ctrl.signal);
        if (ctrl.signal.aborted) return;
        setResults(res.results.slice(0, 6));
        setSearched(true);
        setActive(-1);
      } catch (e) {
        if (ctrl.signal.aborted || (e instanceof DOMException && e.name === "AbortError")) return;
        setResults([]);
        setSearched(true);
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, debounceMs);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, debounceMs]);

  const pick = (r: GeoResult) => {
    onChange(r.name);
    onPick?.({ name: r.name, lat: r.lat, lng: r.lng });
    setQuery("");
    setResults([]);
    setOpen(false);
    setActive(-1);
  };

  const showList = open && !disabled && results.length > 0;
  const showEmpty = open && !disabled && searched && !loading && results.length === 0 && query.trim().length >= MIN_CHARS;

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      if (results.length === 0) return;
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      if (results.length === 0) return;
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i <= 0 ? results.length - 1 : i - 1));
    } else if (e.key === "Enter") {
      // Only hijack Enter when a suggestion is highlighted; otherwise let the form submit.
      if (showList && active >= 0 && results[active]) {
        e.preventDefault();
        pick(results[active]);
      }
    } else if (e.key === "Escape" && (showList || showEmpty)) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div
      ref={rootRef}
      className={cn("relative", className)}
      onBlur={(e) => {
        if (!rootRef.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <Input
        role="combobox"
        aria-expanded={showList}
        aria-controls={showList ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        aria-label={aria["aria-label"]}
        autoComplete="off"
        autoCapitalize="words"
        enterKeyHint="search"
        value={value}
        maxLength={maxLength}
        disabled={disabled}
        autoFocus={autoFocus}
        placeholder={placeholder}
        leading={<MapPin aria-hidden />}
        trailing={loading ? <Spinner className="mr-3 size-4" /> : null}
        onChange={(e) => {
          onChange(e.target.value);
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      {showList ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Place suggestions"
          className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-72 overflow-y-auto rounded-lg border bg-popover p-1.5 shadow-elevated animate-in fade-in-0 slide-in-from-top-1"
        >
          {results.map((r, i) => (
            <li
              key={`${r.lat},${r.lng},${i}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // mousedown (not click) so the input doesn't blur and close the list first.
              onMouseDown={(e) => {
                e.preventDefault();
                pick(r);
              }}
              onMouseEnter={() => setActive(i)}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-2",
                i === active && "bg-muted",
              )}
            >
              <MapPin aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{r.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{r.displayName}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {showEmpty ? (
        <p className="absolute inset-x-0 top-full z-30 mt-1.5 rounded-lg border bg-popover px-3 py-2.5 text-xs text-muted-foreground shadow-elevated">
          No matches. We&apos;ll use exactly what you typed.
        </p>
      ) : null}
    </div>
  );
}
