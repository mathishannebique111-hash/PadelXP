"use client";

import { Lock } from "lucide-react";
import { useState } from "react";
import { GAME_SIZE, gameMessage, whenLabel } from "@/lib/player/rules";
import type { GameCard } from "@/lib/player/types";
import { api, shareUrl } from "./api";
import { SeatsCourt } from "./Court";
import { usePlayer } from "./store";
import { Button, plural, WhatsAppLink } from "./ui";

export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const missingOf = (g: GameCard) => Math.max(0, GAME_SIZE - g.players.length);
export const amIn = (g: GameCard) => [...g.players, ...g.substitutes].some((p) => p.isMe);
/** Une partie dure environ 1 h 30 : passé 1 h 15, on peut demander le score */
export const isOver = (g: GameCard, now = Date.now()) => Date.parse(g.startsAt) + 75 * 60_000 < now;
export const inviteText = (g: GameCard) => gameMessage(g.startsAt, g.place, missingOf(g), shareUrl(`/p/partie/${g.token}`));

/** Prochaine partie : quatre places sur le terrain */
export function NextGame({ game }: { game: GameCard }) {
  const { open, snap } = usePlayer();
  const missing = missingOf(game);
  const seats = Array.from({ length: GAME_SIZE }, (_, i) => {
    const p = game.players[i];
    return p ? { name: p.name, avatar: p.avatar, me: p.isMe } : null;
  });
  const details = () => open({ type: "game", id: game.id });
  return (
    <article className="pj-next">
      <button type="button" className="pj-next-head" onClick={details}>
        <strong>{capital(whenLabel(game.startsAt))}</strong>
        <span>{[game.place, missing ? `il manque ${plural(missing, "joueur")}` : "au complet"].filter(Boolean).join(" · ")}</span>
      </button>
      <SeatsCourt seats={seats} onEmpty={details} label={`${plural(game.players.length, "joueur inscrit", "joueurs inscrits")} sur 4`} />
      <div className="pj-next-foot">
        {missing > 0 && <WhatsAppLink text={inviteText(game)}>Relancer le groupe</WhatsAppLink>}
        {game.players.length > 1 && (
          <Button tone={missing ? "line" : "ball"} wide onClick={() => open(snap.me.premium ? { type: "prepare", game } : { type: "premium", reason: "prepare" })}>
            {!snap.me.premium && <Lock size={16} />} Préparer ce match
          </Button>
        )}
      </div>
    </article>
  );
}

/** Invitation reçue d'un joueur de sa bande */
export function Invitation({ game }: { game: GameCard }) {
  const { refresh, toast, open, askPush } = usePlayer();
  const [busy, setBusy] = useState(false);
  const join = async () => {
    setBusy(true);
    const res = await api<{ spot: number }>("PATCH", `/api/app/games/${game.id}`, { action: "join", token: game.token });
    if (res.ok) askPush();
    if (!res.ok) toast(res.error);
    else toast(res.spot > GAME_SIZE ? "C'est complet. On te prévient si une place se libère" : `C'est noté : ${whenLabel(game.startsAt)}`);
    await refresh();
    setBusy(false);
  };
  return (
    <article className="pj-invite">
      <button type="button" onClick={() => open({ type: "game", id: game.id })}>
        <strong>{game.creatorName} te propose un match</strong>
        <small>{[capital(whenLabel(game.startsAt)), game.place, `${plural(missingOf(game), "place")}`].filter(Boolean).join(" · ")}</small>
      </button>
      <Button tone="court" small busy={busy} onClick={join}>Je viens</Button>
    </article>
  );
}

/** Partie terminée : il ne manque que le score */
export function FinishedGame({ game }: { game: GameCard }) {
  const { open, refresh, toast } = usePlayer();
  const [busy, setBusy] = useState(false);
  const skip = async () => {
    setBusy(true);
    const res = await api("PATCH", `/api/app/games/${game.id}`, game.isCreator ? { action: "cancel" } : { action: "leave", token: game.token });
    if (!res.ok) toast(res.error);
    await refresh();
    setBusy(false);
  };
  const people = game.players.filter((p) => !p.isMe).map((p) => ({ key: p.key, name: p.name, avatar: p.avatar }));
  return (
    <article className="pj-confirm">
      <h3>Alors, ce match {whenLabel(game.startsAt).replace(/ à .*/, "").replace("aujourd'hui", "du jour").replace(/^hier/, "d'hier")} ?</h3>
      <small>Quatre gestes et ton classement est à jour.</small>
      <div className="pj-actions">
        <Button tone="ball" disabled={busy} onClick={() => open({ type: "score", gameId: game.id, people })}>Ajouter le score</Button>
        <Button tone="soft" busy={busy} onClick={skip}>Pas joué</Button>
      </div>
    </article>
  );
}
