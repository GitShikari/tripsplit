import { NextResponse, type NextRequest } from "next/server";

/**
 * Cheap edge gate for signed-in areas: if there's no session cookie at all,
 * send the visitor to /login with a `next` back to where they were going.
 * Presence check only — the API verifies the token on every request.
 */
export function middleware(req: NextRequest) {
  if (req.cookies.has("ts_session")) return NextResponse.next();
  const { pathname, search } = req.nextUrl;
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // `/join/**` stays public so invite links can show a preview before login.
  matcher: ["/trips", "/trips/:path*", "/profile", "/profile/:path*"],
};
