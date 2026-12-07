"use client";

import * as React from "react";
import { toast } from "sonner";
import { FlaskConical, LogOut, Monitor, Moon, Sun } from "lucide-react";
import { displayNameSchema, upiIdSchema } from "@/lib/contracts";
import { api, type UpdateProfileBody } from "@/lib/client/api";
import { applyFieldErrors, toastError, type FieldErrors } from "@/lib/client/errors";
import { useMe } from "@/lib/client/hooks";
import { useCurrentUser } from "@/components/layout/app-shell";
import { PageContainer } from "@/components/layout/page-container";
import { useTheme, type ThemePreference } from "@/components/layout/theme-provider";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedControl } from "@/components/ui/segmented-control";

export function ProfileView() {
  return (
    <PageContainer size="narrow" className="flex flex-col gap-6">
      <PageHeader back={{ href: "/trips", label: "Your trips" }} title="Profile" description="How you appear to friends on your trips." />
      <ProfileForm />
      <AppearanceCard />
      <AccountCard />
    </PageContainer>
  );
}

function ProfileForm() {
  const user = useCurrentUser();
  const { mutate: mutateMe } = useMe();
  const [displayName, setDisplayName] = React.useState(user.displayName);
  const [upiId, setUpiId] = React.useState(user.upiId ?? "");
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [pending, setPending] = React.useState(false);

  const dirty = displayName.trim() !== user.displayName || upiId.trim() !== (user.upiId ?? "");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: FieldErrors = {};
    const name = displayNameSchema.safeParse(displayName);
    if (!name.success) next.displayName = displayName.trim() ? name.error.issues[0]?.message ?? "Check your name" : "Enter the name your friends know you by";
    const trimmedUpi = upiId.trim();
    if (trimmedUpi) {
      const upi = upiIdSchema.safeParse(trimmedUpi);
      if (!upi.success) next.upiId = "That doesn't look like a UPI ID. It looks like name@bank";
    }
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }
    const body: UpdateProfileBody = { displayName: displayName.trim(), upiId: trimmedUpi ? trimmedUpi : null };
    setPending(true);
    try {
      const res = await api.updateMe(body);
      await mutateMe(res.user, { revalidate: false });
      setDisplayName(res.user.displayName);
      setUpiId(res.user.upiId ?? "");
      toast.success("Profile saved");
    } catch (err) {
      const applied = applyFieldErrors(err, (f, m) => setErrors((p) => ({ ...p, [f]: m })));
      if (!applied) toastError(err, "Couldn't save your profile");
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <Card className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex items-center gap-4">
          <Avatar name={displayName.trim() || user.displayName} color={user.avatarColor} size="xl" decorative />
          <div className="min-w-0">
            <p className="truncate text-lg font-bold">{user.displayName}</p>
            <p className="truncate text-sm text-muted-foreground">@{user.username}</p>
            {user.isDemo ? (
              <Badge variant="accent" size="sm" className="mt-1.5">
                <FlaskConical aria-hidden />
                Demo account
              </Badge>
            ) : null}
          </div>
        </div>

        <Field label="Display name" required error={errors.displayName}>
          <Input
            value={displayName}
            maxLength={40}
            autoComplete="name"
            onChange={(e) => {
              setDisplayName(e.target.value);
              setErrors((p) => ({ ...p, displayName: "" }));
            }}
          />
        </Field>

        <Field label="Username" hint="Your username is how friends find you and can't be changed.">
          <Input value={user.username} readOnly disabled leading="@" />
        </Field>

        <Field
          label="UPI ID (optional)"
          error={errors.upiId}
          hint="When friends settle up with you, this gives them a one-tap UPI payment link with the amount filled in."
        >
          <Input
            value={upiId}
            placeholder="name@bank"
            inputMode="email"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            onChange={(e) => {
              setUpiId(e.target.value);
              setErrors((p) => ({ ...p, upiId: "" }));
            }}
          />
        </Field>

        <div className="flex justify-end">
          <Button type="submit" loading={pending} disabled={!dirty}>
            Save profile
          </Button>
        </div>
      </Card>
    </form>
  );
}

function AppearanceCard() {
  const { theme, setTheme } = useTheme();
  return (
    <Card className="flex flex-col gap-3 p-5 sm:p-6">
      <h2 className="text-lg font-bold">Appearance</h2>
      <p className="text-sm text-muted-foreground">Choose light or dark, or follow your device.</p>
      <SegmentedControl<ThemePreference>
        aria-label="Theme"
        block
        value={theme}
        onValueChange={setTheme}
        options={[
          { value: "light", label: "Light", icon: <Sun aria-hidden className="size-4" /> },
          { value: "dark", label: "Dark", icon: <Moon aria-hidden className="size-4" /> },
          { value: "system", label: "System", icon: <Monitor aria-hidden className="size-4" /> },
        ]}
      />
    </Card>
  );
}

function AccountCard() {
  const [pending, setPending] = React.useState(false);
  const logout = async () => {
    setPending(true);
    try {
      await api.logout();
      // Full navigation drops every cached trip in one go.
      window.location.assign("/");
    } catch (e) {
      toastError(e, "Couldn't log out");
      setPending(false);
    }
  };
  return (
    <Card className="flex flex-col gap-3 p-5 sm:p-6">
      <h2 className="text-lg font-bold">Account</h2>
      <p className="text-sm text-muted-foreground">Log out on this device. Your trips stay as they are.</p>
      <div>
        <Button variant="outline" onClick={logout} loading={pending}>
          {pending ? null : <LogOut aria-hidden />}
          Log out
        </Button>
      </div>
    </Card>
  );
}
