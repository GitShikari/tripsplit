"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { mutate } from "swr";
import { toast } from "sonner";
import { loginSchema, signupSchema, type AuthResponse } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { applyFieldErrors, errorMessage, zodFieldErrors, type FieldErrors } from "@/lib/client/errors";
import { keys, useMe } from "@/lib/client/hooks";
import { ApiClientError } from "@/lib/client/http";
import { safeRedirectPath } from "@/lib/utils";

export type AuthMode = "login" | "signup";

/** Field state, contract validation, submit, server-error mapping and post-auth redirect for the auth form. */
export function useAuthForm(mode: AuthMode) {
  const router = useRouter();
  const params = useSearchParams();
  const rawNext = params.get("next");
  const next = safeRedirectPath(rawNext);
  const { user } = useMe();

  const [values, setValues] = React.useState({ username: "", password: "", displayName: "" });
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [redirecting, setRedirecting] = React.useState(false);
  const formErrorRef = React.useRef<HTMLDivElement>(null);

  // Already signed in: go where they were heading.
  React.useEffect(() => {
    if (user && !pending) {
      setRedirecting(true);
      router.replace(next);
    }
  }, [user, pending, next, router]);

  const set = (field: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setValues((v) => ({ ...v, [field]: e.target.value }));
    if (errors[field]) {
      setErrors((prev) => {
        const rest = { ...prev };
        delete rest[field];
        return rest;
      });
    }
  };

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    // Validate with the contract schemas, then call the matching endpoint.
    let submit: (() => Promise<AuthResponse>) | null = null;
    let fieldErrors: FieldErrors | null = null;
    if (mode === "login") {
      const parsed = loginSchema.safeParse({ username: values.username, password: values.password });
      if (parsed.success) submit = () => api.login(parsed.data);
      else {
        fieldErrors = zodFieldErrors(parsed.error);
        if (fieldErrors.username) fieldErrors.username = "Enter your username (letters, numbers, _ or .)";
        if (fieldErrors.password) fieldErrors.password = "Enter your password";
      }
    } else {
      const parsed = signupSchema.safeParse(values);
      if (parsed.success) submit = () => api.signup(parsed.data);
      else {
        fieldErrors = zodFieldErrors(parsed.error);
      }
    }
    if (fieldErrors || !submit) {
      setErrors(fieldErrors ?? {});
      const first = Object.keys(fieldErrors ?? {})[0];
      if (first) document.getElementById(`auth-${first}`)?.focus();
      return;
    }

    setPending(true);
    try {
      const res = await submit();
      await mutate(keys.me, res.user, { revalidate: false });
      toast.success(mode === "login" ? `Welcome back, ${res.user.displayName}` : `Welcome, ${res.user.displayName}!`);
      setRedirecting(true);
      router.replace(next);
    } catch (err) {
      setPending(false);
      const applied = applyFieldErrors(err, (f, m) => setErrors((p) => ({ ...p, [f]: m })));
      if (applied) return;
      if (err instanceof ApiClientError && err.code === "CONFLICT" && mode === "signup") {
        setErrors((p) => ({ ...p, username: err.message || "That username is taken. Try another." }));
        document.getElementById("auth-username")?.focus();
        return;
      }
      const msg =
        err instanceof ApiClientError && err.status === 401
          ? "That username and password don't match. Check them and try again."
          : errorMessage(err);
      setFormError(msg);
      requestAnimationFrame(() => formErrorRef.current?.focus());
    }
  };

  return { user, rawNext, next, values, errors, formError, formErrorRef, pending, redirecting, set, onSubmit };
}
