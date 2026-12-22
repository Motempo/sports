"use client";

import { AdSlot } from "@/components/ads/AdSlot";

/** Responsive banner between News/Fun Facts and the main table or bracket. */
export function PremierLeagueMidAd() {
  return <AdSlot slot="mid-content" className="border-b border-border py-4 sm:py-5" />;
}

/**
 * 300x600 unit beside the table column, desktop (>=1024px) only. It may stay in
 * view within its own column but never floats over content.
 */
export function PremierLeagueStandingsAd() {
  return (
    <AdSlot
      slot="standings-sidebar"
      layout="sidebar"
      className="lg:sticky lg:top-20 lg:self-start"
    />
  );
}
