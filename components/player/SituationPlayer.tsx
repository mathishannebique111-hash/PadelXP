"use client";

import { Check, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { isCorrect, optionOrder, type Situation } from "@/lib/player/situations";
import { SituationCourt, type CourtHandle } from "./Court";

/**
 * Une situation : on choisit, la balle part, puis on voit la bonne réponse.
 * Monter ce composant avec `key={situation.id}` pour repartir d'un terrain neuf.
 */
export function SituationPlayer({ situation, choice, onChoose, bare }: { situation: Situation; choice: number | null; onChoose: (choice: number) => void; /** Titre et énoncé déjà affichés au-dessus */ bare?: boolean }) {
  const court = useRef<CourtHandle>(null);
  const run = useRef(0);
  const why = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<number | null>(choice === null ? null : 0);
  const order = useMemo(() => optionOrder(situation), [situation]);
  const answered = choice !== null;

  const show = async (i: number) => {
    setShown(i);
    await court.current?.play(situation.options[i], isCorrect(i) ? "good" : "bad");
  };

  const choose = async (i: number) => {
    const mine = ++run.current;
    if (!answered) onChoose(i);
    await show(i);
    if (!answered) why.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    if (answered || isCorrect(i)) return;
    await new Promise((r) => setTimeout(r, 650));
    if (mine === run.current) await show(0);
  };

  // Déjà répondu en revenant sur l'écran : la bonne balle est en place
  useEffect(() => {
    if (choice !== null) void court.current?.play(situation.options[0], "good");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- compteur, pas un élément de la page
    return () => void run.current++;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <article className="pj-situation">
      <SituationCourt ref={court} me={situation.me} mate={situation.mate} opponents={situation.opponents} ball={situation.ball} label={`Terrain vu depuis ton camp. ${situation.text}`} />
      {!bare && (
        <div className="pj-situation-text">
          <h2>{situation.title}</h2>
          <p>{situation.text}</p>
        </div>
      )}
      <div className="pj-options" role="group" aria-label="Réponses">
        {order.map((i) => {
          const good = isCorrect(i);
          const state = !answered ? "" : good ? "is-good" : i === choice ? "is-bad" : "is-off";
          return (
            <button key={i} type="button" className={`${state} ${answered && shown === i ? "is-shown" : ""}`} onClick={() => choose(i)}>
              <span>{situation.options[i].text}</span>
              {answered && good && <Check size={20} strokeWidth={3} aria-label="Bonne réponse" />}
              {answered && !good && i === choice && <X size={20} strokeWidth={3} aria-label="Ta réponse" />}
            </button>
          );
        })}
      </div>
      {answered && (
        <div ref={why} className="pj-why" aria-live="polite">
          <strong>{situation.rule}</strong>
          <p>{situation.why}</p>
        </div>
      )}
    </article>
  );
}
