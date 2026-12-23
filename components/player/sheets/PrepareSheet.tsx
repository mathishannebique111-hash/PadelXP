"use client";

import { useEffect, useState } from "react";
import { buildPlan, type NoteTag } from "@/lib/player/plan";
import type { PlanPlayer } from "@/lib/player/server/details";
import { weakestTheme } from "@/lib/player/training";
import { whenLabel } from "@/lib/player/rules";
import { api } from "../api";
import { usePlayer, type SheetState } from "../store";
import { Avatar, Button, Form, levelText, Sheet } from "../ui";
import { Notes, TallyBar } from "./PlayerSheet";

/** Préparer un match : avec qui, contre qui, et trois ou quatre idées simples à emporter sur le terrain */
export function PrepareSheet({ state, onClose, closing, nested }: { state: Extract<SheetState, { type: "prepare" }>; onClose: () => void; closing?: boolean; nested?: boolean }) {
  const { snap, open, replace } = usePlayer();
  const [players, setPlayers] = useState<PlanPlayer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mate, setMate] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      const res = await api<{ locked: boolean; players: PlanPlayer[] }>("GET", `/api/app/games/plan/${state.game.token}`);
      if (!live) return;
      if (!res.ok) return setError(res.error);
      if (res.locked) return replace({ type: "premium", reason: "prepare" });
      setPlayers(res.players);
      // Le partenaire habituel est proposé d'office
      const usual = res.players.map((p, i) => ({ i, n: p.together.wins + p.together.losses })).sort((a, b) => b.n - a.n)[0];
      if (res.players.length === 3 && usual?.n) setMate(usual.i);
    })();
    return () => { live = false; };
  }, [state.game.token, replace]);

  const opponents = (players ?? []).map((p, i) => ({ ...p, i })).filter((p) => p.i !== mate);
  const known = players?.length === 3 ? mate !== null : true;
  const plan = players && known
    ? buildPlan({ myLevel: snap.me.level, opponents: opponents.map((o) => ({ name: o.name, level: o.level, tags: o.tags, against: o.against })), weakest: weakestTheme(snap.training.answers) })
    : [];
  const setTags = (i: number, tags: NoteTag[]) => setPlayers((l) => l && l.map((p, k) => (k === i ? { ...p, tags } : p)));

  return (
    <Sheet title="Préparer ce match" onClose={onClose} closing={closing} nested={nested} footer={<Button tone="ball" wide onClick={onClose}>C&apos;est clair</Button>}>
      {error ? (
        <div className="pj-blank"><p>{error}</p></div>
      ) : !players ? (
        <div className="pj-loading" aria-label="Chargement"><span /><span /><span /></div>
      ) : (
        <>
          <p className="pj-lead">{whenLabel(state.game.startsAt).replace(/^./, (c) => c.toUpperCase())}{state.game.place ? ` · ${state.game.place}` : ""}</p>
          {players.length === 3 && (
            <section>
              <h3>Avec qui tu joues ?</h3>
              <div className="pj-faces is-pick">
                {players.map((p, i) => (
                  <button key={i} type="button" aria-pressed={mate === i} onClick={() => setMate(i)}>
                    <Avatar name={p.name} src={p.avatar} size={54} />
                    <span>{p.name}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {known && (
            <section className="pj-plan">
              <h3>Ton plan</h3>
              {plan.length ? <ol>{plan.map((t) => <li key={t}>{t}</li>)}</ol> : <p>Note ce que tu sais de tes adversaires juste en dessous : ton plan se construit tout seul.</p>}
            </section>
          )}

          {known && opponents.map((o) => (
            <section key={o.i} className="pj-opponent">
              <div className="pj-id is-small">
                <Avatar name={o.name} src={o.avatar} size={52} />
                <div>
                  <button type="button" className="pj-name" disabled={!o.key} onClick={() => o.key && open({ type: "player", playerKey: o.key, name: o.name })}>{o.name}</button>
                  <p>{o.level !== null ? `niveau ${levelText(o.level)}` : "sans compte"}</p>
                </div>
                <Form results={o.form} />
              </div>
              {o.against.wins + o.against.losses > 0 && <TallyBar label="Contre toi" tally={{ wins: o.against.losses, losses: o.against.wins }} />}
              {o.key ? <Notes playerKey={o.key} tags={o.tags} onChange={(tags) => setTags(o.i, tags)} /> : <p className="pj-help">Tu pourras noter son jeu après votre premier match.</p>}
            </section>
          ))}
        </>
      )}
    </Sheet>
  );
}
