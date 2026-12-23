"use client";

import HideSplashScreen from "@/components/HideSplashScreen";
import { Button } from "./ui";
import "./player.css";

/** Quand quelque chose ne va pas : une phrase claire et un bouton, jamais une page blanche */
export function Unavailable({ fonts = "", title = "PadelXP ne répond pas pour l'instant." }: { fonts?: string; title?: string }) {
  return (
    <div className={`pj ${fonts}`} data-chrome="#0e52c2">
      <HideSplashScreen />
      <div className="pj-sheet is-court">
        <div className="pj-sheet-body">
          <div className="pj-saved">
            <p>{title}</p>
            <p className="pj-saved-next">Tes matchs et ton niveau sont bien enregistrés. Réessaie dans une minute.</p>
          </div>
        </div>
        <div className="pj-sheet-foot"><Button tone="ball" wide onClick={() => window.location.reload()}>Réessayer</Button></div>
      </div>
    </div>
  );
}
