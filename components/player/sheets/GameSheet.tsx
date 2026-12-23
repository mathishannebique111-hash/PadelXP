"use client";

import { Lock, UserMinus } from "lucide-react";
import { useState } from "react";
import { GAME_SIZE, listNames, whenLabel } from "@/lib/player/rules";
import type { GameCard, GamePlayer } from "@/lib/player/types";
import { api } from "../api";
import { SeatsCourt } from "../Court";
import { amIn, capital, inviteText, isOver, missingOf } from "../GameBits";
import { usePlayer, type SheetState } from "../store";
import { Avatar, Button, levelText, plural, Sheet, WhatsAppLink } from "../ui";
import { PeoplePicker } from "./ScoreSheet";

export function GameSheet({ state, onClose, closing, nested }: { state: Extract<SheetState, { type: "game" }>; onClose: () => void; closing?: boolean; nested?: boolean }) {
  const { snap, patch, open, refresh, toast } = usePlayer();
  const [adding, setAdding] = useState(false);
  const [asking, setAsking] = useState<"leave" | "cancel" | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const game = snap.games.find((g) => g.id === state.id);

  if (!game) {
    return (
      <Sheet title="Match" onClose={onClose} closing={closing} nested={nested}>
        <div className="pj-blank"><p>Ce match a été annulé, ou son score est déjà noté.</p><Button tone="soft" onClick={onClose}>Fermer</Button></div>
      </Sheet>
    );
  }

  const act = async (name: string, body: object, after?: (g: GameCard) => void): Promise<boolean> => {
    setBusy(name);
    const res = await api<{ game?: GameCard; spot?: number }>("PATCH", `/api/app/games/${game.id}`, body);
    setBusy(null);
    if (!res.ok) {
      toast(res.error);
      return false;
    }
    const updated = res.game;
    if (updated) {
      patch((s) => ({ ...s, games: s.games.map((g) => (g.id === updated.id ? updated : g)) }));
      after?.(updated);
    }
    void refresh();
    return true;
  };

  const me = amIn(game);
  const missing = missingOf(game);
  const everyone: GamePlayer[] = [...game.players, ...game.substitutes];
  const people = game.players.filter((p) => !p.isMe).map((p) => ({ key: p.key, name: p.name, avatar: p.avatar }));
  const seats = Array.from({ length: GAME_SIZE }, (_, i) => {
    const p = game.players[i];
    return p ? { name: p.name, avatar: p.avatar, me: p.isMe } : null;
  });

  const footer = !me ? (
    <Button tone="ball" wide busy={busy === "join"} onClick={() => act("join", { action: "join", token: game.token }, () => toast(`C'est noté : ${whenLabel(game.startsAt)}`))}>
      {missing ? "Je viens" : "Me mettre en attente"}
    </Button>
  ) : isOver(game) ? (
    <Button tone="ball" wide onClick={() => open({ type: "score", gameId: game.id, people })}>Ajouter le score</Button>
  ) : (
    <WhatsAppLink text={inviteText(game)}>{state.created ? "Envoyer au groupe" : missing ? "Relancer le groupe" : "Partager le match"}</WhatsAppLink>
  );

  return (
    <Sheet title={capital(whenLabel(game.startsAt))} onClose={onClose} closing={closing} nested={nested} footer={footer}>
      <p className="pj-lead">
        {state.created && missing === 3
          ? "Ton match est créé. Envoie le lien : chacun prend sa place en un geste, même sans l'app."
          : [game.place, missing ? `il manque ${plural(missing, "joueur")}` : "vous êtes au complet"].filter(Boolean).join(" · ")}
      </p>
      <div className="pj-court-card">
        <SeatsCourt seats={seats} onEmpty={game.isCreator ? () => setAdding(true) : undefined} label={`${game.players.length} joueurs sur 4`} />
      </div>

      {adding ? (
        <PeoplePicker label="Qui t'a dit oui ?" hint="Ajouter un joueur" taken={everyone.map((p) => ({ key: p.key, name: p.name }))}
          onPick={(p) => { setAdding(false); void act("add", { action: "add", key: p.key?.startsWith("u:") ? p.key : null, name: p.name }); }} />
      ) : (
        <>
          <ul className="pj-people">
            {everyone.map((p, i) => (
              <li key={p.id}>
                <Avatar name={p.name} src={p.avatar} size={40} tone={p.isMe ? "me" : undefined} />
                <button type="button" className="pj-row-main" disabled={!p.key || p.isMe} onClick={() => p.key && open({ type: "player", playerKey: p.key, name: p.name })}>
                  <strong>{p.isMe ? "Toi" : p.name}</strong>
                  <small>{i >= GAME_SIZE ? "en attente d'une place" : p.level !== null ? `niveau ${levelText(p.level)}` : "sans compte"}</small>
                </button>
                {game.isCreator && !p.isMe && (
                  <button type="button" className="pj-icon" disabled={!!busy} aria-label={`Retirer ${p.name}`} onClick={() => act("remove", { action: "remove", playerId: p.id }, () => toast(`${p.name} ne joue plus`))}><UserMinus size={20} /></button>
                )}
              </li>
            ))}
          </ul>
          {game.isCreator && everyone.length < 8 && <Button tone="soft" wide busy={busy === "add"} onClick={() => setAdding(true)}>Ajouter quelqu&apos;un qui a dit oui</Button>}
        </>
      )}

      {game.substitutes.length > 0 && <p className="pj-help">Si quelqu&apos;un se retire, {listNames([game.substitutes[0].isMe ? "tu" : game.substitutes[0].name])} {game.substitutes[0].isMe ? "prends" : "prend"} sa place automatiquement.</p>}

      {me && game.players.length > 1 && !isOver(game) && (
        <Button tone="line" wide onClick={() => open(snap.me.premium ? { type: "prepare", game } : { type: "premium", reason: "prepare" })}>
          {!snap.me.premium && <Lock size={16} />} Préparer ce match
        </Button>
      )}

      {me && (
        <div className="pj-quiet">
          {asking ? (
            <>
              <p>{asking === "cancel" ? "Annuler le match pour tout le monde ?" : "Tu laisses ta place ?"}</p>
              <div className="pj-actions">
                <Button tone="danger" busy={busy === asking} onClick={async () => { if (await act(asking, asking === "cancel" ? { action: "cancel" } : { action: "leave", token: game.token })) { onClose(); toast(asking === "cancel" ? "Match annulé, tout le monde est au courant" : "C'est noté, on prévient les autres"); } }}>{asking === "cancel" ? "Oui, annuler" : "Oui, je ne viens plus"}</Button>
                <Button tone="soft" onClick={() => setAsking(null)}>Non</Button>
              </div>
            </>
          ) : (
            <>
              {game.isCreator && <button type="button" className="pj-link" onClick={() => open({ type: "new-game", edit: game })}>Changer l&apos;heure ou le lieu</button>}
              <button type="button" className="pj-link" onClick={() => setAsking("leave")}>Je ne peux plus venir</button>
              {game.isCreator && <button type="button" className="pj-link" onClick={() => setAsking("cancel")}>Annuler le match</button>}
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}
