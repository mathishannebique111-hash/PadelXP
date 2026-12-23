"use client";

import { useState } from "react";
import { isCorrect, THEMES, type Situation } from "@/lib/player/situations";
import { nextPractice, situationOfDay } from "@/lib/player/training";
import type { TrainingAnswer } from "@/lib/player/types";
import { api } from "../api";
import { SituationPlayer } from "../SituationPlayer";
import { usePlayer, type SheetState } from "../store";
import { Button, Sheet } from "../ui";

/** Entraînement libre : une situation après l'autre, les ratées d'abord */
export function PracticeSheet({ state, onClose, closing, nested }: { state: Extract<SheetState, { type: "practice" }>; onClose: () => void; closing?: boolean; nested?: boolean }) {
  const { snap, patch, toast } = usePlayer();
  const [seen, setSeen] = useState<string[]>([situationOfDay(snap.today).id]);
  const [score, setScore] = useState({ good: 0, total: 0 });
  const [choice, setChoice] = useState<number | null>(null);
  const [current, setCurrent] = useState<Situation | null>(() => nextPractice(snap.training.answers, state.theme ?? null, [situationOfDay(snap.today).id]));

  const answer = async (c: number) => {
    if (!current) return;
    setChoice(c);
    setScore((s) => ({ good: s.good + Number(isCorrect(c)), total: s.total + 1 }));
    const row: TrainingAnswer = { day: snap.today, situationId: current.id, choice: c, correct: isCorrect(c), isDaily: false };
    patch((s) => ({ ...s, training: { ...s.training, answers: [row, ...s.training.answers] } }));
    const res = await api("POST", "/api/app/training", { situationId: current.id, choice: c });
    if (!res.ok) toast(res.error);
  };
  const next = () => {
    if (!current) return;
    const done = [...seen, current.id];
    setSeen(done);
    setChoice(null);
    setCurrent(nextPractice(snap.training.answers, state.theme ?? null, done));
  };

  return (
    <Sheet title={state.theme ? THEMES[state.theme] : "Entraînement"} onClose={onClose} closing={closing} nested={nested}
      footer={current ? choice !== null ? <Button tone="ball" wide onClick={next}>Situation suivante</Button> : undefined : <Button tone="ball" wide onClick={onClose}>Terminer</Button>}>
      {score.total > 0 && <p className="pj-lead">{score.good} sur {score.total}</p>}
      {current ? <SituationPlayer key={current.id} situation={current} choice={choice} onChoose={answer} />
        : <div className="pj-blank"><p>Tu as fait le tour{state.theme ? " de ce thème" : ""}. Celles que tu as ratées reviendront la prochaine fois.</p></div>}
    </Sheet>
  );
}
