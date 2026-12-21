// Private photo caches must never carry over to a different login session.
// Only an opaque key goes into React Query keys/devtools, never the bearer token.
let current: { token: string; key: string } | null = null;
export function photoSession(token: string | null) {
  if (!token) { current = null; return null; }
  if (current?.token !== token) current = { token, key: crypto.randomUUID() };
  return current;
}
