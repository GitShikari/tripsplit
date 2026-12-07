import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "../_components/auth-form";
import { AuthFormSkeleton } from "../_components/auth-form-skeleton";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <Suspense fallback={<AuthFormSkeleton />}>
      <AuthForm mode="login" />
    </Suspense>
  );
}
