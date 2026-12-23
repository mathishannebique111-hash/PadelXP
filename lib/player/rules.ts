/**
 * Règles du jeu de l'app joueur : scores, points, jours, série.
 * Uniquement des fonctions pures, testées dans __tests__/lib/player.
 */
import type { MatchCard, MatchPlayer, PlayerIdentity } from "./types";

export const POINTS = { win: 10, loss: 3 } as const;
export const GAME_SIZE = 4;
/** Sans réponse après ce délai, le score d'un adversaire inscrit est considéré comme accepté */
export const AUTO_CONFIRM_HOURS = 72;
/** L'essai Premium est offert une fois, au 3e match confirmé */
export const TRIAL = { afterMatches: 3, days: 14 } as const;
export const FREE_HISTORY = 5;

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

/** Prénom seul, avec l'initiale quand deux joueurs ont le même */
export function shortName(p: Pick<PlayerIdentity, "firstName" | "lastName">, among: Pick<PlayerIdentity, "firstName" | "lastName">[] = []): string {
  if (isAnonymous(p)) return "Anonyme";
  const twins = among.filter((o) => o.firstName.toLowerCase() === p.firstName.toLowerCase());
  return twins.length > 1 && p.lastName ? `${p.firstName} ${p.lastName[0].toUpperCase()}.` : p.firstName;
}

/** « Léa », « Léa et Hugo », « Léa, Hugo et Inès » */
export function listNames(names: string[]): string {
  if (names.length < 2) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} et ${names[names.length - 1]}`;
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
  return { against: count(against), together: count(together), recent: [...against, ...together].sort((a, b) => b.match.playedAt.localeCompare(a.match.playedAt)).slice(0, 5) };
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

/** Instant où commence un jour à Paris (décalage de 1 h en hiver, 2 h en été) */
export function parisMidnight(day: string): Date {
  const utc = new Date(`${day}T00:00:00Z`);
  const offset = Number(new Intl.DateTimeFormat("en-GB", { timeZone: PARIS, hour: "2-digit", hourCycle: "h23" }).format(utc));
  return new Date(utc.getTime() - offset * 3_600_000);
}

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

export function dayLabel(iso: string, now: Date = new Date()): string {
  const day = parisDay(new Date(iso));
  const today = parisDay(now);
  if (day === today) return "aujourd'hui";
  if (day === addDays(today, -1)) return "hier";
  return fmt({ day: "numeric", month: "short" }).format(new Date(iso));
}

// ------------------------------------------------------------
// Messages à partager
// ------------------------------------------------------------
export function gameMessage(startsAt: string, place: string | null, missing: number, url: string, now?: Date): string {
  const seats = missing <= 0 ? "C'est complet, mais tu peux être remplaçant" : missing === 1 ? "Il manque 1 joueur" : `Il manque ${missing} joueurs`;
  return `Padel ${whenLabel(startsAt, now)}${place ? `, ${place}` : ""}. ${seats} : ${url}`;
}

export function scoreMessage(view: MatchView, url: string): string {
  const us = listNames([view.me, view.mate].filter((p): p is MatchPlayer => !!p).map((p) => shortName(p)));
  const them = listNames(view.opponents.map((p) => shortName(p)));
  return `${us} ${view.won ? "ont battu" : "ont perdu contre"} ${them} : ${view.score.replace(/ {2}/g, " ")}. Tu confirmes ? ${url}`;
}

export function whatsappUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
