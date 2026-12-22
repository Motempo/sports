/**
 * Regions where a Google-certified CMP (AdSense Privacy & messaging) must be
 * the consent mechanism: EEA, UK and Switzerland.
 *
 * middleware.ts copies Vercel's `x-vercel-ip-country` into a cookie so the
 * client can pick the flow without making every page dynamic. A missing or
 * unknown country is treated as regulated (fail closed).
 */
export const AD_REGION_COOKIE = "motempo-sports-ad-region";

const CMP_COUNTRIES = new Set([
  // EU
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU",
  "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
  // EEA (non-EU), UK, Switzerland
  "IS", "LI", "NO", "GB", "CH",
]);

export function requiresCertifiedCmp(country: string | null | undefined): boolean {
  const code = country?.trim().toUpperCase();
  if (!code || !/^[A-Z]{2}$/.test(code)) return true;
  return CMP_COUNTRIES.has(code);
}

/** Cookie value: "cmp" for regulated/unknown, "local" otherwise. */
export function adRegionCookieValue(country: string | null | undefined): "cmp" | "local" {
  return requiresCertifiedCmp(country) ? "cmp" : "local";
}

export function readAdRegionFromCookieString(cookies: string): "cmp" | "local" {
  const match = cookies.match(new RegExp(`(?:^|;\\s*)${AD_REGION_COOKIE}=([^;]*)`));
  return match?.[1] === "local" ? "local" : "cmp";
}
