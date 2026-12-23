"use client";

import { Check, ChevronRight, Clock3 } from "lucide-react";
import { useState } from "react";
import { dayLabel, listNames, shortName, viewMatch, type MatchView } from "@/lib/player/rules";
import type { MatchCard, MatchPlayer } from "@/lib/player/types";
import { api } from "./api";
import { usePlayer } from "./store";
import { Button } from "./ui";

/** Score en grands chiffres, du point de vue du joueur */
export function Score({ text, size = "m" }: { text: string; size?: "m" | "l" }) {
  const sets = text.split("  ").filter(Boolean);
  return (
    <span className={`pj-score is-${size}`}>
      {sets.map((s, i) => {
        const [us, them] = s.split("-").map(Number);
        return <span key={i} className={us > them ? "won" : "lost"}>{us}<i>-</i>{them}</span>;
      })}
    </span>
  );
}

export function peopleLine(v: MatchView): string {
  const all = v.match.players;
  const name = (p: MatchPlayer) => shortName(p, all);
  const against = `contre ${listNames(v.opponents.map(name))}`;
  return v.mate ? `avec ${name(v.mate)}, ${against}` : against;
}

export function MatchRow({ view, onOpen }: { view: MatchView; onOpen: () => void }) {
  const { match, won } = view;
  return (
    <button type="button" className="pj-row" onClick={onOpen}>
      <span className={`pj-result ${match.status === "rejected" ? "is-off" : won ? "is-won" : "is-lost"}`}>{won ? "V" : "D"}</span>
      <span className="pj-row-main">
        <Score text={view.score} />
        <small>{peopleLine(view)}</small>
      </span>
      <span className="pj-row-side">
        {match.status === "pending" ? <span className="pj-tag"><Clock3 size={14} /> à confirmer</span> : match.status === "rejected" ? <span className="pj-tag is-bad">contesté</span> : <small>{dayLabel(match.playedAt)}</small>}
        <ChevronRight size={18} />
      </span>
    </button>
  );
}

/** « Hugo a noté votre match. C'est bien ça ? » */
export function ConfirmCard({ view }: { view: MatchView }) {
  const { patch, refresh, toast } = usePlayer();
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);
  const [doubt, setDoubt] = useState(false);
  const author = view.match.players.find((p) => p.key === `u:${view.match.createdBy}`) ?? view.opponents[0];

  const answer = async (ok: boolean) => {
    setBusy(ok ? "yes" : "no");
    const res = await api<{ match: MatchCard }>("PATCH", `/api/app/matches/${view.match.id}`, { ok });
    setBusy(null);
    if (!res.ok) {
      toast(res.error);
      void refresh();
      return;
    }
    patch((s) => ({ ...s, matches: s.matches.map((m) => (m.id === res.match.id ? res.match : m)) }));
    toast(ok ? (view.won ? "Score confirmé : +10 points" : "Score confirmé : +3 points") : `On prévient ${author.firstName}`);
    void refresh();
  };

  return (
    <article className="pj-confirm">
      <p>{author.firstName} a noté votre match {dayLabel(view.match.playedAt) === "aujourd'hui" ? "du jour" : `du ${dayLabel(view.match.playedAt)}`.replace("du hier", "d'hier")}</p>
      <div className="pj-confirm-score">
        <Score text={view.score} size="l" />
        <span className={`pj-result is-wide ${view.won ? "is-won" : "is-lost"}`}>{view.won ? "Victoire" : "Défaite"}</span>
      </div>
      <small>{peopleLine(view)}</small>
      {doubt ? (
        <div className="pj-actions">
          <Button tone="danger" busy={busy === "no"} disabled={!!busy} onClick={() => answer(false)}>Le score est faux</Button>
          <Button tone="soft" disabled={!!busy} onClick={() => setDoubt(false)}>Annuler</Button>
        </div>
      ) : (
        <div className="pj-actions">
          <Button tone="ball" busy={busy === "yes"} disabled={!!busy} onClick={() => answer(true)}><Check size={20} strokeWidth={3} /> C&apos;est bien ça</Button>
          <Button tone="soft" disabled={!!busy} onClick={() => setDoubt(true)}>Non</Button>
        </div>
      )}
    </article>
  );
}

export function useMatchViews(matches: MatchCard[]): MatchView[] {
  const { snap } = usePlayer();
  return matches.map((m) => viewMatch(m, snap.me.key)).filter((v): v is MatchView => !!v);
}
