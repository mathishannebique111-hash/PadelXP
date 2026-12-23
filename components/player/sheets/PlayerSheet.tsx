"use client";

import { Lock } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { NOTE_TAGS, type NoteTag } from "@/lib/player/plan";
import { claimMessage, isAnonymous, viewMatch, type Tally } from "@/lib/player/rules";
import type { PlayerSheet as Sheet_ } from "@/lib/player/server/details";
import { api, shareUrl } from "../api";
import { MatchRow } from "../MatchBits";
import { usePlayer, type SheetState } from "../store";
import { Avatar, Button, Chip, Form, levelText, Sheet, WhatsAppLink } from "../ui";

export const TAGS = Object.entries(NOTE_TAGS) as [NoteTag, (typeof NOTE_TAGS)[NoteTag]][];

/** Carnet : ce qu'on a remarqué chez un joueur. Enregistré à chaque touche, visible par soi seul. */
export function Notes({ playerKey, tags, onChange }: { playerKey: string; tags: NoteTag[]; onChange: (tags: NoteTag[]) => void }) {
  const { toast } = usePlayer();
  const toggle = async (tag: NoteTag) => {
    const next = tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag];
    onChange(next);
    const res = await api("PUT", `/api/app/players/${encodeURIComponent(playerKey)}`, { tags: next });
    if (!res.ok) {
      onChange(tags);
      toast(res.error);
    }
  };
  return <div className="pj-chips">{TAGS.map(([key, t]) => <Chip key={key} on={tags.includes(key)} onClick={() => toggle(key)}>{t.label}</Chip>)}</div>;
}

/** Bilan sous forme de barre : victoires d'un côté, défaites de l'autre */
export function TallyBar({ label, tally }: { label: ReactNode; tally: Tally }) {
  const total = tally.wins + tally.losses;
  return (
    <div className="pj-tally">
      <span>{label}</span>
      {total ? (
        <>
          <b>{tally.wins}<small> V</small></b>
          <i aria-hidden="true"><u style={{ width: `${(tally.wins / total) * 100}%` }} /></i>
          <b>{tally.losses}<small> D</small></b>
        </>
      ) : (
        <small>aucun match</small>
      )}
    </div>
  );
}

export function PlayerSheet({ state, onClose, closing, nested }: { state: Extract<SheetState, { type: "player" }>; onClose: () => void; closing?: boolean; nested?: boolean }) {
  const { snap, open } = usePlayer();
  const [sheet, setSheet] = useState<Sheet_ | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await api<{ sheet: Sheet_ }>("GET", `/api/app/players/${encodeURIComponent(state.playerKey)}`);
    if (res.ok) setSheet(res.sheet);
    else setError(res.error);
  }, [state.playerKey]);
  useEffect(() => void load(), [load, snap.me.premium]);

  const p = sheet?.player;
  const tokenMatch = snap.matches.filter((m) => m.token && m.players.some((x) => x.key === state.playerKey));
  const prefill = p ? { key: p.key, name: p.firstName, avatar: p.avatar } : null;

  return (
    <Sheet title={p ? `${p.firstName} ${p.lastName}`.trim() : state.name} onClose={onClose} closing={closing} nested={nested}
      footer={sheet && prefill && !isAnonymous(sheet.player) ? (
        sheet.registered
          ? <Button tone="ball" wide onClick={() => open({ type: "new-game", invite: [prefill.key] })}>Proposer un match à {prefill.name}</Button>
          : tokenMatch.length ? <WhatsAppLink text={claimMessage(prefill.name, tokenMatch.length, shareUrl(`/p/score/${tokenMatch[0].token}`))}>Inviter {prefill.name}</WhatsAppLink> : undefined
      ) : undefined}>
      {error ? (
        <div className="pj-blank"><p>{error}</p></div>
      ) : !sheet || !p ? (
        <div className="pj-loading" aria-label="Chargement"><span /><span /><span /></div>
      ) : (
        <>
          <div className="pj-id">
            <Avatar name={p.firstName} src={p.avatar} size={76} />
            <div>
              {p.level !== null ? <p><b className="pj-num">{levelText(p.level)}</b> de niveau</p> : <p>N&apos;a pas encore de compte</p>}
              {sheet.details && <Form results={sheet.details.form} />}
            </div>
          </div>

          <section>
            <h3 className="pj-sub">Son jeu, d&apos;après toi</h3>
            <Notes playerKey={p.key} tags={sheet.tags} onChange={(tags) => setSheet({ ...sheet, tags })} />
            <p className="pj-help">Personne d&apos;autre ne voit ces notes. Elles préparent ton prochain match.</p>
          </section>

          <section>
            <h3 className="pj-sub">Vous deux</h3>
            {sheet.details ? (
              <>
                <TallyBar label="Face à face" tally={sheet.details.against} />
                <TallyBar label="En équipe" tally={sheet.details.together} />
                <div className="pj-list">
                  {sheet.details.recent.map((m) => {
                    const view = viewMatch(m, snap.me.key);
                    return view && <MatchRow key={m.id} view={view} onOpen={() => open({ type: "match", id: m.id, match: m })} />;
                  })}
                </div>
              </>
            ) : sheet.played.against + sheet.played.together === 0 ? (
              <p className="pj-empty">Vous n&apos;avez pas encore joué ensemble.</p>
            ) : (
              <button type="button" className="pj-lock" onClick={() => open({ type: "premium", reason: "duels" })}>
                <Lock size={20} />
                <span><strong>Qui mène entre vous ?</strong><small>{sheet.played.against} match{sheet.played.against > 1 ? "s" : ""} face à face, {sheet.played.together} en équipe</small></span>
              </button>
            )}
          </section>
        </>
      )}
    </Sheet>
  );
}
