import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "../_components/auth-form";
import { AuthFormSkeleton } from "../_components/auth-form-skeleton";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <Suspense fallback={<AuthFormSkeleton />}>
      <AuthForm mode="signup" />
    </Suspense>
  );
}
