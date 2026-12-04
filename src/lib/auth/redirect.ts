// Post-auth redirect targets come from the URL (?next=...), so they are
// untrusted. Only same-site paths are allowed: no scheme, no protocol-relative
// "//evil.com", no backslash tricks. Anything else falls back.

export function safeNext(raw: unknown, fallback = "/"): string {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 512) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return fallback;
  if (/[\u0000-\u001f]/.test(raw)) return fallback;
  return raw;
}
