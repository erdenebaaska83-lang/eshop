/**
 * `?next=` is honoured only when it is a path on this site: "/x" yes; "//host", "/\host", "https://…" no.
 * Shared by the server (requireUser) and the client (auth forms).
 */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || next.length > 512) return null;
  if (!/^\/(?![/\\])/.test(next)) return null;
  if (/[\u0000-\u001f\u007f]/.test(next)) return null; // control chars (tab/newline tricks)
  return next;
}

export const signInUrl = (next?: string | null) => {
  const safe = safeNext(next);
  return safe ? `/auth/sign-in?next=${encodeURIComponent(safe)}` : "/auth/sign-in";
};
