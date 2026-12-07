import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn, initials, readableTextColor, safeHexColor } from "@/lib/utils";

const avatarVariants = cva(
  "relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-bold leading-none",
  {
    variants: {
      size: {
        xs: "size-6 text-[10px]",
        sm: "size-8 text-xs",
        md: "size-10 text-sm",
        lg: "size-12 text-base",
        xl: "size-16 text-xl",
      },
    },
    defaultVariants: { size: "md" },
  },
);

export interface AvatarProps
  extends Omit<React.HTMLAttributes<HTMLSpanElement>, "color">,
    VariantProps<typeof avatarVariants> {
  name: string;
  /** Member's `avatarColor` (hex). */
  color?: string | null;
  /** Dim the avatar (e.g. a member who has left). */
  muted?: boolean;
  /** Hide from assistive tech when the name is already shown next to it. */
  decorative?: boolean;
}

/** Initials on the member's colour, with text colour picked for contrast. */
export const Avatar = React.forwardRef<HTMLSpanElement, AvatarProps>(
  ({ name, color, size, muted, decorative, className, style, ...props }, ref) => {
    const bg = safeHexColor(color);
    return (
      <span
        ref={ref}
        role={decorative ? undefined : "img"}
        aria-label={decorative ? undefined : name}
        aria-hidden={decorative || undefined}
        title={decorative ? undefined : name}
        className={cn(avatarVariants({ size }), muted && "opacity-50 grayscale", className)}
        style={{ backgroundColor: bg, color: readableTextColor(bg), ...style }}
        {...props}
      >
        {initials(name)}
      </span>
    );
  },
);
Avatar.displayName = "Avatar";

export interface AvatarStackProps {
  people: { id?: string; name: string; color?: string | null; muted?: boolean }[];
  /** Max avatars before collapsing into "+N". */
  max?: number;
  size?: "xs" | "sm" | "md";
  className?: string;
}

/** Overlapping avatars with a "+N" overflow chip; announced as a single list of names. */
export function AvatarStack({ people, max = 4, size = "sm", className }: AvatarStackProps) {
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  const label = people.map((p) => p.name).join(", ");
  return (
    <span role="img" aria-label={label} title={label} className={cn("inline-flex items-center", className)}>
      {shown.map((p, i) => (
        <Avatar
          key={p.id ?? `${p.name}-${i}`}
          name={p.name}
          color={p.color}
          muted={p.muted}
          size={size}
          decorative
          className={cn("ring-2 ring-card", i > 0 && (size === "xs" ? "-ml-1.5" : "-ml-2"))}
        />
      ))}
      {extra > 0 ? (
        <span
          aria-hidden
          className={cn(
            avatarVariants({ size }),
            "-ml-2 bg-muted font-semibold text-muted-foreground ring-2 ring-card",
          )}
        >
          +{extra}
        </span>
      ) : null}
    </span>
  );
}
