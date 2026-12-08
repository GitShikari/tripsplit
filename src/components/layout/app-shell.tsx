"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, FlaskConical, LogOut, Map as MapIcon, UserRound } from "lucide-react";
import type { UserDTO } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { toastError } from "@/lib/client/errors";
import { useMe } from "@/lib/client/hooks";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/brand/logo";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { NotificationBell } from "./notification-bell";
import { ThemeToggle } from "./theme-toggle";

const CurrentUserContext = React.createContext<UserDTO | null>(null);

/**
 * The signed-in user, for any component inside the (app) shell. Never null there:
 * the shell only renders its children once `/api/auth/me` has answered.
 * To update it after a profile change: `useMe().mutate(newUser, { revalidate: false })`.
 */
export function useCurrentUser(): UserDTO {
  const user = React.useContext(CurrentUserContext);
  if (!user) throw new Error("useCurrentUser must be used inside the (app) shell");
  return user;
}

/** Variant that returns null outside the shell (for components used on public pages too). */
export function useOptionalCurrentUser(): UserDTO | null {
  return React.useContext(CurrentUserContext);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, error, mutate: refetchMe } = useMe();
  const router = useRouter();
  const pathname = usePathname();

  React.useEffect(() => {
    if (user === null) {
      const next = typeof window !== "undefined" ? window.location.pathname + window.location.search : pathname;
      router.replace(`/login?next=${encodeURIComponent(next)}`);
    }
  }, [user, router, pathname]);

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar user={user ?? null} loading={user === undefined && !error} />
      <main id="main" className="flex flex-1 flex-col">
        {user ? (
          <CurrentUserContext.Provider value={user}>{children}</CurrentUserContext.Provider>
        ) : error && user === undefined ? (
          <div className="mx-auto w-full max-w-md px-4 py-16">
            <ErrorState error={error} onRetry={() => refetchMe()} />
          </div>
        ) : (
          <ShellSkeleton />
        )}
      </main>
    </div>
  );
}

function TopBar({ user, loading }: { user: UserDTO | null; loading: boolean }) {
  return (
    <header className="pt-safe sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur-lg supports-[backdrop-filter]:bg-background/70">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:shadow-elevated"
      >
        Skip to content
      </a>
      <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-3 px-4 sm:h-16 sm:px-6 lg:px-8">
        <Link href="/trips" aria-label="TripSplit — your trips" className="-ml-1 rounded-md p-1">
          <Logo />
        </Link>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <ThemeToggle />
          {user ? <NotificationBell /> : null}
          {loading ? (
            <div className="flex items-center gap-2 pl-1">
              <Skeleton className="size-9 rounded-full" />
              <Skeleton className="hidden h-4 w-20 sm:block" />
            </div>
          ) : user ? (
            <UserMenu user={user} />
          ) : null}
        </div>
      </div>
    </header>
  );
}

function UserMenu({ user }: { user: UserDTO }) {
  const [pending, setPending] = React.useState(false);

  const logout = async () => {
    setPending(true);
    try {
      await api.logout();
      // A full navigation drops every cached trip in one go and can't race the shell's auth redirect.
      window.location.assign("/");
    } catch (e) {
      toastError(e, "Couldn't log out");
      setPending(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex h-11 items-center gap-2 rounded-full py-1 pl-1 pr-2 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:pr-3"
          aria-label={`Account menu for ${user.displayName}`}
        >
          <Avatar name={user.displayName} color={user.avatarColor} size="sm" decorative />
          <span className="hidden max-w-[10rem] truncate text-sm font-semibold sm:block">{user.displayName}</span>
          <ChevronDown aria-hidden className="hidden size-4 text-muted-foreground sm:block" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-60">
        <DropdownMenuLabel className="flex items-center gap-3 py-2 font-normal">
          <Avatar name={user.displayName} color={user.avatarColor} size="md" decorative />
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold text-foreground">{user.displayName}</span>
            <span className="truncate text-xs text-muted-foreground">@{user.username}</span>
          </span>
        </DropdownMenuLabel>
        {user.isDemo ? (
          <div className="px-2.5 pb-2">
            <Badge variant="accent" size="sm">
              <FlaskConical aria-hidden />
              Demo account
            </Badge>
          </div>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/trips">
            <MapIcon aria-hidden />
            Your trips
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/profile">
            <UserRound aria-hidden />
            Profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            void logout();
          }}
          disabled={pending}
        >
          <LogOut aria-hidden />
          {pending ? "Logging out…" : "Log out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ShellSkeleton() {
  return (
    <SkeletonRegion label="Loading your account" className={cn("mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8")}>
      <Skeleton className="h-4 w-28" />
      <Skeleton className="mt-3 h-8 w-56" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-40 rounded-lg" />
        ))}
      </div>
    </SkeletonRegion>
  );
}
