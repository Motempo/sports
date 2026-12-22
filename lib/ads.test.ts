import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import {
  AD_PLACEMENTS,
  adSlotsForPage,
  isAdFreePath,
  isSlotAllowedOnPage,
} from "./ad-placements.ts";
import {
  adRegionCookieValue,
  readAdRegionFromCookieString,
  requiresCertifiedCmp,
} from "./ad-consent-region.ts";
import { adTestAttributes, ADSENSE_PUBLISHER_ID } from "./ads-config.ts";
import { isEspnFallbackDisabled } from "./league-data-cascade.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("publisher + ads.txt", () => {
  test("ads.txt is exactly the Motempo DIRECT line", () => {
    assert.equal(
      read("public/ads.txt"),
      "google.com, pub-9887689339143286, DIRECT, f08c47fec0942fa0\n"
    );
  });

  test("publisher id is the Motempo account everywhere", () => {
    assert.equal(ADSENSE_PUBLISHER_ID, "ca-pub-9887689339143286");
    assert.match(read(".env.example"), /^NEXT_PUBLIC_ADSENSE_CLIENT=ca-pub-9887689339143286$/m);
    for (const file of [".env.example", "lib/ads-config.ts", "public/ads.txt"]) {
      assert.ok(!read(file).includes("8086154575408312"), `${file} still has the old id`);
    }
    assert.match(read("app/layout.tsx"), /"google-adsense-account": adsenseClientId/);
  });
});

describe("placement plan", () => {
  const count = (path: string, bp: "mobile" | "desktop") => adSlotsForPage(path, bp).length;

  test("Premier League and La Liga: 2 desktop, 1 mobile", () => {
    for (const path of ["/premier-league", "/la-liga"]) {
      assert.equal(count(path, "desktop"), 2);
      assert.equal(count(path, "mobile"), 1);
      assert.deepEqual(adSlotsForPage(path, "mobile"), ["mid-content"]);
    }
  });

  test("World Cup: at most 2 desktop, 1 mobile", () => {
    assert.ok(count("/world-cup", "desktop") <= 2);
    assert.ok(count("/world-cup", "mobile") <= 1);
  });

  test("no page ever uses the header leaderboard or feed slot", () => {
    for (const page of Object.values(AD_PLACEMENTS)) {
      for (const slot of [...page.mobile, ...page.desktop]) {
        assert.notEqual(slot as string, "header-leaderboard");
        assert.notEqual(slot as string, "feed-native");
      }
    }
    assert.equal(isSlotAllowedOnPage("/la-liga", "header-leaderboard", "desktop"), false);
  });

  test("sidebar is desktop only", () => {
    assert.equal(isSlotAllowedOnPage("/la-liga", "standings-sidebar", "mobile"), false);
    assert.equal(isSlotAllowedOnPage("/la-liga", "standings-sidebar", "desktop"), true);
  });

  test("F1 and ad-free pages get zero units at both breakpoints", () => {
    for (const path of [
      "/formula-1",
      "/formula-1/",
      "/privacy",
      "/terms",
      "/",
      "/some-missing-page",
      "/_not-found",
      null,
    ]) {
      assert.equal(isAdFreePath(path), true, String(path));
      assert.equal(count(path as string, "desktop"), 0, String(path));
      assert.equal(count(path as string, "mobile"), 0, String(path));
    }
  });

  test("trailing slash and query do not change the answer", () => {
    assert.equal(isAdFreePath("/premier-league/"), false);
    assert.equal(isAdFreePath("/premier-league?x=1"), false);
  });
});

