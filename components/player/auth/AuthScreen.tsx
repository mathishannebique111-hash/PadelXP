"use client";

import { Eye, EyeOff } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import HideSplashScreen from "@/components/HideSplashScreen";
import { createClient } from "@/lib/supabase/client";
import { SeatsCourt } from "../Court";
import { Button } from "../ui";
import "../player.css";

const COPY = {
  signup: { title: "Organise. Joue. Progresse.", note: "Tes matchs, ton niveau et ton classement entre amis.", action: "Créer mon compte", other: "J'ai déjà un compte", href: "/login" },
  login: { title: "Content de te revoir", note: "Ta bande t'attend.", action: "Me connecter", other: "Créer un compte", href: "/player/signup" },
} as const;

/** Traduit les erreurs de connexion en phrases utiles */
function explain(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login") || m.includes("invalid credentials")) return "Email ou mot de passe incorrect.";
  if (m.includes("already registered") || m.includes("already exists")) return "Un compte existe déjà avec cet email. Connecte-toi.";
  if (m.includes("not confirmed")) return "Confirme d'abord ton email avec le lien que tu as reçu.";
  if (m.includes("rate limit") || m.includes("too many")) return "Trop d'essais d'affilée. Réessaie dans quelques minutes.";
  if (m.includes("password")) return "Choisis un mot de passe d'au moins 6 caractères.";
  if (m.includes("fetch") || m.includes("network")) return "Pas de connexion. Vérifie ton réseau et réessaie.";
  return "Ça n'a pas fonctionné. Réessaie dans un instant.";
}

export function AuthScreen({ mode, fonts, notice }: { mode: keyof typeof COPY; fonts: string; notice?: string }) {
  const copy = COPY[mode];
  // Champs lus à l'envoi : une saisie commencée avant la fin du chargement n'est jamais perdue
  const email = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);
  const [referral, setReferral] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const credentials = { email: email.current!.value.trim().toLowerCase(), password: password.current!.value };
    try {
      const { auth } = createClient();
      const { data, error: failure } = mode === "login"
        ? await auth.signInWithPassword(credentials)
        : await auth.signUp({ ...credentials, options: { data: { club_slug: null, referral_code: referral?.trim().toUpperCase() || null } } });
      if (failure) throw failure;
      if (data.session) {
        window.location.replace(mode === "login" ? "/home" : "/player/onboarding");
        return;
      }
      // Quand l'email doit être confirmé, Supabase signale un compte existant par une liste d'identités vide
      if (data.user?.identities?.length === 0) throw new Error("already registered");
      setSent(true);
    } catch (failure) {
      setError(explain((failure as Error).message ?? ""));
    }
    setBusy(false);
  };

  return (
    <div className={`pj is-page is-auth ${fonts}`} data-chrome="#0e52c2">
      <HideSplashScreen />
      <header className="pj-head">
        <b className="pj-brand">PadelXP</b>
        <SeatsCourt seats={[{ name: "Toi", me: true }, null, null, null]} label="Un terrain de padel, ta place est prise" />
        <h1>{copy.title}</h1>
        <p className="pj-head-note">{copy.note}</p>
      </header>
      <main className="pj-body">
        {sent ? (
          <div className="pj-blank"><p>On t&apos;a envoyé un email. Touche le lien qu&apos;il contient, puis reviens te connecter ici.</p><a className="pj-btn pj-btn-ball is-wide" href="/login"><span className="pj-btn-in">Me connecter</span></a></div>
        ) : (
          <form className="pj-stack" method="post" onSubmit={submit}>
            {notice && <p className="pj-notice" role="status">{notice}</p>}
            {error && <p className="pj-error" role="alert">{error}</p>}
            <label className="pj-field"><span>Email</span>
              <input ref={email} className="pj-input" type="email" inputMode="email" required autoComplete="email" autoCapitalize="none" autoCorrect="off" />
            </label>
            <label className="pj-field"><span>Mot de passe{mode === "signup" ? ", 6 caractères minimum" : ""}</span>
              <span className="pj-secret">
                <input ref={password} className="pj-input" type={visible ? "text" : "password"} required minLength={6} autoComplete={mode === "login" ? "current-password" : "new-password"} />
                <button type="button" className="pj-icon" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}>{visible ? <EyeOff size={21} /> : <Eye size={21} />}</button>
              </span>
            </label>
            {referral !== null && (
              <label className="pj-field"><span>Code de parrainage</span>
                <input className="pj-input" value={referral} onChange={(e) => setReferral(e.target.value)} autoCapitalize="characters" autoComplete="off" maxLength={12} />
              </label>
            )}
            <Button type="submit" tone="ball" wide busy={busy}>{copy.action}</Button>
            <div className="pj-auth-links">
              <a className="pj-link" href={copy.href}>{copy.other}</a>
              {mode === "login" ? <a className="pj-link" href="/forgot-password">Mot de passe oublié</a> : referral === null && <button type="button" className="pj-link" onClick={() => setReferral("")}>J&apos;ai un code de parrainage</button>}
            </div>
            {mode === "signup" && <p className="pj-legal">En créant ton compte, tu acceptes les <a href="/player/terms" target="_blank">conditions d&apos;utilisation</a> et la <a href="/player/privacy" target="_blank">politique de confidentialité</a>.</p>}
          </form>
        )}
      </main>
    </div>
  );
}
