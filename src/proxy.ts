import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth/server";
import { safeNext } from "@/lib/auth/next";

// Redirects signed-out visitors only. Pages re-check with requireUser()/requireAdmin(); this is not the authorization layer.
// It also finishes Google sign-in (exchanges the OAuth verifier), so it runs on any page Google returns to with one.
const LOGIN = "/auth/sign-in";
const authMiddleware = auth.middleware({ loginUrl: LOGIN });

export default async function proxy(request: NextRequest) {
  const res = await authMiddleware(request);
  // The SDK's redirect drops where the shopper was going; add ?next= (same-site paths only) so sign-in returns there.
  const location = res.headers.get("location");
  if (location && res.status >= 300 && res.status < 400) {
    const url = new URL(location, request.url);
    const next = safeNext(request.nextUrl.pathname + request.nextUrl.search);
    if (url.pathname === LOGIN && !url.searchParams.has("next") && next) {
      url.searchParams.set("next", next);
      res.headers.set("location", url.toString());
    }
  }
  return res;
}

export const config = {
  matcher: [
    "/account/:path*",
    "/wishlist",
    "/checkout/:path*",
    "/admin/:path*",
    { source: "/((?!api|_next).*)", has: [{ type: "query", key: "neon_auth_session_verifier" }] },
  ],
};
