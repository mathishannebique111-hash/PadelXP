/**
 * Règles du jeu de l'app joueur : scores, points, jours, série.
 * Uniquement des fonctions pures, testées dans __tests__/lib/player.
 */
import type { CircleRow, MatchCard, MatchPlayer, PlayerIdentity } from "./types";

export const POINTS = { win: 10, loss: 3 } as const;
export const GAME_SIZE = 4;
/** Sans réponse après ce délai, le score d'un adversaire inscrit est considéré comme accepté */
export const AUTO_CONFIRM_HOURS = 72;
/** L'essai Premium est offert une fois, au 3e match confirmé */
export const TRIAL = { afterMatches: 3, days: 14 } as const;

// ------------------------------------------------------------
// Scores
// ------------------------------------------------------------
export type Side = "us" | "them";
export type SetScore = { us: number; them: number; superTieBreak?: boolean };

/** Un set se saisit en deux gestes : qui l'a gagné, et combien de jeux a faits le perdant */
export function setFrom(winner: Side, loserGames: number): SetScore {
  const won = loserGames >= 5 ? 7 : 6;
  return winner === "us" ? { us: won, them: loserGames } : { us: loserGames, them: won };
}

export function superTieBreakFrom(winner: Side, loserPoints: number): SetScore {
  const won = Math.max(10, loserPoints + 2);
  const [us, them] = winner === "us" ? [won, loserPoints] : [loserPoints, won];
  return { us, them, superTieBreak: true };
}

export function setWinner(s: SetScore): Side {
  return s.us > s.them ? "us" : "them";
}

export function isValidSet(s: SetScore): boolean {
  if (![s.us, s.them].every((n) => Number.isInteger(n) && n >= 0)) return false;
  const [high, low] = [Math.max(s.us, s.them), Math.min(s.us, s.them)];
  if (s.superTieBreak) return high === 10 ? low <= 8 : high > 10 && high - low === 2;
  return (high === 6 && low <= 4) || (high === 7 && (low === 5 || low === 6));
}

export type MatchResult = { winner: Side; us: number; them: number; details: string; stopped: boolean };

/**
 * Déduit le vainqueur. À un set partout sans set décisif (l'heure a sonné),
 * c'est l'équipe qui menait (`ledBy`) qui l'emporte.
 */
export function resolveMatch(sets: SetScore[], ledBy?: Side | null): MatchResult | { error: string } {
  if (sets.length < 1 || sets.length > 3) return { error: "Il faut entre un et trois sets." };
  if (!sets.every(isValidSet)) return { error: "Un des scores n'est pas possible." };
  if (sets.slice(0, 2).some((s) => s.superTieBreak)) return { error: "Le super tie-break ne se joue qu'à un set partout." };

  const us = sets.filter((s) => setWinner(s) === "us").length;
  const them = sets.length - us;
  if (sets.length === 3 && setWinner(sets[0]) === setWinner(sets[1])) {
    return { error: "Le match était déjà gagné après deux sets." };
  }
  const details = sets.map((s) => `${s.us}-${s.them}`).join(" / ");
  if (us === them) {
    if (!ledBy) return { error: "Il manque le set décisif, ou l'équipe qui menait." };
    return { winner: ledBy, us, them, details, stopped: true };
  }
  return { winner: us > them ? "us" : "them", us, them, details, stopped: false };
}

/** « 6-4 / 3-6 » vu de l'équipe 1 devient « 4-6 6-3 » pour un joueur de l'équipe 2 */
export function scoreFor(score: string | null, team: 1 | 2): string {
  if (!score) return "";
  return score
    .split("/")
    .map((s) => s.trim())
    .map((s) => (team === 1 ? s : s.split("-").reverse().join("-")))
    .join("  ");
}

// ------------------------------------------------------------
// Matchs vus par un joueur
// ------------------------------------------------------------
export type MatchView = {
  match: MatchCard;
  me: MatchPlayer;
  won: boolean;
  score: string;
  mate: MatchPlayer | null;
  opponents: MatchPlayer[];
  /** Le score attend la réponse du joueur */
  toConfirm: boolean;
  /** Le joueur attend la réponse d'un adversaire */
  waiting: boolean;
};

export function viewMatch(match: MatchCard, myKey: string): MatchView | null {
  const me = match.players.find((p) => p.key === myKey);
  if (!me) return null;
  const opponents = match.players.filter((p) => p.team !== me.team);
  const teamAnswered = match.players.some((p) => p.team === me.team && p.answer === true);
  return {
    match,
    me,
    won: match.winner === me.team,
    score: scoreFor(match.score, me.team),
    mate: match.players.find((p) => p.team === me.team && p.key !== myKey) ?? null,
    opponents,
    toConfirm: match.status === "pending" && me.answer === null && !teamAnswered,
    waiting: match.status === "pending" && (me.answer === true || teamAnswered),
  };
}

export const isAnonymous = (p: Pick<PlayerIdentity, "firstName" | "lastName">) =>
  p.firstName === "Joueur" && /^anonyme/i.test(p.lastName ?? "");