describe("F1 and legal pages stay ad-free in source", () => {
  test("no ad component is imported by F1, shell, legal or error pages", () => {
    for (const file of [
      "components/sports/FormulaOnePageContent.tsx",
      "components/sports/SportPageShell.tsx",
      "components/legal/LegalPageShell.tsx",
      "app/formula-1/page.tsx",
      "app/privacy/page.tsx",
      "app/terms/page.tsx",
      "app/error.tsx",
    ]) {
      assert.ok(!/components\/ads\//.test(read(file)), `${file} imports ads`);
    }
  });

  test("ad slots are not used inside bracket, match cards or modals", () => {
    for (const file of [
      "components/bracket/BracketTree.tsx",
      "components/bracket/ScheduleByDay.tsx",
      "components/sports/FeaturedMatchCard.tsx",
    ]) {
      assert.ok(!/AdSlot|components\/ads\//.test(read(file)), `${file} has an ad`);
    }
  });

  test("WatchPlatformLinks is not rendered anywhere", () => {
    for (const file of [
      "components/sports/SportPageShell.tsx",
      "components/sports/PremierLeaguePageContent.tsx",
      "components/sports/LaLigaPageContent.tsx",
      "components/sports/WorldCupPageContent.tsx",
      "components/sports/FeaturedMatchCard.tsx",
      "components/bracket/ScheduleByDay.tsx",
    ]) {
      assert.ok(!read(file).includes("WatchPlatformLinks"), file);
    }
  });

  test("no Auto ads, anchor or vignette configuration", () => {
    const src = read("components/ads/AdProvider.tsx") + read("components/ads/AdSlot.tsx");
    assert.ok(!/enable_page_level_ads|data-ad-format="(autorelaxed|fluid)"|vignette|anchor/i.test(src));
  });
});

describe("data-adtest", () => {
  test("on in test mode, absent otherwise", () => {
    assert.deepEqual(adTestAttributes(true), { "data-adtest": "on" });
    assert.deepEqual(adTestAttributes(false), {});
  });

  test("AdSlot applies it to the ins element", () => {
    assert.match(read("components/ads/AdSlot.tsx"), /\{\.\.\.adTestAttributes\(\)\}/);
  });
});

describe("flags off renders no ad markup", () => {
  test("AdSlot returns null unless the slot is configured and placed", () => {
    // Default test env has no ADS flags: nothing is configured.
    const src = read("components/ads/AdSlot.tsx");
    assert.match(src, /if \(!configured\) return null;/);
    assert.match(src, /isSlotConfigured\(slot\)/);
  });

  test("script loader is only reachable from a mounted AdSlot", () => {
    const provider = read("components/ads/AdProvider.tsx");
    assert.ok(!/useEffect\(\(\) => \{\s*if \(!showAdsenseScript\)/.test(provider));
    assert.match(read("components/ads/AdSlot.tsx"), /ensureAdsenseLoaded\(\)/);
  });
});

describe("consent region", () => {
  test("EEA, UK and CH use the certified CMP; unknown fails closed", () => {
    for (const c of ["DE", "fr", "GB", "CH", "NO", "IS", "LI", "ES"]) {
      assert.equal(requiresCertifiedCmp(c), true, c);
    }
    for (const c of [null, undefined, "", "XX1"]) assert.equal(requiresCertifiedCmp(c), true);
    assert.equal(requiresCertifiedCmp("US"), false);
    assert.equal(adRegionCookieValue("US"), "local");
    assert.equal(adRegionCookieValue("DE"), "cmp");
  });

  test("cookie parsing defaults to cmp", () => {
    assert.equal(readAdRegionFromCookieString(""), "cmp");
    assert.equal(readAdRegionFromCookieString("a=b; motempo-sports-ad-region=local"), "local");
    assert.equal(readAdRegionFromCookieString("motempo-sports-ad-region=cmp"), "cmp");
  });

  test("Consent Mode defaults stay denied", () => {
    const layout = read("app/layout.tsx");
    for (const key of ["ad_storage", "ad_user_data", "ad_personalization", "analytics_storage"]) {
      assert.match(layout, new RegExp(`${key}: 'denied'`));
    }
  });
});

describe("ESPN fallback switch", () => {
  test("defaults on when ads are enabled", () => {
    assert.equal(isEspnFallbackDisabled({ NEXT_PUBLIC_ADS_ENABLED: "true" }), true);
    assert.equal(isEspnFallbackDisabled({}), false);
  });

  test("explicit value wins", () => {
    assert.equal(
      isEspnFallbackDisabled({ NEXT_PUBLIC_ADS_ENABLED: "true", ADS_DISABLE_ESPN_FALLBACK: "false" }),
      false
    );
    assert.equal(isEspnFallbackDisabled({ ADS_DISABLE_ESPN_FALLBACK: "true" }), true);
  });
});

describe("footer attribution", () => {
  test("Football-Data.org credit is present", () => {
    assert.match(read("components/SiteFooter.tsx"), /Football data provided by the/);
    assert.match(read("components/SiteFooter.tsx"), /Football-Data\.org API/);
  });
});
