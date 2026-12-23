"use client";

import { useEffect, useMemo, useState } from "react";
import { viewMatch, type MatchView, type PersonTally } from "@/lib/player/rules";
import type { MatchCard } from "@/lib/player/types";
import { api } from "../api";
import { MatchRow } from "../MatchBits";
import { usePlayer } from "../store";
import { Avatar, Button, Sheet } from "../ui";
import { TallyBar } from "./PlayerSheet";

type History = { matches: MatchCard[]; people: { partners: PersonTally[]; opponents: PersonTally[] } | null };

function useHistory() {
  const { toast } = usePlayer();
  const [data, setData] = useState<History | null>(null);
  useEffect(() => {
    let live = true;
    void api<History>("GET", "/api/app/matches").then((res) => {
      if (!live) return;
      if (res.ok) setData(res);
      else toast(res.error);
    });
    return () => { live = false; };
  }, [toast]);
  return data;
}

const monthOf = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "Europe/Paris" });

export function HistorySheet({ onClose, closing, nested }: { onClose: () => void; closing?: boolean; nested?: boolean }) {
  const { snap, open } = usePlayer();
  const data = useHistory();
  // Les derniers matchs sont déjà connus : on les montre sans attendre
  const matches = data?.matches ?? snap.matches;
  const months = useMemo(() => {
    const groups = new Map<string, MatchView[]>();
    for (const m of matches) {
      const v = viewMatch(m, snap.me.key);
      if (v) groups.set(monthOf(m.playedAt), [...(groups.get(monthOf(m.playedAt)) ?? []), v]);
    }
    return [...groups];
  }, [matches, snap.me.key]);

  return (
    <Sheet title="Tous mes matchs" onClose={onClose} closing={closing} nested={nested}>
      {months.length ? months.map(([month, views]) => {
        const done = views.filter((v) => v.match.status === "confirmed");
        return (
          <section key={month}>
            <div className="pj-title"><h2 className="pj-cap">{month}</h2>{done.length > 0 && <small>{done.filter((v) => v.won).length} V, {done.filter((v) => !v.won).length} D</small>}</div>
            <div className="pj-list">{views.map((v) => <MatchRow key={v.match.id} view={v} onOpen={() => open({ type: "match", id: v.match.id, match: v.match })} />)}</div>
          </section>
        );
      }) : (
        <div className="pj-blank"><p>Aucun match noté pour l&apos;instant.</p><Button tone="ball" onClick={() => open({ type: "score" })}>Ajouter mon dernier match</Button></div>
      )}
    </Sheet>
  );
}

/** Avec qui je gagne, contre qui je perds (Premium) */
export function DuelsSheet({ onClose, closing, nested }: { onClose: () => void; closing?: boolean; nested?: boolean }) {
  const { open } = usePlayer();
  const data = useHistory();
  const list = (title: string, rows: PersonTally[]) => rows.length > 0 && (
    <section>
      <h3 className="pj-sub">{title}</h3>
      <ul className="pj-duels">
        {rows.slice(0, 12).map((r) => (
          <li key={r.player.key}>
            <button type="button" onClick={() => open({ type: "player", playerKey: r.player.key, name: r.player.firstName })}>
              <Avatar name={r.player.firstName} src={r.player.avatar} size={40} />
              <TallyBar label={`${r.player.firstName} ${r.player.lastName}`.trim()} tally={r} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
  return (
    <Sheet title="Avec qui je gagne" onClose={onClose} closing={closing} nested={nested}>
      {!data ? <div className="pj-loading" aria-label="Chargement"><span /><span /><span /></div>
        : data.people && data.people.partners.length + data.people.opponents.length > 0
          ? <>{list("Avec eux", data.people.partners)}{list("Contre eux", data.people.opponents)}</>
          : <div className="pj-blank"><p>Tes bilans apparaîtront après ton premier match confirmé.</p></div>}
    </Sheet>
  );
}
