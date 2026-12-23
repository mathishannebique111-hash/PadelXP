"use client";

import { useEffect, useRef, useState } from "react";
import { GAME_SIZE, whenLabel } from "@/lib/player/rules";
import type { GameCard } from "@/lib/player/types";
import { api } from "../api";
import { SeatsCourt } from "../Court";
import { capital, inviteText, missingOf } from "../GameBits";
import { Avatar, Button, levelText, plural, WhatsAppLink } from "../ui";
import { GetApp, PublicShell } from "./PublicShell";

type Seat = { playerId: string; secret: string; name: string };
const keyOf = (token: string) => `pj-partie-${token}`;

/** Rejoindre une partie depuis WhatsApp : un prénom, un bouton, c'est tout */
export function GamePage({ initial, closed, account, fonts }: { initial: GameCard; closed: "cancelled" | "past" | null; /** Prénom du joueur s'il est connecté */ account: string | null; fonts: string }) {
  const [game, setGame] = useState(initial);
  const [seat, setSeat] = useState<Seat | null>(null);
  // Lu à l'envoi : le prénom tapé avant la fin du chargement compte aussi
  const field = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);

  // La place prise sur ce téléphone est retrouvée quand on rouvre le lien
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(keyOf(initial.token)) ?? "null") as Seat | null;
      const known = saved && [...initial.players, ...initial.substitutes].some((p) => p.id === saved.playerId);
      if (known) setSeat(saved);
      if (field.current && !field.current.value) field.current.value = localStorage.getItem("pj-prenom") ?? "";
    } catch { /* navigation privée : on repart de zéro */ }
  }, [initial]);

  const everyone = [...game.players, ...game.substitutes];
  const mine = everyone.find((p) => p.isMe || p.id === seat?.playerId) ?? null;
  const waiting = !!mine && game.substitutes.some((p) => p.id === mine.id);
  const missing = missingOf(game);
  const seats = Array.from({ length: GAME_SIZE }, (_, i) => {
    const p = game.players[i];
    return p ? { name: p.name, avatar: p.avatar, me: p.id === mine?.id } : null;
  });

  const join = async () => {
    const name = field.current?.value.trim() ?? "";
    setBusy(true);
    setError(null);
    const res = await api<{ game: GameCard; playerId: string; secret: string | null }>("POST", `/api/public/games/${game.token}`, account ? {} : { name });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setGame(res.game);
    if (res.secret) {
      const taken = { playerId: res.playerId, secret: res.secret, name };
      setSeat(taken);
      try {
        localStorage.setItem(keyOf(game.token), JSON.stringify(taken));
        localStorage.setItem("pj-prenom", name);
      } catch { /* la place est prise, mais ce téléphone ne s'en souviendra pas */ }
    }
  };

  const leave = async () => {
    setBusy(true);
    setError(null);
    const res = seat && !mine?.isMe
      ? await api("DELETE", `/api/public/games/${game.token}`, { playerId: seat.playerId, secret: seat.secret })
      : await api("PATCH", `/api/app/games/${game.id}`, { action: "leave", token: game.token });
    setBusy(false);
    setLeaving(false);
    if (!res.ok) return setError(res.error);
    try {
      localStorage.removeItem(keyOf(game.token));
    } catch { /* sans conséquence */ }
    const rest = everyone.filter((p) => p.id !== mine?.id);
    setGame({ ...game, players: rest.slice(0, GAME_SIZE), substitutes: rest.slice(GAME_SIZE) });
    setSeat(null);
  };

  const title = closed === "cancelled" ? "Ce match est annulé" : closed === "past" ? "Ce match a déjà eu lieu" : waiting ? "Tu es en attente d'une place" : mine ? "Tu joues !" : capital(whenLabel(game.startsAt));
  const when = [mine || closed ? capital(whenLabel(game.startsAt)) : null, game.place].filter(Boolean).join(" · ");

  return (
    <PublicShell fonts={fonts} eyebrow={game.isCreator ? "Ton match de padel" : `${game.creatorName} t'invite au padel`} title={title} note={when || undefined}>
      <div className="pj-court-card"><SeatsCourt seats={seats} label={`${plural(game.players.length, "joueur inscrit", "joueurs inscrits")} sur 4`} /></div>

      {error && <p className="pj-error" role="alert">{error}</p>}

      {!closed && !mine && (
        <form className="pj-stack" method="post" onSubmit={(e) => { e.preventDefault(); void join(); }}>
          {!account && (
            <label className="pj-field"><span>Ton prénom</span>
              <input ref={field} className="pj-input" required minLength={2} autoComplete="given-name" autoCapitalize="words" maxLength={30} enterKeyHint="go" />
            </label>
          )}
          <Button type="submit" tone="ball" wide busy={busy}>{missing ? "Je viens" : "C'est complet, me mettre en attente"}</Button>
          <p className="pj-help is-center">{missing ? `Il reste ${plural(missing, "place")}.${account ? "" : " Rien à installer."}` : "Si quelqu'un se retire, ta place se libère toute seule."}</p>
        </form>
      )}

      {!closed && mine && missing > 0 && <WhatsAppLink text={inviteText(game)}>Trouver {missing === 1 ? "le dernier joueur" : `les ${missing} derniers`}</WhatsAppLink>}

      <ul className="pj-people">
        {everyone.map((p, i) => (
          <li key={p.id}>
            <Avatar name={p.name} src={p.avatar} size={40} tone={p.id === mine?.id ? "me" : undefined} />
            <span className="pj-row-main"><strong>{p.name}{p.id === mine?.id ? " (toi)" : ""}</strong>{(i >= GAME_SIZE || p.level !== null) && <small>{i >= GAME_SIZE ? "en attente" : `niveau ${levelText(p.level)}`}</small>}</span>
          </li>
        ))}
      </ul>

      {account && mine && <a className="pj-btn pj-btn-court is-wide" href={`/home?partie=${game.id}`}><span className="pj-btn-in">Ouvrir dans l&apos;app</span></a>}
      {!account && mine && !closed && <GetApp from="partie" title="Garde le score" text="Après le match, note le résultat en dix secondes. Ton niveau et ton classement entre amis se calculent tout seuls." />}

      {!closed && mine && (leaving ? (
        <div className="pj-quiet">
          <p>Tu laisses ta place ?</p>
          <div className="pj-actions"><Button tone="danger" busy={busy} onClick={leave}>Oui, je ne viens plus</Button><Button tone="soft" onClick={() => setLeaving(false)}>Non</Button></div>
        </div>
      ) : <button type="button" className="pj-link is-center" onClick={() => setLeaving(true)}>Je ne peux plus venir</button>)}
    </PublicShell>
  );
}