/** Prénom propre : espaces réduits, première lettre en majuscule, 30 caractères au plus */
export function cleanName(raw: string): string {
  const name = raw.replace(/[^\p{L}\p{M}' .-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 30);
  return name.replace(/(^|[\s-])(\p{L})/gu, (_, sep: string, letter: string) => sep + letter.toUpperCase());
}

/** Prénom seul, avec l'initiale quand deux joueurs ont le même */
export function shortName(p: Pick<PlayerIdentity, "firstName" | "lastName">, among: Pick<PlayerIdentity, "firstName" | "lastName">[] = []): string {
  if (isAnonymous(p)) return "Anonyme";
  const twins = among.filter((o) => o.firstName.toLowerCase() === p.firstName.toLowerCase());
  return twins.length > 1 && p.lastName ? `${p.firstName} ${p.lastName[0].toUpperCase()}.` : p.firstName;
}

/** « Léa », « Léa et Hugo », « Léa, Hugo et Inès » */
export function listNames(names: string[], word: "et" | "ou" = "et"): string {
  if (names.length < 2) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} ${word} ${names[names.length - 1]}`;
}

export type Tally = { wins: number; losses: number };
const count = (list: MatchView[]): Tally => ({
  wins: list.filter((v) => v.won).length,
  losses: list.filter((v) => !v.won).length,
});

/** Bilan face à un joueur, et avec lui */
export function duelWith(matches: MatchCard[], myKey: string, otherKey: string) {
  const views = matches.filter((m) => m.status === "confirmed").map((m) => viewMatch(m, myKey)).filter((v): v is MatchView => !!v);
  const against = views.filter((v) => v.opponents.some((o) => o.key === otherKey));
  const together = views.filter((v) => v.mate?.key === otherKey);
  const recent = [...against, ...together].map((v) => v.match).sort((a, b) => b.playedAt.localeCompare(a.playedAt)).slice(0, 5);
  return { against: count(against), together: count(together), recent };
}

export type PersonTally = Tally & { player: PlayerIdentity };

/** Avec qui je gagne, contre qui je perds */
export function peopleStats(matches: MatchCard[], myKey: string): { partners: PersonTally[]; opponents: PersonTally[] } {
  const partners = new Map<string, PersonTally>();
  const opponents = new Map<string, PersonTally>();
  const add = (map: Map<string, PersonTally>, p: MatchPlayer, won: boolean) => {
    if (isAnonymous(p)) return;
    const row = map.get(p.key) ?? { player: { key: p.key, firstName: p.firstName, lastName: p.lastName, avatar: p.avatar, level: p.level }, wins: 0, losses: 0 };
    if (won) row.wins++;
    else row.losses++;
    map.set(p.key, row);
  };
  for (const m of matches) {
    if (m.status !== "confirmed") continue;
    const v = viewMatch(m, myKey);
    if (!v) continue;
    if (v.mate) add(partners, v.mate, v.won);
    v.opponents.forEach((o) => add(opponents, o, v.won));
  }
  const byGames = (a: PersonTally, b: PersonTally) => b.wins + b.losses - (a.wins + a.losses) || b.wins - a.wins;
  return { partners: [...partners.values()].sort(byGames), opponents: [...opponents.values()].sort(byGames) };
}

// ------------------------------------------------------------
// Jours et série, toujours en heure de Paris
// ------------------------------------------------------------
const PARIS = "Europe/Paris";
const DAY_MS = 86_400_000;

export function parisDay(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: PARIS, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** Heure lue sur une horloge à Paris, exprimée comme si elle était en UTC */
function parisClock(date: Date): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: PARIS, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(date).map((x) => [x.type, x.value]),
  );
  return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`);
}

/** Instant où une horloge à Paris affiche ce jour et cette heure (« 19:30 »), été comme hiver */
export function parisTime(day: string, time: string): Date {
  const wanted = Date.parse(`${day}T${time}:00Z`);
  let at = wanted;
  // Deux passages : le décalage peut changer entre l'estimation et l'heure exacte
  for (let i = 0; i < 2; i++) at -= parisClock(new Date(at)) - wanted;
  return new Date(at);
}

export const parisMidnight = (day: string) => parisTime(day, "00:00");
/** « 19:30 » à Paris */
export const parisHour = (iso: string) => new Date(parisClock(new Date(iso))).toISOString().slice(11, 16);

export function monthRange(day: string, shift = 0): { from: Date; to: Date; label: string } {
  const [y, m] = day.split("-").map(Number);
  const first = (n: number) => new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10);
  const label = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(new Date(`${first(shift)}T00:00:00Z`));
  return { from: parisMidnight(first(shift)), to: parisMidnight(first(shift + 1)), label };
}

