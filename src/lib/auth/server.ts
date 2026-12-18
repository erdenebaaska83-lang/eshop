import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createNeonAuth } from "@neon/auth/next/server";
import { signInUrl } from "@/lib/auth/next";

export const auth = createNeonAuth({
  baseUrl: process.env.NEON_AUTH_BASE_URL!,
  cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET! },
});

// One session lookup per request, however many components ask. Reads cookies, so render callers inside <Suspense>.
export const getUser = cache(async () => {
  await connection(); // stop prerendering here, before the SDK touches cookies
  const user = (await auth.getSession()).data?.user;
  // `role` comes from Neon Auth's admin plugin ("admin" | "user"); the SDK's user type doesn't declare it yet.
  return user ? (user as typeof user & { role?: string | null }) : null;
});
export type SessionUser = NonNullable<Awaited<ReturnType<typeof getUser>>>;

/**
 * Authorization check for pages, server actions and route handlers. proxy.ts only redirects; it is NOT this layer.
 * `next` sends the shopper back after signing in (validated: same-site paths only).
 */
export async function requireUser(next?: string) {
  const user = await getUser();
  if (!user) redirect(signInUrl(next));
  return user;
}

/** Non-admins get a 404 rather than a hint that the admin area exists. */
export async function requireAdmin() {
  const user = await requireUser("/admin");
  if (user.role !== "admin") notFound();
  return user;
}

export const isAdmin = (user: SessionUser | null) => user?.role === "admin";
