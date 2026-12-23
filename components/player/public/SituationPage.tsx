"use client";

import { useState } from "react";
import { isCorrect, type Situation } from "@/lib/player/situations";
import { whatsappUrl } from "@/lib/player/rules";
import { shareUrl } from "../api";
import { SituationPlayer } from "../SituationPlayer";
import { GetApp, PublicShell } from "./PublicShell";

/** La situation du jour, jouable par n'importe qui depuis un lien */
export function SituationPage({ situation, number, account, fonts }: { situation: Situation; number: number; account: boolean; fonts: string }) {
  const [choice, setChoice] = useState<number | null>(null);
  const [link, setLink] = useState("");
  const answer = (c: number) => {
    setChoice(c);
    setLink(whatsappUrl(`${situation.title} : tu fais quoi ? ${isCorrect(c) ? "J'ai trouvé du premier coup" : "Je me suis fait avoir"}, à toi : ${shareUrl(`/p/situation/${number}`)}`));
  };
  return (
    <PublicShell fonts={fonts} eyebrow={`Padel, situation du jour n° ${number}`} title={situation.title} note={`${situation.text}${choice === null ? " Tu fais quoi ?" : ""}`}>
      <SituationPlayer situation={situation} choice={choice} onChoose={answer} bare />
      {choice !== null && (
        <>
          <a className="pj-btn pj-btn-whatsapp is-wide" href={link} target="_blank" rel="noopener noreferrer"><span className="pj-btn-in">Défier un partenaire</span></a>
          {account ? <a className="pj-btn pj-btn-court is-wide" href="/home?onglet=progresser"><span className="pj-btn-in">Ouvrir l&apos;app</span></a>
            : <GetApp from="situation" title="Une minute par jour" text="Chaque matin, une nouvelle situation de jeu. Compare tes réponses avec celles de tes partenaires." />}
        </>
      )}
    </PublicShell>
  );
}
