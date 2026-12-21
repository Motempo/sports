"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  type AdConsentLevel,
  hasAdConsent,
  readAdConsent,
  writeAdConsent,
} from "@/lib/ad-consent";
import { isAdFreePath } from "@/lib/ad-placements";
import { readAdRegionFromCookieString } from "@/lib/ad-consent-region";
import {
  adsEnabled,
  adsPlacementsLive,
  adProvider,
  adsenseClientId,
  isAdsStackConfigured,
  nitroSiteId,
} from "@/lib/ads-config";

interface AdConsentContextValue {
  consent: AdConsentLevel | null;
  adsAllowed: boolean;
  /**
   * "cmp": EEA/UK/CH (or unknown) — the Google-certified consent message is the
   * only consent mechanism. "local": the banner below grants or denies ad consent.
   */
  consentRegion: "cmp" | "local";
  /** Loads adsbygoogle.js. Called by a mounted, allowed AdSlot only. */
  ensureAdsenseLoaded: () => void;
  acceptAll: () => void;
  acceptEssentialOnly: () => void;
}

const AdConsentContext = createContext<AdConsentContextValue | null>(null);

function pushConsentUpdate(granted: boolean): void {
  const w = window as Window & { dataLayer?: unknown[] };
  w.dataLayer = w.dataLayer ?? [];
  w.dataLayer.push([
    "consent",
    "update",
    {
      ad_storage: granted ? "granted" : "denied",
      ad_user_data: granted ? "granted" : "denied",
      ad_personalization: granted ? "granted" : "denied",
      analytics_storage: granted ? "denied" : "denied",
    },
  ]);
}

const ADSENSE_LOADER_ATTR = "data-motempo-adsense";

/**
 * Insert adsbygoogle.js only when a placement is on screen and ads are allowed
 * (flags on; local acceptance outside EEA/UK/CH, certified CMP inside them).
 */
function loadAdsense(clientId: string, grantLocally: boolean): void {
  if (document.querySelector(`script[${ADSENSE_LOADER_ATTR}]`)) return;

  // Only the local banner (non-CMP regions) may grant. In EEA/UK/CH the
  // Google-certified message updates Consent Mode itself; defaults stay denied.
  if (grantLocally) {
    const w = window as Window & {
      dataLayer?: unknown[];
      gtag?: (...args: unknown[]) => void;
    };
    w.dataLayer = w.dataLayer ?? [];
    const granted = {
      ad_storage: "granted",
      ad_user_data: "granted",
      ad_personalization: "granted",
      analytics_storage: "denied",
    };
    if (typeof w.gtag === "function") {
      w.gtag("consent", "update", granted);
    } else {
      w.dataLayer.push(["consent", "update", granted]);
    }
  }

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${clientId}`;
  script.crossOrigin = "anonymous";
  script.setAttribute(ADSENSE_LOADER_ATTR, "true");
  document.head.appendChild(script);
}

export function AdProvider({ children }: { children: ReactNode }) {
  const [consent, setConsent] = useState<AdConsentLevel | null>(null);
  const [hydrated, setHydrated] = useState(false);
  // Fail closed until the cookie is read: treat as CMP region.
  const [consentRegion, setConsentRegion] = useState<"cmp" | "local">("cmp");

  useEffect(() => {
    setConsent(readAdConsent());
    setConsentRegion(readAdRegionFromCookieString(document.cookie));
    setHydrated(true);
  }, []);

  const acceptAll = useCallback(() => {
    if (consentRegion === "cmp") {
      // The banner must not grant ad consent here; it only dismisses the notice.
      writeAdConsent("essential");
      setConsent("essential");
      return;
    }
    writeAdConsent("all");
    setConsent("all");
    pushConsentUpdate(true);
  }, [consentRegion]);

  const acceptEssentialOnly = useCallback(() => {
    writeAdConsent("essential");
    setConsent("essential");
    if (consentRegion === "local") pushConsentUpdate(false);
  }, [consentRegion]);

  const adsAllowed =
    hydrated &&
    adsPlacementsLive &&
    adsEnabled &&
    isAdsStackConfigured() &&
    (consentRegion === "cmp" || consent === "all");

  const ensureAdsenseLoaded = useCallback(() => {
    if (!adsAllowed || adProvider !== "adsense" || !adsenseClientId) return;
    loadAdsense(adsenseClientId, consentRegion === "local");
  }, [adsAllowed, consentRegion]);

  const value = useMemo(
    () => ({
      consent,
      adsAllowed,
      consentRegion,
      ensureAdsenseLoaded,
      acceptAll,
      acceptEssentialOnly,
    }),
    [acceptAll, acceptEssentialOnly, adsAllowed, consent, consentRegion, ensureAdsenseLoaded]
  );

  const pathname = usePathname();
  const showNitroScript = !isAdFreePath(pathname) && adsAllowed && adProvider === "nitro" && nitroSiteId;

  return (
    <AdConsentContext.Provider value={value}>
      {hydrated && consentRegion === "local" && consent === "all" && adsPlacementsLive && isAdsStackConfigured() && (
        <Script id="google-consent-granted" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('consent', 'update', {
              ad_storage: 'granted',
              ad_user_data: 'granted',
              ad_personalization: 'granted',
              analytics_storage: 'denied'
            });
          `}
        </Script>
      )}
      {showNitroScript && (
        <Script
          id="nitro-loader"
          src={`https://s.nitropay.com/ads-${nitroSiteId}.js`}
          strategy="afterInteractive"
        />
      )}
      {children}
    </AdConsentContext.Provider>
  );
}

export function useAdConsent(): AdConsentContextValue {
  const ctx = useContext(AdConsentContext);
  if (!ctx) {
    return {
      consent: typeof window !== "undefined" ? readAdConsent() : null,
      adsAllowed:
        typeof window !== "undefined" &&
        hasAdConsent() &&
        adsPlacementsLive &&
        adsEnabled,
      consentRegion: "cmp" as const,
      ensureAdsenseLoaded: () => {},
      acceptAll: () => writeAdConsent("essential"),
      acceptEssentialOnly: () => writeAdConsent("essential"),
    };
  }
  return ctx;
}
