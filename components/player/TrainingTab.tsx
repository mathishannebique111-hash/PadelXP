"use client";

import { ArrowRight, Check, Flame, Lock, Share, X } from "lucide-react";
import { useState } from "react";
import { shortName, streakOf, weekOf } from "@/lib/player/rules";
import { isCorrect } from "@/lib/player/situations";
import { dayNumber, situationOfDay, themeStats } from "@/lib/player/training";
import type { TrainingAnswer } from "@/lib/player/types";
import { api, shareText, shareUrl } from "./api";
import { Header } from "./Header";
import { SituationPlayer } from "./SituationPlayer";
import { usePlayer } from "./store";
import { Avatar, Button, plural } from "./ui";

const DAYS = ["L", "M", "M", "J", "V", "S", "D"];

export function TrainingTab() {
  const { snap, patch, open, toast } = usePlayer();
  const situation = situationOfDay(snap.today);
  const daily = snap.training.answers.filter((a) => a.isDaily);
  const today = daily.find((a) => a.day === snap.today) ?? null;
  const streak = streakOf(daily.map((a) => a.day), snap.today);
  const done = new Map(daily.map((a) => [a.day, a.correct]));
  const themes = themeStats(snap.training.answers).filter((t) => t.done > 0);
  const [sharing, setSharing] = useState(false);

  const answer = async (choice: number) => {
    const row: TrainingAnswer = { day: snap.today, situationId: situation.id, choice, correct: isCorrect(choice), isDaily: true };
    const add = (a: TrainingAnswer) => patch((s) => ({ ...s, training: { ...s.training, answers: [a, ...s.training.answers.filter((x) => !(x.isDaily && x.day === a.day))] } }));
    add(row);
    const res = await api<{ answer: TrainingAnswer }>("POST", "/api/app/training", { situationId: situation.id, choice });
    if (res.ok) add(res.answer);
    else {
      toast(res.error);
      patch((s) => ({ ...s, training: { ...s.training, answers: s.training.answers.filter((x) => !(x.isDaily && x.day === row.day)) } }));
    }
  };

  const share = async () => {
    setSharing(true);
    const line = today?.correct ? "J'ai trouvé du premier coup" : "Je me suis fait avoir";
    const res = await shareText(`${situation.title} : tu fais quoi ? ${line}, à toi : ${shareUrl(`/p/situation/${dayNumber(snap.today)}`)}`).catch(() => null);
    setSharing(false);
    if (res === "copied") toast("Message copié, colle-le dans ton groupe");
    if (res === null) toast("Le partage n'est pas disponible ici");
  };

  return (
    <>
      <Header
        title={situation.title}
        eyebrow={`Situation du jour, n° ${dayNumber(snap.today)}`}
        side={streak > 0 && <span className="pj-streak" aria-label={`Série de ${plural(streak, "jour")}`}><Flame size={18} fill="currentColor" />{streak}</span>}
      >
        <p className="pj-head-note">{situation.text}{today ? "" : " Tu fais quoi ?"}</p>
      </Header>
      <div className="pj-body">
        <SituationPlayer key={situation.id} situation={situation} choice={today?.choice ?? null} onChoose={answer} bare />

        {today && (
          <>
            <section className="pj-week-card">
              <h3>{streak > 1 ? `${streak} jours d'affilée` : "C'est parti pour une série"}</h3>
              <ol className="pj-week" aria-label="Ta semaine">
                {weekOf(snap.today).map((d, i) => (
                  <li key={d} className={`${done.has(d) ? "is-done" : ""} ${d === snap.today ? "is-today" : ""}`}>
                    <span>{DAYS[i]}</span>
                    <i>{done.has(d) ? <Check size={15} strokeWidth={3.5} aria-label="fait" /> : null}</i>
                  </li>
                ))}
              </ol>
              <small>Prochaine situation demain matin.</small>
            </section>
            {snap.training.circleToday.length > 0 && (
              <section>
                <h3 className="pj-sub">Et ta bande ?</h3>
                <ul className="pj-answers">
                  {snap.training.circleToday.map((a) => (
                    <li key={a.key}>
                      <span className={a.correct ? "is-good" : "is-bad"}><Avatar name={a.firstName} src={a.avatar} size={46} /><i>{a.correct ? <Check size={13} strokeWidth={4} aria-label="a trouvé" /> : <X size={13} strokeWidth={4} aria-label="s'est trompé" />}</i></span>
                      <small>{shortName({ firstName: a.firstName, lastName: "" })}</small>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <div className="pj-stack">
              <Button tone="court" wide busy={sharing} onClick={share}><Share size={18} /> Défier ma bande</Button>
              <Button tone="soft" wide onClick={() => open(snap.me.premium ? { type: "practice" } : { type: "premium", reason: "training" })}>
                {!snap.me.premium && <Lock size={16} />} Continuer l&apos;entraînement
              </Button>
            </div>
          </>
        )}

        {themes.length > 0 && (
          <section>
            <h3 className="pj-sub">Tes réflexes</h3>
            <ul className="pj-themes">
              {themes.map((t) => (
                <li key={t.key}>
                  <button type="button" onClick={() => open(snap.me.premium ? { type: "practice", theme: t.key } : { type: "premium", reason: "training" })}>
                    <span>{t.label}</span>
                    <small>{t.correct} sur {t.done}</small>
                    <i aria-hidden="true"><b style={{ width: `${(t.correct / t.done) * 100}%` }} /></i>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <button type="button" className="pj-teaser is-plain" onClick={() => open({ type: "coach" })}>
          <span>
            <strong>Une question sur ton jeu ?</strong>
            <small>Le coach connaît tes derniers matchs</small>
          </span>
          <ArrowRight size={22} />
        </button>
      </div>
    </>
  );
}
