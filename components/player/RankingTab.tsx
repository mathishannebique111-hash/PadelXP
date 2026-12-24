"use client";

import { ChevronLeft, ChevronRight, Gift } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { SHOW_CLUBS } from "@/lib/player/features";
import { claimMessage, gapLine, monthRange, ofMonth, rankingMessage, rankOf, shortName, whatsappUrl } from "@/lib/player/rules";
import type { ClubRow, ClubSeason } from "@/lib/player/server/details";
import type { CircleRow } from "@/lib/player/types";
import { api, shareUrl } from "./api";
import { Header } from "./Header";
import { usePlayer } from "./store";
import { Avatar, Button, plural, Segmented, WhatsAppLink } from "./ui";

type Club = { club: { name: string } | null; season: ClubSeason; period: string; rows: ClubRow[] };
const MAX_MONTHS_BACK = -11;

export function RankingTab() {
  const { snap } = usePlayer();
  const [view, setView] = useState<"bande" | "club">("bande");
  const hasClub = SHOW_CLUBS && !!snap.me.clubId;
  const rank = rankOf(snap.circle, snap.me.key);
  const month = monthRange(snap.today).label;

  const title = snap.circle.length < 2 ? "Ta bande se forme toute seule" : rank === 1 ? "Tu mènes ta bande" : rank ? `Tu es ${rank}e de ta bande` : `Ta place est à prendre`;

  return (
    <>
      <Header title={view === "club" && snap.me.clubName ? snap.me.clubName : title} eyebrow={view === "club" ? "Classement du club" : `Classement ${ofMonth(month)}`}>
        {view === "bande" && gapLine(snap.circle, snap.me.key) && <p className="pj-head-note">{gapLine(snap.circle, snap.me.key)}</p>}
        {hasClub && <Segmented value={view} onChange={setView} label="Classement affiché" options={[{ value: "bande", label: "Ma bande" }, { value: "club", label: "Mon club" }]} />}
      </Header>
      <div className="pj-body">
        {view === "bande" ? <Circle /> : <ClubBoard />}
        {SHOW_CLUBS && !hasClub && <JoinClub />}
      </div>
    </>
  );
}

// ------------------------------------------------------------
// Ma bande : tous ceux avec qui on a joué ces six derniers mois
// ------------------------------------------------------------
function Circle() {
  const { snap, open, toast } = usePlayer();
  const [shift, setShift] = useState(0);
  const [past, setPast] = useState<Record<number, CircleRow[]>>({});
  const rows = shift === 0 ? snap.circle : past[shift];
  const label = monthRange(snap.today, shift).label;

  const go = async (to: number) => {
    setShift(to);
    if (to === 0 || past[to]) return;
    const res = await api<{ circle: CircleRow[] }>("GET", `/api/app/ranking?mois=${to}`);
    if (!res.ok) {
      toast(res.error);
      setShift(0);
    } else setPast((p) => ({ ...p, [to]: res.circle }));
  };

  if (snap.circle.length < 2) {
    return (
      <div className="pj-blank">
        <p>Tous ceux avec qui tu joues apparaissent ici, même sans compte. Chaque mois, on repart de zéro.</p>
        <p>Une victoire rapporte 10 points, une défaite 3.</p>
        <Button tone="ball" onClick={() => open({ type: "score" })}>Ajouter mon dernier match</Button>
      </div>
    );
  }

  const played = rows?.filter((r) => r.wins + r.losses > 0) ?? [];
  const waiting = rows?.filter((r) => r.wins + r.losses === 0) ?? [];

  return (
    <section>
      <div className="pj-title">
        <h2 className="pj-cap">{label}</h2>
        <span className="pj-stepper">
          <button type="button" className="pj-icon" onClick={() => go(shift - 1)} disabled={shift <= MAX_MONTHS_BACK} aria-label="Mois précédent"><ChevronLeft size={22} /></button>
          <button type="button" className="pj-icon" onClick={() => go(shift + 1)} disabled={shift === 0} aria-label="Mois suivant"><ChevronRight size={22} /></button>
        </span>
      </div>

      {!rows ? (
        <div className="pj-loading" aria-label="Chargement"><span /><span /><span /></div>
      ) : (
        <>
          {!played.length && <p className="pj-empty">{shift === 0 ? "Personne n'a encore marqué ce mois-ci. Le premier match confirmé prend la tête." : "Aucun match confirmé ce mois-là."}</p>}
          {played.length > 0 && (
            <ol className="pj-rank">
              {played.map((r) => <CircleLine key={r.key} row={r} rows={rows} />)}
            </ol>
          )}
          {waiting.length > 0 && shift === 0 && (
            <>
              <h3 className="pj-sub">Pas encore joué ce mois-ci</h3>
              <ol className="pj-rank is-quiet">{waiting.map((r) => <CircleLine key={r.key} row={r} rows={rows} />)}</ol>
            </>
          )}
          {played.length > 1 && <WhatsAppLink text={rankingMessage(label, rows, shareUrl("/download?de=classement"))}>Envoyer le classement au groupe</WhatsAppLink>}
        </>
      )}
    </section>
  );
}

