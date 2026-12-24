"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SHOW_CLUBS } from "@/lib/player/features";
import { addDays, parisHour, parisTime, parisDay, shortName } from "@/lib/player/rules";
import type { GameCard } from "@/lib/player/types";
import { api } from "../api";
import { usePlayer, type SheetState } from "../store";
import { Avatar, Button, Sheet } from "../ui";

const DAYS_AHEAD = 21;
const HOURS = Array.from({ length: 32 }, (_, i) => `${String(7 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const PLACE_KEY = "pj-lieux";

/** Derniers lieux joués sur ce téléphone, simple confort : rien n'en dépend */
function savedPlaces(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(PLACE_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string").slice(0, 5) : [];
  } catch {
    return [];
  }
}

export function NewGameSheet({ state, onClose, closing, nested }: { state: Extract<SheetState, { type: "new-game" }>; onClose: () => void; closing?: boolean; nested?: boolean }) {
  const { snap, patch, replace, refresh, toast, askPush } = usePlayer();
  const edit = state.edit;
  // Tard le soir, il ne reste plus de créneau aujourd'hui : on part sur demain
  const [day, setDay] = useState(() => (edit ? parisDay(new Date(edit.startsAt)) : parisTime(snap.today, "21:00").getTime() > Date.now() ? snap.today : addDays(snap.today, 1)));
  const [hour, setHour] = useState<string | null>(edit ? parisHour(edit.startsAt) : null);
  const [place, setPlace] = useState(edit?.place ?? "");
  const [invite, setInvite] = useState<string[]>(state.invite ?? []);
  const [places, setPlaces] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const strip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPlaces([...new Set([...savedPlaces(), ...(SHOW_CLUBS && snap.me.clubName ? [snap.me.clubName] : [])])]);
  }, [snap.me.clubName]);

  // On joue surtout le soir : la liste s'ouvre sur 18 h, ou sur l'heure déjà choisie
  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>(`[data-hour="${hour ?? "18:00"}"]`);
    if (el && strip.current) strip.current.scrollLeft = el.offsetLeft - 16;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const days = useMemo(
    () => Array.from({ length: DAYS_AHEAD }, (_, i) => {
      const d = addDays(snap.today, i);
      const date = new Date(`${d}T12:00:00Z`);
      const f = (o: Intl.DateTimeFormatOptions) => date.toLocaleDateString("fr-FR", { timeZone: "UTC", ...o }).replace(".", "");
      return { value: d, top: i === 0 ? "auj." : i === 1 ? "demain" : f({ weekday: "short" }), day: f({ day: "numeric" }), month: f({ month: "short" }) };
    }),
    [snap.today],
  );
  const friends = snap.circle.filter((c) => c.key.startsWith("u:") && c.key !== snap.me.key);
  const past = (h: string) => parisTime(day, h).getTime() < Date.now() - 5 * 60_000;
  const ready = !!hour && !past(hour);

  const submit = async () => {
    if (!hour) return;
    setBusy(true);
    const startsAt = parisTime(day, hour).toISOString();
    const res = edit
      ? await api<{ game: GameCard }>("PATCH", `/api/app/games/${edit.id}`, { action: "update", startsAt, place })
      : await api<{ game: GameCard }>("POST", "/api/app/games", { startsAt, place, invite });
    setBusy(false);
    if (!res.ok) return toast(res.error);
    if (place.trim()) {
      try {
        localStorage.setItem(PLACE_KEY, JSON.stringify([place.trim(), ...savedPlaces().filter((p) => p !== place.trim())].slice(0, 5)));
      } catch { /* stockage indisponible : sans conséquence */ }
    }
    patch((s) => ({ ...s, games: [...s.games.filter((g) => g.id !== res.game.id), res.game].sort((a, b) => a.startsAt.localeCompare(b.startsAt)) }));
    if (edit) onClose();
    else {
      replace({ type: "game", id: res.game.id, created: true });
      askPush();
    }
    void refresh();
  };

  return (
    <Sheet title={edit ? "Modifier le match" : "Proposer un match"} onClose={onClose} closing={closing} nested={nested}
      footer={<Button tone="ball" wide disabled={!ready} busy={busy} onClick={submit}>{edit ? "Enregistrer" : ready ? "Créer le match" : "Choisis une heure"}</Button>}>
      <section>
        <h3>Quel jour ?</h3>
        <div className="pj-strip" role="group" aria-label="Jour du match">
          {days.map((d) => (
            <button key={d.value} type="button" className="pj-day" aria-pressed={d.value === day} onClick={() => setDay(d.value)}>
              <small>{d.top}</small><b>{d.day}</b><small>{d.month}</small>
            </button>
          ))}
        </div>
      </section>
      <section>
        <h3>À quelle heure ?</h3>
        <div className="pj-strip" ref={strip} role="group" aria-label="Heure du match">
          {HOURS.map((h) => (
            <button key={h} type="button" data-hour={h} className="pj-hour" aria-pressed={h === hour} disabled={past(h)} onClick={() => setHour(h)}>{h.replace(":", " h ").replace(" 00", "")}</button>
          ))}
        </div>
      </section>
      <section>
        <h3>Où ? <small>facultatif</small></h3>
        <input className="pj-input" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Nom du club, numéro de piste" aria-label="Lieu du match" maxLength={80} autoComplete="off" enterKeyHint="done" />
        {!place && places.length > 0 && <div className="pj-chips">{places.map((p) => <button key={p} type="button" className="pj-chip" onClick={() => setPlace(p)}>{p}</button>)}</div>}
      </section>
      {!edit && friends.length > 0 && (
        <section>
          <h3>Prévenir dans l&apos;app <small>facultatif</small></h3>
          <div className="pj-faces is-pick">
            {friends.map((f) => {
              const on = invite.includes(f.key);
              return (
                <button key={f.key} type="button" aria-pressed={on} onClick={() => setInvite((l) => (on ? l.filter((k) => k !== f.key) : [...l, f.key]))}>
                  <Avatar name={f.firstName} src={f.avatar} size={54} />
                  <span>{shortName(f, friends)}</span>
                </button>
              );
            })}
          </div>
          <p className="pj-help">Les autres prendront leur place avec le lien WhatsApp, à l&apos;étape suivante.</p>
        </section>
      )}
    </Sheet>
  );
}
