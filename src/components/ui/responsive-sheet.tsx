"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { cn } from "@/lib/utils";
import { CloseButton, DialogOverlay } from "./dialog";

/**
 * Bottom sheet on phones, centred dialog from `md` up. One component, pure CSS
 * breakpoints, Radix Dialog underneath (focus trap, Esc, scroll lock, focus return).
 *
 *   <ResponsiveSheet open={open} onOpenChange={setOpen}>
 *     <ResponsiveSheetContent
 *       title="Add expense"
 *       onSubmit={handleSubmit}               // body + footer become a <form>
 *       footer={<Button type="submit" loading={pending} block>Save expense</Button>}
 *     >
 *       …fields…
 *     </ResponsiveSheetContent>
 *   </ResponsiveSheet>
 */
export const ResponsiveSheet = DialogPrimitive.Root;
export const ResponsiveSheetTrigger = DialogPrimitive.Trigger;
export const ResponsiveSheetClose = DialogPrimitive.Close;

const sizeClasses = {
  sm: "md:max-w-md",
  md: "md:max-w-lg",
  lg: "md:max-w-2xl",
} as const;

const DISMISS_DISTANCE = 110;
const DISMISS_VELOCITY = 0.6; // px per ms

export interface ResponsiveSheetContentProps
  extends Omit<React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>, "title" | "onSubmit"> {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Action row pinned to the bottom (never scrolls away). Primary action last. */
  footer?: React.ReactNode;
  /** When given, body + footer are wrapped in a <form>, so a `type="submit"` footer button submits it. */
  onSubmit?: React.FormEventHandler<HTMLFormElement>;
  /** Desktop max width. */
  size?: keyof typeof sizeClasses;
  /** Element to focus on open (e.g. the amount input). Defaults to the sheet itself, so the title is announced. */
  initialFocusRef?: React.RefObject<HTMLElement>;
  /** Extra element on the header row, left of the close button. */
  headerAside?: React.ReactNode;
  bodyClassName?: string;
}

export const ResponsiveSheetContent = React.forwardRef<HTMLDivElement, ResponsiveSheetContentProps>(
  (
    {
      title,
      description,
      footer,
      onSubmit,
      size = "md",
      initialFocusRef,
      headerAside,
      className,
      bodyClassName,
      children,
      onOpenAutoFocus,
      ...props
    },
    forwardedRef,
  ) => {
    const contentRef = React.useRef<HTMLDivElement | null>(null);
    const closeRef = React.useRef<HTMLButtonElement | null>(null);
    const drag = React.useRef<{ startY: number; startT: number; dy: number } | null>(null);

    const setRefs = (node: HTMLDivElement | null) => {
      contentRef.current = node;
      if (typeof forwardedRef === "function") forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
    };

    // Swipe-down-to-dismiss on the grab handle / header (mobile only).
    const onPointerDown = (e: React.PointerEvent) => {
      if (e.pointerType === "mouse" || window.matchMedia("(min-width: 768px)").matches) return;
      if ((e.target as HTMLElement).closest("button, a, input, textarea, select")) return;
      drag.current = { startY: e.clientY, startT: e.timeStamp, dy: 0 };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: React.PointerEvent) => {
      const d = drag.current;
      const el = contentRef.current;
      if (!d || !el) return;
      d.dy = Math.max(0, e.clientY - d.startY);
      el.style.transition = "none";
      el.style.transform = `translateY(${d.dy}px)`;
      el.style.setProperty("--sheet-drag", `${d.dy}px`);
    };
    const onPointerUp = (e: React.PointerEvent) => {
      const d = drag.current;
      const el = contentRef.current;
      drag.current = null;
      if (!d || !el) return;
      const velocity = d.dy / Math.max(1, e.timeStamp - d.startT);
      if (d.dy > DISMISS_DISTANCE || (d.dy > 24 && velocity > DISMISS_VELOCITY)) {
        closeRef.current?.click();
      } else {
        el.style.transition = "transform 200ms cubic-bezier(0.32, 0.72, 0, 1)";
        el.style.transform = "";
        el.style.removeProperty("--sheet-drag");
      }
    };

    const sections = (
      <>
        <div
          className={cn(
            "min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 pt-1 md:px-6",
            !footer && "pb-[max(1.25rem,env(safe-area-inset-bottom))] md:pb-6",
            bodyClassName,
          )}
        >
          {children}
        </div>
        {footer ? (
          <div
            className={cn(
              "flex shrink-0 flex-col-reverse gap-2 border-t bg-card px-5 pt-3",
              "pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end md:px-6 md:pb-4",
              "[&>*]:w-full sm:[&>*]:w-auto",
            )}
          >
            {footer}
          </div>
        ) : null}
      </>
    );

    return (
      <DialogPrimitive.Portal>
        <DialogOverlay className="items-end justify-center md:items-center md:p-6">
          <DialogPrimitive.Content
            ref={setRefs}
            tabIndex={-1}
            onOpenAutoFocus={(e) => {
              onOpenAutoFocus?.(e);
              if (e.defaultPrevented) return;
              e.preventDefault();
              (initialFocusRef?.current ?? contentRef.current)?.focus({ preventScroll: true });
            }}
            className={cn(
              "relative flex w-full flex-col overflow-hidden border bg-card text-card-foreground shadow-float focus:outline-none focus-visible:ring-0 focus-visible:ring-offset-0",
              // phone: bottom sheet
              "max-h-[calc(100dvh-env(safe-area-inset-top)-1rem)] rounded-t-2xl border-b-0",
              "data-[state=open]:animate-sheet-up data-[state=closed]:animate-sheet-down",
              // md+: centred dialog
              "md:max-h-[min(88dvh,56rem)] md:rounded-xl md:border-b",
              "md:data-[state=open]:animate-in md:data-[state=open]:fade-in-0 md:data-[state=open]:zoom-in-95 md:data-[state=open]:duration-200",
              "md:data-[state=closed]:animate-out md:data-[state=closed]:fade-out-0 md:data-[state=closed]:zoom-out-95 md:data-[state=closed]:duration-150",
              sizeClasses[size],
              className,
            )}
            {...props}
          >
            <div
              className="shrink-0 touch-none select-none md:touch-auto md:select-auto"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              <div aria-hidden className="flex justify-center pb-1 pt-2.5 md:hidden">
                <span className="h-1.5 w-10 rounded-full bg-border" />
              </div>
              <div className="flex items-start gap-3 px-5 pb-3 pt-1 md:px-6 md:pt-5">
                <div className="min-w-0 flex-1 pt-1.5">
                  <DialogPrimitive.Title className="text-lg font-bold leading-snug tracking-tight">
                    {title}
                  </DialogPrimitive.Title>
                  {description ? (
                    <DialogPrimitive.Description className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      {description}
                    </DialogPrimitive.Description>
                  ) : null}
                </div>
                {headerAside}
                <CloseButton className="-mr-2" />
              </div>
            </div>

            {onSubmit ? (
              <form className="flex min-h-0 flex-1 flex-col" onSubmit={onSubmit} noValidate>
                {sections}
              </form>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col">{sections}</div>
            )}

            <DialogPrimitive.Close ref={closeRef} className="hidden" tabIndex={-1} aria-hidden />
          </DialogPrimitive.Content>
        </DialogOverlay>
      </DialogPrimitive.Portal>
    );
  },
);
ResponsiveSheetContent.displayName = "ResponsiveSheetContent";
