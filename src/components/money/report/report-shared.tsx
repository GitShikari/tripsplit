"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import type { MemberLookup } from "../use-member-lookup";

export function SectionCard({
  id,
  title,
  description,
  children,
  className,
}: {
  id: string;
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={id} className={cn("print-avoid-break", className)}>
      <Card>
        <CardHeader>
          <h2 id={id} className="text-lg font-bold leading-snug tracking-tight">
            {title}
          </h2>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </CardHeader>
        <CardContent className="pt-4 sm:pt-5">{children}</CardContent>
      </Card>
    </section>
  );
}

export function PersonCell({ userId, lookup }: { userId: string; lookup: MemberLookup }) {
  const left = lookup.get(userId)?.status === "left";
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Avatar name={lookup.name(userId)} color={lookup.color(userId)} size="xs" muted={left} decorative />
      <span className="truncate font-medium">{lookup.label(userId)}</span>
      {left ? (
        <Badge size="sm" variant="neutral">
          Left
        </Badge>
      ) : null}
    </span>
  );
}

export const th = "py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground";
export const thNum = cn(th, "text-right");
export const td = "py-2.5 align-middle";
export const tdNum = cn(td, "text-right tabular-nums");
