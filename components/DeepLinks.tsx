"use client";

import { useEffect } from "react";

const SEEN = "pj-lien-ouvert";

/** Lien padelxp.eu/p/… touché dans WhatsApp quand l'app est installée : on ouvre la bonne page dans l'app */
export default function DeepLinks() {
  useEffect(() => {
    let stop: (() => void) | undefined;
    void (async () => {
      const { Capacitor } = await import("@capacitor/core");
      if (!Capacitor.isNativePlatform()) return;
      const { App } = await import("@capacitor/app");

      const go = (raw: string) => {
        let url: URL;
        try {
          url = new URL(raw);
        } catch {
          return;
        }
        const ours = url.protocol === "https:" && (url.hostname === "padelxp.eu" || url.hostname.endsWith(".padelxp.eu"));
        if (!ours || !/^\/(p|home)(\/|$)/.test(url.pathname) || url.pathname === window.location.pathname) return;
        window.location.href = url.pathname + url.search;
      };

      const listener = await App.addListener("appUrlOpen", ({ url }) => go(url));
      stop = () => void listener.remove();

      // App lancée par le lien : à traiter une seule fois, la page se recharge ensuite
      const launch = await App.getLaunchUrl();
      if (launch?.url && sessionStorage.getItem(SEEN) !== launch.url) {
        sessionStorage.setItem(SEEN, launch.url);
        go(launch.url);
      }
    })().catch(() => undefined);
    return () => stop?.();
  }, []);
  return null;
}
