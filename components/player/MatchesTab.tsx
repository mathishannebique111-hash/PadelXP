"use client";

import { ArrowRight, CalendarPlus, Plus } from "lucide-react";
import { streakOf, whenLabel } from "@/lib/player/rules";
import { situationOfDay } from "@/lib/player/training";
import { Header } from "./Header";
import { amIn, FinishedGame, Invitation, isOver, NextGame } from "./GameBits";
import { ConfirmCard, MatchRow, useMatchViews } from "./MatchBits";
import { SeatsCourt } from "./Court";
import { usePlayer } from "./store";
import { Button, plural } from "./ui";

export function MatchesTab() {
  const { snap, open, setTab } = usePlayer();
  const views = useMatchViews(snap.matches);
  const toConfirm = views.filter((v) => v.toConfirm);
  const contested = views.filter((v) => v.match.status === "rejected" && v.match.createdBy === snap.me.id);
  const recent = views.filter((v) => !v.toConfirm && v.match.status !== "rejected");
  const mine = snap.games.filter(amIn);
  const finished = mine.filter((g) => isOver(g));
  const upcoming = mine.filter((g) => !isOver(g));
  const invitations = snap.games.filter((g) => !amIn(g));

  const daily = snap.training.answers.filter((a) => a.isDaily);
  const doneToday = daily.some((a) => a.day === snap.today);
  const streak = streakOf(daily.map((a) => a.day), snap.today);

  const title = toConfirm.length
    ? toConfirm.length > 1 ? `${toConfirm.length} scores à confirmer` : "Un score à confirmer"
    : upcoming[0] ? `Tu joues ${whenLabel(upcoming[0].startsAt)}` : finished.length ? "Alors, qui a gagné ?" : "On rejoue quand ?";

  return (
    <>
      <Header title={title} eyebrow={`Salut ${snap.me.firstName}`}>
        <div className="pj-head-actions">
          <Button tone="ball" onClick={() => open({ type: "new-game" })}><CalendarPlus size={20} /> Proposer un match</Button>
          <Button tone="line" onClick={() => open({ type: "score" })}><Plus size={20} /> Ajouter un score</Button>
        </div>
      </Header>
      <div className="pj-body">
        {toConfirm.map((v) => <ConfirmCard key={v.match.id} view={v} />)}
        {contested.map((v) => (
          <article key={v.match.id} className="pj-confirm">
            <h3>Ton score a été contesté</h3>
            <small>Mettez-vous d&apos;accord, puis note-le à nouveau.</small>
            <div className="pj-actions"><Button tone="court" onClick={() => open({ type: "match", id: v.match.id })}>Voir le score</Button></div>
          </article>
        ))}
        {finished.map((g) => <FinishedGame key={g.id} game={g} />)}
        {invitations.map((g) => <Invitation key={g.id} game={g} />)}

        {upcoming.length ? (
          upcoming.map((g) => <NextGame key={g.id} game={g} />)
        ) : (
          <button type="button" className="pj-next is-empty" onClick={() => open({ type: "new-game" })}>
            <SeatsCourt seats={[{ name: snap.me.firstName, avatar: snap.me.avatar, me: true }, null, null, null]} label="Toi et trois places libres" />
            <span className="pj-next-empty">
              <strong>Trois places à remplir</strong>
              <span>Choisis un créneau. Tes amis répondent depuis WhatsApp, sans installer l&apos;app.</span>
            </span>
          </button>
        )}

        {!doneToday && (
          <button type="button" className="pj-teaser" onClick={() => setTab("progresser")}>
            <span>
              <strong>{situationOfDay(snap.today).title}</strong>
              <small>{streak > 0 ? `Ta situation du jour. Série en cours : ${plural(streak, "jour")}` : "Ta situation du jour, en une minute"}</small>
            </span>
            <ArrowRight size={22} />
          </button>
        )}

        <section>
          <div className="pj-title">
            <h2>Derniers matchs</h2>
            {recent.length > 3 && <button type="button" className="pj-link" onClick={() => open({ type: "history" })}>Tout voir</button>}
          </div>
          {recent.length ? (
            <div className="pj-list">{recent.slice(0, 3).map((v) => <MatchRow key={v.match.id} view={v} onOpen={() => open({ type: "match", id: v.match.id })} />)}</div>
          ) : (
            <p className="pj-empty">Ton dernier match compte aussi : ajoute son score, ton niveau et ton classement démarrent tout de suite.</p>
          )}
        </section>
      </div>
    </>
  );
}
