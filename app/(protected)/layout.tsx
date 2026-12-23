import { ArrowLeft } from "lucide-react";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import HideSplashScreen from "@/components/HideSplashScreen";
import PlayerSafeAreaColor from "@/components/PlayerSafeAreaColor";
import ToastContainer from "@/components/ui/Toast";
import { extractSubdomain } from "@/lib/club-branding";

/**
 * Cadre des pages gérées par les clubs (réservation, tournois, contact).
 * Le reste de l'app joueur vit dans app/(joueur) ; les anciennes pages y sont redirigées depuis next.config.ts.
 */
export default async function ClubPagesLayout({ children }: { children: ReactNode }) {
  const head = await headers();
  const subdomain = head.get("x-club-subdomain") || extractSubdomain(head.get("host") || "");
  return (
    <>
      <PlayerSafeAreaColor />
      <HideSplashScreen />
      <script dangerouslySetInnerHTML={{ __html: `document.documentElement.classList.add('player-page');` }} />
      <div className="relative min-h-screen overflow-hidden" style={{ minHeight: "100vh", backgroundColor: "rgb(var(--theme-player-page))" }} data-club-subdomain={subdomain || ""}>
        <a href="/home" className="absolute left-4 z-[100] flex min-h-11 items-center gap-2 text-base font-semibold" style={{ top: "calc(var(--sat, 0px) + 0.75rem)", color: "rgb(var(--theme-text))" }}>
          <ArrowLeft className="h-5 w-5" /> Mes matchs
        </a>
        <div className="relative z-10 min-h-screen app-content-padding pb-24">{children}</div>
        <ToastContainer />
      </div>
    </>
  );
}
