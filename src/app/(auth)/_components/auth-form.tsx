"use client";

import Link from "next/link";
import { CircleAlert } from "lucide-react";
import { DemoButton } from "@/components/layout/demo-button";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Spinner } from "@/components/ui/spinner";
import { useAuthForm, type AuthMode } from "./use-auth-form";

const COPY = {
  login: {
    title: "Welcome back",
    subtitle: "Log in to see your trips and balances.",
    submit: "Log in",
    pending: "Logging in…",
    switchText: "New to TripSplit?",
    switchLink: "Create an account",
    switchHref: "/signup",
  },
  signup: {
    title: "Create your account",
    subtitle: "Start a trip, invite your group, split costs fairly.",
    submit: "Create account",
    pending: "Creating account…",
    switchText: "Already have an account?",
    switchLink: "Log in",
    switchHref: "/login",
  },
} as const;

export function AuthForm({ mode }: { mode: AuthMode }) {
  const { user, rawNext, next, values, errors, formError, formErrorRef, pending, redirecting, set, onSubmit } =
    useAuthForm(mode);
  const copy = COPY[mode];

  if (redirecting || user) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-muted-foreground">
        <Spinner className="size-6" />
        <p className="text-sm">Opening your trips…</p>
      </div>
    );
  }

  const fromInvite = rawNext?.startsWith("/join/");

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-extrabold tracking-tight">{copy.title}</h1>
        <p className="text-muted-foreground">
          {fromInvite ? "Log in or create an account to join your group's trip." : copy.subtitle}
        </p>
      </div>

      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        {formError ? (
          <div
            ref={formErrorRef}
            tabIndex={-1}
            role="alert"
            className="flex items-start gap-2.5 rounded-md border border-danger/30 bg-danger/10 px-3.5 py-3 text-sm font-medium text-danger focus:outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
          >
            <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            {formError}
          </div>
        ) : null}

        {mode === "signup" ? (
          <Field
            id="auth-displayName"
            label="Your name"
            hint="The name your group sees on expenses and balances."
            error={errors.displayName}
            required
          >
            <Input
              name="displayName"
              autoComplete="name"
              placeholder="e.g. Riya Sharma"
              value={values.displayName}
              onChange={set("displayName")}
              maxLength={40}
            />
          </Field>
        ) : null}

        <Field
          id="auth-username"
          label="Username"
          hint={mode === "signup" ? "3–24 characters: letters, numbers, _ or ." : undefined}
          error={errors.username}
          required
        >
          <Input
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder={mode === "signup" ? "e.g. riya_s" : undefined}
            value={values.username}
            onChange={set("username")}
            maxLength={24}
          />
        </Field>

        <Field
          id="auth-password"
          label="Password"
          hint={mode === "signup" ? "At least 8 characters." : undefined}
          error={errors.password}
          required
        >
          <PasswordInput
            name="password"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            value={values.password}
            onChange={set("password")}
            maxLength={128}
          />
        </Field>

        <Button type="submit" size="lg" block loading={pending} className="mt-1">
          {pending ? copy.pending : copy.submit}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        {copy.switchText}{" "}
        <Link
          href={rawNext ? `${copy.switchHref}?next=${encodeURIComponent(next)}` : copy.switchHref}
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          {copy.switchLink}
        </Link>
      </p>

      <div className="flex items-center gap-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        or
        <span className="h-px flex-1 bg-border" />
      </div>

      <div className="flex flex-col items-center gap-2">
        <DemoButton variant="outline" block size="lg">
          Try the demo instead
        </DemoButton>
        <p className="text-center text-xs text-muted-foreground">
          Opens a private sample trip. No account needed.
        </p>
      </div>
    </div>
  );
}
