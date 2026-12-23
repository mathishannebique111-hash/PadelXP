"use client";

import { useRef, useState } from "react";
import HideSplashScreen from "@/components/HideSplashScreen";
import { cleanName } from "@/lib/player/rules";
import { api } from "../api";
import { Button } from "../ui";
import "../player.css";

const LEVELS = [
  { value: 2, title: "Je débute", text: "Je découvre les vitres et les règles." },
  { value: 3.5, title: "Je joue de temps en temps", text: "Je tiens l'échange, les vitres me surprennent encore." },
  { value: 5, title: "Je joue chaque semaine", text: "Je lobe, je monte au filet, je lis la plupart des vitres." },
  { value: 6.5, title: "Je joue en compétition", text: "Je place ma bandeja et je construis mes points." },
  { value: 8, title: "Je gagne des tournois", text: "Tous les coups, même sous pression." },
] as const;

/** Première visite : son prénom, son niveau, et c'est parti */
export function Welcome({ fonts, first, last }: { fonts: string; first: string; last: string }) {
  const [step, setStep] = useState<"name" | "level">("name");
  const [firstName, setFirstName] = useState(first);
  const [lastName, setLastName] = useState(last);
  const firstField = useRef<HTMLInputElement>(null);
  const lastField = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const finish = async (level: number) => {
    setBusy(level);
    setError(null);
    const saved = await api("PATCH", "/api/app/profile", { firstName, lastName, level });
    const done = saved.ok && (await fetch("/api/onboarding/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ skip: true }) }).catch(() => null))?.ok;
    if (done) {
      window.location.replace("/home");
      return;
    }
    setBusy(null);
    setError(saved.ok ? "Ça n'a pas fonctionné. Réessaie dans un instant." : saved.error);
  };

  return (
    <div className={`pj is-page ${fonts}`} data-chrome="#0e52c2">
      <HideSplashScreen />
      <header className="pj-head">
        <div className="pj-head-top"><p>{step === "name" ? "Bienvenue" : `Bienvenue ${firstName}`}</p><b className="pj-brand">PadelXP</b></div>
        <h1>{step === "name" ? "Comment tu t'appelles ?" : "Tu joues comment ?"}</h1>
        <p className="pj-head-note">{step === "name" ? "C'est le nom que verront tes partenaires." : "Ton niveau s'ajustera ensuite tout seul, match après match."}</p>
      </header>
      <main className="pj-body">
        {error && <p className="pj-error" role="alert">{error}</p>}
        {step === "name" ? (
          <form className="pj-stack" method="post" onSubmit={(e) => {
            e.preventDefault();
            setFirstName(cleanName(firstField.current!.value));
            setLastName(cleanName(lastField.current!.value));
            setStep("level");
          }}>
            <label className="pj-field"><span>Prénom</span><input ref={firstField} className="pj-input" defaultValue={firstName} required minLength={2} autoComplete="given-name" autoCapitalize="words" maxLength={30} autoFocus /></label>
            <label className="pj-field"><span>Nom, facultatif</span><input ref={lastField} className="pj-input" defaultValue={lastName} autoComplete="family-name" autoCapitalize="words" maxLength={30} /></label>
            <Button type="submit" tone="ball" wide>Continuer</Button>
          </form>
        ) : (
          <>
            <div className="pj-levels">
              {LEVELS.map((l) => (
                <button key={l.value} type="button" disabled={busy !== null} aria-busy={busy === l.value || undefined} onClick={() => finish(l.value)}>
                  <strong>{l.title}</strong><span>{l.text}</span>
                </button>
              ))}
            </div>
            <button type="button" className="pj-link is-center" onClick={() => setStep("name")}>Revenir à mon prénom</button>
          </>
        )}
      </main>
    </div>
  );
}
