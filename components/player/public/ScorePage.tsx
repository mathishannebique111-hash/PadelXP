"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { dayLabel, isAnonymous, listNames, shortName, viewMatch } from "@/lib/player/rules";
import type { MatchCard, MatchPlayer } from "@/lib/player/types";
import { api } from "../api";
import { Score } from "../MatchBits";
import { Avatar, Button } from "../ui";
import { GetApp, PublicShell } from "./PublicShell";

/** Confirmer un score depuis WhatsApp : on touche son prénom, puis « C'est bien ça » */
export function ScorePage({ initial, token, me, fonts }: { initial: MatchCard; token: string; /** Compte connecté sur ce téléphone */ me: { key: string; firstName: string } | null; fonts: string }) {
  const [match, setMatch] = useState(initial);
  const inMatch = !!me && match.players.some((p) => p.key === me.key);
  const [who, setWho] = useState<string | null>(inMatch ? me!.key : null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [claimed, setClaimed] = useState<number | null>(null);

  const author = match.players.find((p) => p.key === `u:${match.createdBy}`) ?? match.players[0];
  const guests = match.players.filter((p) => p.key.startsWith("g:") && !isAnonymous(p));
  const name = (p: MatchPlayer) => shortName(p, match.players);
  const team = (n: 1 | 2) => listNames(match.players.filter((p) => p.team === n).map(name));
  const view = viewMatch(match, who ?? author.key)!;
  // Un joueur inscrit confirme lui-même : son coéquipier sans compte peut seulement signaler une erreur
  const account = who?.startsWith("g:") ? [view.me, view.mate].find((p) => p?.key.startsWith("u:")) ?? null : null;
  const chosen = who ? match.players.find((p) => p.key === who) ?? null : null;

  const run = async (label: string, job: () => ReturnType<typeof api<{ match?: MatchCard; moved?: number }>>) => {
    setBusy(label);
    setError(null);
    const res = await job();
    setBusy(null);
    if (!res.ok) return void setError(res.error);
    if (res.match) setMatch(res.match);
    if (res.moved !== undefined) setClaimed(res.moved);
  };
  const answer = (ok: boolean) => run(ok ? "yes" : "no", () => who!.startsWith("u:")
    ? api("PATCH", `/api/app/matches/${match.id}`, { ok })
    : api("POST", `/api/public/scores/${token}`, { key: who, ok }));
  const claim = (key: string) => run(key, () => api("PUT", `/api/public/scores/${token}`, { key }));

  const day = dayLabel(match.playedAt);
  const done = match.status !== "pending";
  const title = claimed !== null ? "Tes matchs sont récupérés"
    : match.status === "confirmed" ? "Score confirmé"
    : match.status === "rejected" ? "Score contesté"
    : who && view.waiting ? "En attente de l'autre équipe"
    : "C'est bien ce score ?";

  return (
    <PublicShell fonts={fonts} eyebrow={`Match de padel ${day === "aujourd'hui" ? "du jour" : day === "hier" ? "d'hier" : `du ${day}`}`} title={title}
      note={match.status === "pending" && !who ? `${author.firstName} a noté le match. Une confirmation suffit pour qu'il compte.` : undefined}>
      <div className={`pj-match-top ${match.status === "rejected" ? "is-off" : who ? (view.won ? "is-won" : "is-lost") : "is-neutral"}`}>
        <Score text={view.score} size="l" />
        {who ? <span>{view.won ? "Victoire" : "Défaite"}</span> : <span>{match.winner === 1 ? team(1) : team(2)} {match.players.filter((p) => p.team === match.winner).length > 1 ? "gagnent" : "gagne"}</span>}
      </div>
      <p className="pj-versus"><b>{listNames([view.me, view.mate].filter((p): p is MatchPlayer => !!p).map(name))}</b> contre <b>{listNames(view.opponents.map(name))}</b></p>

      {error && <p className="pj-error" role="alert">{error}</p>}

      {!done && !who && (
        <section>
          <h2 className="pj-ask">Qui es-tu ?</h2>
          <div className="pj-faces is-pick">
            {guests.map((p) => <button key={p.key} type="button" onClick={() => setWho(p.key)}><Avatar name={p.firstName} size={58} /><span>{name(p)}</span></button>)}
          </div>
          {!guests.length && <p className="pj-help">Tous les joueurs de ce match ont un compte : la confirmation se fait dans l&apos;app.</p>}
          {guests.length > 0 && view.opponents.some((p) => p.key.startsWith("u:")) && <p className="pj-help">Tu as déjà un compte ? Confirme directement dans l&apos;app.</p>}
        </section>
      )}

      {!done && who && view.toConfirm && (
        <div className="pj-stack">
          {account ? <p className="pj-help is-center">C&apos;est à {name(account)} de confirmer, depuis l&apos;app.</p> : <Button tone="ball" wide busy={busy === "yes"} disabled={!!busy} onClick={() => answer(true)}><Check size={20} strokeWidth={3} /> C&apos;est bien ça</Button>}
          <Button tone="soft" wide busy={busy === "no"} disabled={!!busy} onClick={() => answer(false)}>Non, ce n&apos;est pas le bon score</Button>
          {!inMatch && <button type="button" className="pj-link is-center" onClick={() => setWho(null)}>Je ne suis pas {chosen?.firstName}</button>}
        </div>
      )}

      {!done && who && view.waiting && <p className="pj-help is-center">Ton équipe a déjà donné ce score. C&apos;est à {listNames(view.opponents.map(name), "ou")} de confirmer.</p>}
      {match.status === "rejected" && <p className="pj-help is-center">{author.firstName} est au courant. Mettez-vous d&apos;accord, et le score pourra être noté à nouveau.</p>}

      {/* Un compte connecté peut reprendre les matchs notés à son prénom */}
      {me && !inMatch && guests.length > 0 && claimed === null && (
        <section className="pj-getapp is-soft">
          <h2>{me.firstName}, tu étais de la partie ?</h2>
          <p>Touche ton prénom : ce match et les autres notés avec toi rejoindront ton compte.</p>
          <div className="pj-stack">{guests.map((p) => <Button key={p.key} tone="line" wide busy={busy === p.key} disabled={!!busy} onClick={() => claim(p.key)}>C&apos;est moi, {name(p)}</Button>)}</div>
        </section>
      )}
      {(claimed !== null || inMatch) && <a className="pj-btn pj-btn-court is-wide" href="/home"><span className="pj-btn-in">{claimed ? `Voir ${claimed > 1 ? `mes ${claimed} matchs` : "mon match"}` : "Ouvrir l'app"}</span></a>}

      {!me && (done || (who && view.waiting)) && (
        <GetApp from="score" title={chosen ? `${chosen.firstName}, tes points t'attendent` : "Suis ton classement entre amis"}
          text="Tes matchs sont déjà notés. Installe l'app, crée ton compte, puis rouvre ce lien pour les récupérer." />
      )}
    </PublicShell>
  );
}
