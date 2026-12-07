/** Absolute invite URL for a join code. Prefers NEXT_PUBLIC_APP_URL (set in production), else the current origin. */
export function inviteUrl(code: string): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  const base = configured || (typeof window !== "undefined" ? window.location.origin : "");
  return `${base}/join/${encodeURIComponent(code)}`;
}