/** Jours d'affilée jusqu'à aujourd'hui, ou jusqu'à hier si la journée n'est pas finie */
export function streakOf(days: Iterable<string>, today: string): number {
  const done = new Set(days);
  let day = done.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (done.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

/** La semaine en cours, du lundi au dimanche */
export function weekOf(today: string): string[] {
  const weekday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => addDays(today, i - weekday));
}

const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-FR", { timeZone: PARIS, ...options });

/** « aujourd'hui à 19 h », « demain à 19 h 30 », « jeudi 24 déc. à 19 h » */
export function whenLabel(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const day = parisDay(date);
  const today = parisDay(now);
  const [h, min] = fmt({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date).split(":");
  const hour = `${Number(h)} h${min === "00" ? "" : ` ${min}`}`;
  const label = day === today ? "aujourd'hui" : day === addDays(today, 1) ? "demain" : day === addDays(today, -1) ? "hier" : fmt({ weekday: "long", day: "numeric", month: "short" }).format(date);
  return `${label} à ${hour}`;
}

/** Date complète, toujours juste même lue le lendemain : « jeudi 24 déc. à 19 h » */
export const fullDateLabel = (iso: string) => whenLabel(iso, new Date(0));

export function dayLabel(iso: string, now: Date = new Date()): string {
  const day = parisDay(new Date(iso));
  const today = parisDay(now);
  if (day === today) return "aujourd'hui";
  if (day === addDays(today, -1)) return "hier";
  return fmt({ day: "numeric", month: "short" }).format(new Date(iso));
}

// ------------------------------------------------------------
// Classement
// ------------------------------------------------------------
type Scored = { key: string; wins: number; losses: number; points: number };

/** Rang affiché : les ex æquo partagent la même place, et on n'est classé qu'après un premier match */
export function rankOf(rows: Scored[], key: string): number | null {
  const me = rows.find((r) => r.key === key);
  if (!me || me.wins + me.losses === 0) return null;
  return 1 + rows.filter((r) => r.points > me.points || (r.points === me.points && r.wins > me.wins)).length;
}

/** « Encore 2 victoires et tu passes devant Léa » */
export function gapLine(rows: CircleRow[], key: string): string | null {
  const me = rows.find((r) => r.key === key);
  const rank = rankOf(rows, key);
  if (!me || !rank) return null;
  const wins = (points: number) => Math.floor(points / POINTS.win) + 1;
  if (rank > 1) {
    const ahead = rows.filter((r) => r.key !== key && rankOf(rows, r.key) !== null && (rankOf(rows, r.key) as number) < rank).pop();
    if (!ahead) return null;
    const n = wins(ahead.points - me.points);
    return `Encore ${n} victoire${n > 1 ? "s" : ""} et tu passes devant ${shortName(ahead, rows)}`;
  }
  const chaser = rows.filter((r) => r.key !== key && r.wins + r.losses > 0)[0];
  if (!chaser) return null;
  const n = wins(me.points - chaser.points);
  return `${shortName(chaser, rows)} te passe devant en ${n} victoire${n > 1 ? "s" : ""}`;
}

// ------------------------------------------------------------
// Messages à partager
// ------------------------------------------------------------
/** « de décembre », « d'avril » */
export const ofMonth = (label: string) => (/^[aeiouyâéèê]/i.test(label) ? `d'${label}` : `de ${label}`);

export function rankingMessage(label: string, rows: CircleRow[], url: string): string {
  const played = rows.filter((r) => rankOf(rows, r.key) !== null).slice(0, 10);
  const lines = played.map((r) => `${rankOf(rows, r.key)}. ${shortName(r, rows)}, ${r.points} pts`);
  return [`Notre classement padel ${ofMonth(label)} :`, ...lines, `On note nos matchs ici : ${url}`].join("\n");
}

/** Pour un ami sans compte : ses matchs sont déjà là, il n'a plus qu'à les récupérer */
export function claimMessage(name: string, matches: number, url: string): string {
  return `${name}, ${matches > 1 ? `tes ${matches} derniers matchs avec nous sont déjà notés` : "ton dernier match avec nous est déjà noté"} sur PadelXP. Récupère ${matches > 1 ? "les" : "le"} ici : ${url}`.replace("Récupère les", "Récupère-les").replace("Récupère le ", "Récupère-le ");
}

export function gameMessage(startsAt: string, place: string | null, missing: number, url: string): string {
  const seats = missing <= 0 ? "C'est complet, mais tu peux être remplaçant" : missing === 1 ? "Il manque 1 joueur" : `Il manque ${missing} joueurs`;
  return `Padel ${fullDateLabel(startsAt)}${place ? `, ${place}` : ""}. ${seats} : ${url}`;
}

export function scoreMessage(view: MatchView, url: string): string {
  const us = listNames([view.me, view.mate].filter((p): p is MatchPlayer => !!p).map((p) => shortName(p)));
  const them = listNames(view.opponents.map((p) => shortName(p)));
  return `${us} ${view.won ? "ont battu" : "ont perdu contre"} ${them} : ${view.score.replace(/ {2}/g, " ")}. Tu confirmes ? ${url}`;
}

export function whatsappUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
