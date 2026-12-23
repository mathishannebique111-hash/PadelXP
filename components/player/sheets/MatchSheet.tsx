"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";
import { dayLabel, isAnonymous, listNames, scoreMessage, shortName, viewMatch } from "@/lib/player/rules";
import type { MatchPlayer } from "@/lib/player/types";
import { api, shareUrl } from "../api";
import { ConfirmCard, Score } from "../MatchBits";
import { usePlayer, type SheetState } from "../store";
import { Avatar, Button, levelText, Sheet, WhatsAppLink } from "../ui";

export function MatchSheet({ state, onClose, closing, nested }: { state: Extract<SheetState, { type: "match" }>; onClose: () => void; closing?: boolean; nested?: boolean }) {
  const { snap, patch, open, replace, refresh, toast } = usePlayer();
  const [busy, setBusy] = useState(false);
  const match = snap.matches.find((m) => m.id === state.id) ?? state.match;
  const view = match ? viewMatch(match, snap.me.key) : null;

  if (!match || !view) {
    return (
      <Sheet title="Match" onClose={onClose} closing={closing} nested={nested}>
        <div className="pj-blank"><p>Ce score n&apos;existe plus.</p><Button tone="soft" onClick={onClose}>Fermer</Button></div>
      </Sheet>
    );
  }

  const mine = match.createdBy === snap.me.id;
  const name = (p: MatchPlayer) => (p.key === snap.me.key ? "Toi" : shortName(p, match.players));

  const remove = async (redo: boolean) => {
    setBusy(true);
    const res = await api("DELETE", `/api/app/matches/${match.id}`);
    setBusy(false);
    if (!res.ok) return toast(res.error);
    patch((s) => ({ ...s, matches: s.matches.filter((m) => m.id !== match.id) }));
    void refresh();
    if (!redo) return onClose();
    const fill = (p: MatchPlayer) => ({ key: p.key, name: shortName(p, match.players), avatar: p.avatar });
    replace({ type: "score", partner: view.mate ? fill(view.mate) : undefined, opponents: view.opponents.map(fill) });
  };

  const line = (p: MatchPlayer) => (
    <li key={p.key}>
      <Avatar name={p.key === snap.me.key ? snap.me.firstName : p.firstName} src={p.avatar} size={40} tone={p.key === snap.me.key ? "me" : undefined} />
      <button type="button" className="pj-row-main" disabled={p.key === snap.me.key || isAnonymous(p)} onClick={() => open({ type: "player", playerKey: p.key, name: p.firstName })}>
        <strong>{name(p)}</strong>
        <small>{p.levelAfter !== null ? `niveau ${levelText(p.levelAfter)}` : p.level !== null ? `niveau ${levelText(p.level)}` : "sans compte"}</small>
      </button>
      {!!p.delta && <span className={`pj-delta ${p.delta > 0 ? "is-up" : "is-down"}`}>{p.delta > 0 ? <ArrowUp size={15} strokeWidth={3} aria-label="en hausse de" /> : <ArrowDown size={15} strokeWidth={3} aria-label="en baisse de" />}{levelText(Math.abs(p.delta))}</span>}
    </li>
  );

  const waitingFor = listNames(view.opponents.filter((p) => !isAnonymous(p)).map((p) => shortName(p, match.players)), "ou");

  return (
    <Sheet title={`Match ${dayLabel(match.playedAt) === "aujourd'hui" ? "du jour" : dayLabel(match.playedAt) === "hier" ? "d'hier" : `du ${dayLabel(match.playedAt)}`}`} onClose={onClose} closing={closing} nested={nested}
      footer={match.status === "pending" && view.waiting && match.token ? <WhatsAppLink text={scoreMessage(view, shareUrl(`/p/score/${match.token}`))}>Demander la confirmation</WhatsAppLink> : undefined}>
      {view.toConfirm ? (
        <ConfirmCard view={view} />
      ) : (
        <div className={`pj-match-top ${match.status === "rejected" ? "is-off" : view.won ? "is-won" : "is-lost"}`}>
          <Score text={view.score} size="l" />
          <span>{match.status === "rejected" ? "Score contesté" : view.won ? "Victoire" : "Défaite"}</span>
        </div>
      )}
      <h3 className="pj-sub">{view.mate ? "Vous" : "Toi"}</h3>
      <ul className="pj-people">{[view.me, view.mate].filter((p): p is MatchPlayer => !!p).map(line)}</ul>
      <h3 className="pj-sub">En face</h3>
      <ul className="pj-people">{view.opponents.map(line)}</ul>

      {match.status === "pending" && view.waiting && <p className="pj-help">Ce match comptera dès que {waitingFor || "l'autre équipe"} aura confirmé.</p>}
      {match.status !== "confirmed" && mine && (
        <div className="pj-stack">
          <Button tone={match.status === "rejected" ? "ball" : "soft"} wide busy={busy} onClick={() => remove(true)}>Corriger le score</Button>
          <button type="button" className="pj-link is-center" disabled={busy} onClick={() => remove(false)}>Supprimer ce match</button>
        </div>
      )}
    </Sheet>
  );
}
