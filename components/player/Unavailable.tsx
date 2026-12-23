"use client";

import HideSplashScreen from "@/components/HideSplashScreen";
import { Button } from "./ui";
import "./player.css";

/** Le serveur n'a pas pu charger les données : on le dit simplement et on propose de réessayer */
export function Unavailable({ fonts }: { fonts: string }) {
  return (
    <div className={`pj ${fonts}`} data-chrome="#0e52c2">
      <HideSplashScreen />
      <div className="pj-sheet is-court">
        <div className="pj-sheet-body">
          <div className="pj-saved">
            <p>PadelXP ne répond pas pour l&apos;instant.</p>
            <p className="pj-saved-next">Tes matchs et ton niveau sont bien enregistrés. Réessaie dans une minute.</p>
          </div>
        </div>
        <div className="pj-sheet-foot"><Button tone="ball" wide onClick={() => window.location.reload()}>Réessayer</Button></div>
      </div>
    </div>
  );
}
