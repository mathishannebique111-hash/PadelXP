"use client";

import { Search, UserPlus, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { isAnonymous, listNames, resolveMatch, scoreMessage, setFrom, setWinner, shortName, superTieBreakFrom, viewMatch, type SetScore, type Side } from "@/lib/player/rules";
import type { MatchCard, PlayerIdentity } from "@/lib/player/types";
import { api, shareUrl } from "../api";
import { Score } from "../MatchBits";
import { usePlayer, type Prefill, type SheetState } from "../store";
import { Avatar, Button, Chip, Sheet, WhatsAppLink } from "../ui";

type Person = Prefill;
type Slot = 0 | 1 | 2;
const SLOT_LABELS = ["Ton partenaire", "Adversaire", "Adversaire"] as const;
const samePerson = (a: Person, b: Person) => (a.key && b.key ? a.key === b.key : a.name.toLowerCase() === b.name.toLowerCase());

export function ScoreSheet({ state, onClose, closing, nested }: { state: Extract<SheetState, { type: "score" }>; onClose: () => void; closing?: boolean; nested?: boolean }) {
  const { snap, patch, refresh, toast, open, askPush } = usePlayer();
  const [slots, setSlots] = useState<(Person | null)[]>([state.partner ?? null, state.opponents?.[0] ?? null, state.opponents?.[1] ?? null]);
  const [active, setActive] = useState<Slot>(0);
  const [sets, setSets] = useState<SetScore[]>([]);
  const [ledBy, setLedBy] = useState<Side | null>(null);
  const [oneSet, setOneSet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<MatchCard | null>(null);

  const fromGame = (state.people?.length ?? 0) === 3;
  const ready = slots.every(Boolean);

  /* Dans une partie à 4 inscrits, choisir son partenaire suffit : les deux autres sont en face. */
  const pick = (person: Person) => {
    if (fromGame && active === 0) {
      const rest = state.people!.filter((p) => !samePerson(p, person));
      setSlots([person, rest[0], rest[1]]);
      return;
    }
    const next = slots.map((s, i) => (i === active ? person : s && samePerson(s, person) ? null : s));
    setSlots(next);
    const empty = next.findIndex((s) => !s);
    if (empty >= 0) setActive(empty as Slot);
  };

  const result = resolveMatch(sets, ledBy);
  const finished = sets.length > 0 && !("error" in result) && (sets.length > 1 || oneSet);

  const save = async () => {
    if (!ready || !finished) return;
    setBusy(true);
    const ref = (p: Person) => ({ key: p.key, name: p.key ? null : p.name });
    const res = await api<{ match: MatchCard }>("POST", "/api/app/matches", {
      partner: ref(slots[0]!), opponents: [ref(slots[1]!), ref(slots[2]!)], sets, ledBy, gameId: state.gameId ?? null,
    });
    setBusy(false);
    if (!res.ok) return toast(res.error);
    setSaved(res.match);
    patch((s) => ({ ...s, matches: [res.match, ...s.matches], games: s.games.filter((g) => g.id !== state.gameId) }));
    askPush();
    void refresh();
  };

  if (saved) return <Saved match={saved} onClose={onClose} closing={closing} onNote={(key, name) => open({ type: "player", playerKey: key, name })} />;

  const footer = ready ? (
    <Button tone="ball" wide disabled={!finished} busy={busy} onClick={save}>
      {finished && !("error" in result) ? `Noter la ${result.winner === "us" ? "victoire" : "défaite"}` : "Entre le score"}
    </Button>
  ) : undefined;

  return (
    <Sheet title="Ajouter un score" onClose={onClose} closing={closing} nested={nested} footer={footer}>
      <div className="pj-teams">
        <div>
          <Seat person={{ key: snap.me.key, name: snap.me.firstName, avatar: snap.me.avatar }} me />
          <Seat person={slots[0]} active={!ready && active === 0} placeholder="Partenaire" onClick={() => { setSlots((s) => (fromGame ? [null, null, null] : [null, s[1], s[2]])); setActive(0); }} />
        </div>
        <span>contre</span>
        <div>
          {([1, 2] as const).map((i) => (
            <Seat key={i} person={slots[i]} active={!ready && active === i} placeholder="Adversaire" onClick={() => { setSlots((s) => s.map((x, k) => (k === i ? null : x))); setActive(i); }} />
          ))}
        </div>
      </div>

      {ready ? (
        <SetsEditor sets={sets} setSets={setSets} ledBy={ledBy} setLedBy={setLedBy} oneSet={oneSet} setOneSet={setOneSet} />
      ) : (
        <PeoplePicker key={active} label={fromGame ? "Avec qui tu jouais ?" : active === 0 ? "Avec qui tu jouais ?" : slots[active === 1 ? 2 : 1] ? "Et contre qui d'autre ?" : "Contre qui ?"} hint={SLOT_LABELS[active]} only={state.people?.length ? state.people : undefined} taken={slots.filter((s): s is Person => !!s)} onPick={pick} />
      )}
    </Sheet>
  );
}

function Seat({ person, me, active, placeholder, onClick }: { person: Person | null; me?: boolean; active?: boolean; placeholder?: string; onClick?: () => void }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag className={`pj-seat ${active ? "is-active" : ""} ${person ? "" : "is-empty"}`} onClick={onClick} {...(onClick ? { type: "button" as const, "aria-label": person ? `Changer ${person.name}` : placeholder } : {})}>
      {person ? <Avatar name={person.name} src={person.avatar} size={46} tone={me ? "me" : undefined} /> : <span className="pj-avatar is-ghost" style={{ width: 46, height: 46 }}><UserPlus size={20} /></span>}
      <span>{me ? "Toi" : person ? person.name : placeholder}</span>
    </Tag>
  );
}

// ------------------------------------------------------------
// Joueurs
// ------------------------------------------------------------
export function PeoplePicker({ label, hint, only, taken, onPick }: { label: string; hint: string; only?: Person[]; taken: Person[]; onPick: (p: Person) => void }) {
  const { snap } = usePlayer();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<PlayerIdentity[]>([]);
  const input = useRef<HTMLInputElement>(null);

  // Ceux avec qui on joue le plus souvent d'abord
  const friends = useMemo(() => {
    const seen = new Map<string, { person: Person; n: number }>();
    for (const m of snap.matches) for (const p of m.players) {
      if (p.key === snap.me.key || isAnonymous(p)) continue;
      const row = seen.get(p.key) ?? { person: { key: p.key, name: shortName(p, m.players), avatar: p.avatar }, n: 0 };
      row.n++;
      seen.set(p.key, row);
    }
    for (const c of snap.circle) if (c.key !== snap.me.key && !seen.has(c.key)) seen.set(c.key, { person: { key: c.key, name: shortName(c, snap.circle), avatar: c.avatar }, n: 0 });
    return [...seen.values()].sort((a, b) => b.n - a.n).map((r) => r.person);
  }, [snap]);

  const q = query.trim();
  useEffect(() => {
    if (q.length < 2) return setFound([]);
    let live = true;
    const t = setTimeout(async () => {
      const res = await api<{ players: PlayerIdentity[] }>("GET", `/api/app/players?q=${encodeURIComponent(q)}`);
      if (live && res.ok) setFound(res.players);
    }, 220);
    return () => { live = false; clearTimeout(t); };
  }, [q]);

  const free = (p: Person) => !taken.some((t) => samePerson(t, p));
  const matches = (p: Person) => !q || p.name.toLowerCase().startsWith(q.toLowerCase());
  const base = only ? [...only, ...friends.filter((f) => !only.some((o) => samePerson(o, f)))] : friends;
  const rows = base.filter((p) => free(p) && matches(p)).slice(0, q ? 5 : 16);
  const registered = found.filter((p) => !base.some((s) => s.key === p.key) && free({ key: p.key, name: p.firstName }));
  const exact = rows.some((p) => p.name.toLowerCase() === q.toLowerCase());

  const choose = (p: Person) => {
    onPick(p);
    setQuery("");
  };

  return (
    <section className="pj-picker" aria-label={hint}>
      <h3>{label}</h3>
      {/* La recherche est au-dessus : ses résultats restent visibles quand le clavier est ouvert */}
      <form className="pj-search" onSubmit={(e) => { e.preventDefault(); if (rows.length) choose(rows[0]); else if (q.length > 1) choose({ key: null, name: q }); }}>
        <Search size={19} aria-hidden="true" />
        <input ref={input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={base.length ? "Chercher ou ajouter un prénom" : "Écris son prénom"} aria-label="Prénom du joueur" autoCapitalize="words" autoComplete="off" autoCorrect="off" maxLength={40} enterKeyHint="done" />
        {query && <button type="button" onClick={() => { setQuery(""); input.current?.focus(); }} aria-label="Effacer"><X size={18} /></button>}
      </form>
      {q ? (
        <div className="pj-list">
          {rows.map((p) => (
            <button key={p.key ?? p.name} type="button" className="pj-row" onClick={() => choose(p)}>
              <Avatar name={p.name} src={p.avatar} size={40} />
              <span className="pj-row-main"><strong>{p.name}</strong></span>
            </button>
          ))}
          {registered.map((p) => (
            <button key={p.key} type="button" className="pj-row" onClick={() => choose({ key: p.key, name: p.firstName, avatar: p.avatar })}>
              <Avatar name={p.firstName} src={p.avatar} size={40} />
              <span className="pj-row-main"><strong>{p.firstName} {p.lastName}</strong><small>sur PadelXP{p.level !== null ? `, niveau ${p.level.toFixed(1).replace(".", ",")}` : ""}</small></span>
            </button>
          ))}
          {q.length > 1 && !exact && (
            <button type="button" className="pj-row" onClick={() => choose({ key: null, name: q })}>
              <span className="pj-avatar is-ghost" style={{ width: 40, height: 40 }}><UserPlus size={18} /></span>
              <span className="pj-row-main"><strong>Ajouter « {q} »</strong><small>même sans compte PadelXP</small></span>
            </button>
          )}
        </div>
      ) : rows.length > 0 && (
        <div className="pj-faces">
          {rows.map((p) => (
            <button key={p.key ?? p.name} type="button" onClick={() => choose(p)}>
              <Avatar name={p.name} src={p.avatar} size={54} />
              <span>{p.name}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

// ------------------------------------------------------------
// Sets : qui l'a gagné, puis les jeux du perdant. Un score impossible ne peut pas être saisi.
// ------------------------------------------------------------
type Decider = "set" | "super" | "stopped";

function SetsEditor({ sets, setSets, ledBy, setLedBy, oneSet, setOneSet }: { sets: SetScore[]; setSets: (s: SetScore[]) => void; ledBy: Side | null; setLedBy: (s: Side | null) => void; oneSet: boolean; setOneSet: (b: boolean) => void }) {
  const [winner, setWinnerOf] = useState<Side | null>(null);
  const [decider, setDecider] = useState<Decider | null>(null);
  const split = sets.length === 2 && setWinner(sets[0]) !== setWinner(sets[1]);
  const over = oneSet || sets.length === 3 || (sets.length === 2 && !split) || (split && decider === "stopped" && !!ledBy);

  const back = (index: number) => {
    setSets(sets.slice(0, index));
    setWinnerOf(null);
    setDecider(null);
    setLedBy(null);
    setOneSet(false);
  };
  const add = (loser: number) => {
    if (!winner) return;
    setSets([...sets, decider === "super" ? superTieBreakFrom(winner, loser) : setFrom(winner, loser)]);
    setWinnerOf(null);
  };

  const question = sets.length === 0 ? "Le premier set ?" : sets.length === 1 ? "Le deuxième ?" : decider === "super" ? "Le super tie-break ?" : "Le troisième ?";
  const superMode = decider === "super";

  return (
    <section className="pj-sets">
      {sets.length > 0 && (
        <div className="pj-sets-done">
          {sets.map((s, i) => (
            <button key={i} type="button" className={setWinner(s) === "us" ? "won" : "lost"} onClick={() => back(i)} aria-label={`Set ${i + 1} : ${s.us} à ${s.them}. Toucher pour corriger`}>{s.us}<i>-</i>{s.them}</button>
          ))}
          {split && decider === "stopped" && ledBy && <button type="button" className={`is-text ${ledBy === "us" ? "won" : "lost"}`} onClick={() => setLedBy(null)}>{ledBy === "us" ? "vous meniez" : "ils menaient"}</button>}
        </div>
      )}

      {!over && split && !decider && (
        <>
          <h3>Un set partout. Et ensuite ?</h3>
          <div className="pj-stack">
            <Button tone="soft" wide onClick={() => setDecider("super")}>Super tie-break</Button>
            <Button tone="soft" wide onClick={() => setDecider("set")}>Un troisième set</Button>
            <Button tone="soft" wide onClick={() => setDecider("stopped")}>L&apos;heure a sonné avant la fin</Button>
          </div>
        </>
      )}

      {!over && split && decider === "stopped" && (
        <>
          <h3>Qui menait à la fin ?</h3>
          <div className="pj-two">
            <Button tone="soft" onClick={() => setLedBy("us")}>Nous</Button>
            <Button tone="soft" onClick={() => setLedBy("them")}>Eux</Button>
          </div>
        </>
      )}

      {!over && (!split || decider === "set" || decider === "super") && (
        <>
          <h3>{question}</h3>
          <div className="pj-two">
            <button type="button" className="pj-side is-won" aria-pressed={winner === "us"} onClick={() => setWinnerOf("us")}>Gagné</button>
            <button type="button" className="pj-side is-lost" aria-pressed={winner === "them"} onClick={() => setWinnerOf("them")}>Perdu</button>
          </div>
          <div className={`pj-games ${winner ? "" : "is-waiting"}`} aria-hidden={!winner}>
            <p>{winner === null ? "Dis d'abord qui l'a gagné" : superMode ? (winner === "us" ? "Combien de points pour eux ?" : "Combien de points pour vous ?") : winner === "us" ? "Combien de jeux pour eux ?" : "Combien de jeux pour vous ?"}</p>
            <div className={superMode ? "is-super" : ""}>
              {Array.from({ length: superMode ? 10 : 7 }, (_, n) => (
                <button key={n} type="button" disabled={!winner} onClick={() => add(n)}>
                  {n}
                  {winner && (superMode ? n > 8 : n > 4) && <small>{superMode ? "11-9" : n === 5 ? "7-5" : "7-6"}</small>}
                </button>
              ))}
            </div>
          </div>
          {sets.length === 1 && !winner && <button type="button" className="pj-link" onClick={() => setOneSet(true)}>On n&apos;a joué qu&apos;un set</button>}
        </>
      )}
      {sets.length > 0 && <small className="pj-help">{over ? "Touche un set pour le corriger." : ""}</small>}
    </section>
  );
}

// ------------------------------------------------------------
// Score noté : l'envoyer pour qu'il compte
// ------------------------------------------------------------
function Saved({ match, onClose, closing, onNote }: { match: MatchCard; onClose: () => void; closing?: boolean; onNote: (key: string, name: string) => void }) {
  const { snap } = usePlayer();
  const view = viewMatch(match, snap.me.key)!;
  const names = (list: typeof view.opponents) => listNames(list.map((p) => shortName(p, match.players)));
  const registered = view.opponents.filter((p) => p.key.startsWith("u:"));
  const text = scoreMessage(view, shareUrl(`/p/score/${match.token}`));
  return (
    <Sheet title={view.won ? "Belle victoire !" : "C'est noté"} onClose={onClose} closing={closing} tone="court"
      footer={
        <div className="pj-stack">
          <WhatsAppLink text={text}>{registered.length ? "L'envoyer aussi sur WhatsApp" : "Envoyer pour confirmation"}</WhatsAppLink>
          <Button tone="line" wide onClick={onClose}>Terminé</Button>
        </div>
      }>
      <div className="pj-saved">
        <Score text={view.score} size="l" />
        <p>{view.mate ? `${view.me.firstName} et ${shortName(view.mate, match.players)}` : view.me.firstName} {view.won ? "battent" : "s'inclinent contre"} {names(view.opponents)}</p>
        <p className="pj-saved-next">
          {registered.length
            ? <>On a prévenu <strong>{names(registered)}</strong>. Une confirmation, et ton classement bouge.</>
            : <>Envoie le lien à <strong>{names(view.opponents)}</strong> : une confirmation, sans installer l&apos;app, et ton classement bouge.</>}
        </p>
        <div className="pj-saved-notes">
          <span>Un détail à retenir pour la prochaine fois ?</span>
          <div className="pj-chips">{view.opponents.filter((o) => !isAnonymous(o)).map((o) => <Chip key={o.key} onClick={() => onNote(o.key, shortName(o, match.players))}>Noter le jeu de {shortName(o, match.players)}</Chip>)}</div>
        </div>
      </div>
    </Sheet>
  );
}
