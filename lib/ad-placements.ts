/**
 * Approved ad placement plan (Dec 20 2026, "fewer ads").
 *
 * Pure data + helpers so the rules are unit-testable and shared by the
 * components. Ads are an allow-list: any path not listed here is ad-free
 * (home redirect, /formula-1, /privacy, /terms, error and not-found pages).
 * No Auto ads, anchor/sticky ads, vignettes/interstitials or in-article video.
 */

export type PlacementSlotId = "mid-content" | "standings-sidebar";

export type AdBreakpoint = "mobile" | "desktop";

/** Sidebar units only exist from this viewport width (Tailwind `lg`). */
export const AD_DESKTOP_MIN_WIDTH_PX = 1024;

export interface PagePlacements {
  mobile: readonly PlacementSlotId[];
  desktop: readonly PlacementSlotId[];
}

/**
 * The header leaderboard is intentionally absent: nothing on the first screen.
 * Formula 1 is intentionally absent: Jolpica / OpenF1 data is non-commercial only.
 */
export const AD_PLACEMENTS: Readonly<Record<string, PagePlacements>> = {
  "/premier-league": {
    mobile: ["mid-content"],
    desktop: ["mid-content", "standings-sidebar"],
  },
  "/la-liga": {
    mobile: ["mid-content"],
    desktop: ["mid-content", "standings-sidebar"],
  },
  // Placed around the bracket (above it and beside group standings), never inside it.
  "/world-cup": {
    mobile: ["mid-content"],
    desktop: ["mid-content", "standings-sidebar"],
  },
};

export function normalizeAdPath(pathname: string | null | undefined): string {
  const path = (pathname ?? "").split(/[?#]/)[0] ?? "";
  const trimmed = path.length > 1 ? path.replace(/\/+$/, "") : path;
  return trimmed || "/";
}

export function isAdFreePath(pathname: string | null | undefined): boolean {
  return !(normalizeAdPath(pathname) in AD_PLACEMENTS);
}

export function adSlotsForPage(
  pathname: string | null | undefined,
  breakpoint: AdBreakpoint
): readonly PlacementSlotId[] {
  const page = AD_PLACEMENTS[normalizeAdPath(pathname)];
  return page ? page[breakpoint] : [];
}

export function isSlotAllowedOnPage(
  pathname: string | null | undefined,
  slot: string,
  breakpoint: AdBreakpoint
): boolean {
  return (adSlotsForPage(pathname, breakpoint) as readonly string[]).includes(slot);
}