function CircleLine({ row, rows }: { row: CircleRow; rows: CircleRow[] }) {
  const { snap, open } = usePlayer();
  const me = row.key === snap.me.key;
  const guest = row.key.startsWith("g:");
  const name = me ? "Toi" : shortName(row, rows);
  const rank = rankOf(rows, row.key);

  // L'invitation passe par un match où cet ami figure : il y retrouve son prénom et ses points
  const shared = guest ? snap.matches.filter((m) => m.token && m.players.some((p) => p.key === row.key)) : [];
  const invite = shared.length ? claimMessage(row.firstName, shared.length, shareUrl(`/p/score/${shared[0].token}`)) : null;

  return (
    <li className={me ? "is-me" : ""}>
      <button type="button" onClick={() => open(me ? { type: "me" } : { type: "player", playerKey: row.key, name: row.firstName })}>
        <b>{rank ?? "–"}</b>
        <Avatar name={me ? snap.me.firstName : row.firstName} src={row.avatar} size={42} tone={me ? "me" : undefined} />
        <span className="pj-row-main">
          <strong>{name}</strong>
          <small>{row.wins + row.losses ? `${plural(row.wins, "victoire")}, ${plural(row.losses, "défaite")}` : guest ? "sans compte" : "0 match"}</small>
        </span>
        {rank !== null && <span className="pj-points">{row.points}<small> pts</small></span>}
      </button>
      {invite && <a className="pj-pill" href={whatsappUrl(invite)} target="_blank" rel="noopener noreferrer" aria-label={`Inviter ${row.firstName} sur WhatsApp`}>Inviter</a>}
    </li>
  );
}

// ------------------------------------------------------------
// Mon club
// ------------------------------------------------------------
function ClubBoard() {
  const { snap, open } = usePlayer();
  const [data, setData] = useState<Club | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const res = await api<Club>("GET", "/api/app/ranking");
    if (res.ok) setData(res);
    else setError(res.error);
  }, []);
  // Le classement se recharge après chaque match confirmé
  useEffect(() => void load(), [load, snap.me.matchCount]);

  if (error) return <div className="pj-blank"><p>{error}</p><Button tone="soft" onClick={load}>Réessayer</Button></div>;
  if (!data) return <div className="pj-loading" aria-label="Chargement"><span /><span /><span /></div>;

  const mine = data.rows.find((r) => r.key === snap.me.key);
  const top = data.rows.filter((r) => r.wins + r.losses + r.points > 0).slice(0, 50);
  const line = (r: ClubRow) => {
    const me = r.key === snap.me.key;
    return (
      <li key={r.key} className={me ? "is-me" : ""}>
        <button type="button" onClick={() => open(me ? { type: "me" } : { type: "player", playerKey: r.key, name: r.name.split(" ")[0] })}>
          <b>{r.wins + r.losses + r.points > 0 ? r.rank : "–"}</b>
          <Avatar name={r.name} src={r.avatar} size={42} tone={me ? "me" : undefined} />
          <span className="pj-row-main"><strong>{me ? "Toi" : r.name}</strong><small>{plural(r.wins, "victoire")}, {plural(r.losses, "défaite")}</small></span>
          <span className="pj-points">{r.points}<small> pts</small></span>
        </button>
      </li>
    );
  };

  return (
    <section>
      <div className="pj-title"><h2 className="pj-cap">{data.period}</h2>{data.season && <small>jusqu&apos;au {new Date(`${data.season.endsAt}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" })}</small>}</div>
      {!!data.season?.rewards.length && (
        <ul className="pj-rewards">
          {data.season.rewards.map((r) => <li key={r.rank}><Gift size={18} aria-hidden="true" /><span><strong>{r.rank === 1 ? "1re place" : `${r.rank}e place`}</strong> {r.label}</span></li>)}
        </ul>
      )}
      {top.length ? <ol className="pj-rank">{top.map(line)}{mine && !top.includes(mine) && line(mine)}</ol> : <p className="pj-empty">Aucun match confirmé pour l&apos;instant. La première place est libre.</p>}
    </section>
  );
}

/** Rejoindre son club avec le code affiché à l'accueil */
function JoinClub() {
  const { refresh, toast } = usePlayer();
  const [openForm, setOpenForm] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    const res = await api<{ club: string }>("POST", "/api/app/club", { code });
    if (res.ok) {
      toast(`Bienvenue au club ${res.club}`);
      await refresh();
    } else toast(res.error);
    setBusy(false);
  };
  if (!openForm) return <button type="button" className="pj-link is-center" onClick={() => setOpenForm(true)}>Ton club utilise PadelXP ? Entre son code</button>;
  return (
    <form className="pj-inline" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <input className="pj-input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code du club" aria-label="Code du club" autoCapitalize="characters" autoComplete="off" maxLength={40} autoFocus />
      <Button type="submit" busy={busy} disabled={code.trim().length < 3}>Rejoindre</Button>
    </form>
  );
}
