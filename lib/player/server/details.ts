/** Fiches joueurs, préparation d'un match, statistiques, classement du club, profil */
import { calculatePlayerLeaderboard } from "@/lib/utils/player-leaderboard-utils";
import { isNoteTag, type NoteTag } from "../plan";
import { cleanName, duelWith, monthRange, parisDay, peopleStats, viewMatch, type PersonTally, type Tally } from "../rules";
import type { MatchCard, PlayerIdentity } from "../types";
import { check, db, must, PlayerError } from "./context";
import { gameByToken } from "./games";
import { identity, PROFILE_FIELDS } from "./people";
import { playerIsPremium } from "./premium";
import { matchesOf } from "./snapshot";

async function tagsOf(userId: string, keys: string[]): Promise<Map<string, NoteTag[]>> {
  if (!keys.length) return new Map();
  const { data } = await db().from("opponent_notes").select("player_key, tags").eq("user_id", userId).in("player_key", keys);
  return new Map(((data ?? []) as { player_key: string; tags: string[] }[]).map((n) => [n.player_key, n.tags.filter(isNoteTag)]));
}

export async function saveNote(userId: string, key: string, tags: string[]): Promise<{ tags: NoteTag[] }> {
  if (!/^[ug]:[0-9a-f-]{36}$/.test(key)) throw new PlayerError("Joueur inconnu.");
  const clean = [...new Set(tags.filter(isNoteTag))];
  check(await db().from("opponent_notes").upsert({ user_id: userId, player_key: key, tags: clean, updated_at: new Date().toISOString() }), "carnet");
  return { tags: clean };
}

/** Forme : 5 derniers matchs confirmés, du plus ancien au plus récent (true = victoire) */
async function formOf(key: string): Promise<boolean[]> {
  if (!key.startsWith("u:")) return [];
  const matches = await matchesOf(key.slice(2), 12);
  return matches.filter((m) => m.status === "confirmed").slice(0, 5).map((m) => viewMatch(m, key)?.won ?? false).reverse();
}

export type PlayerSheet = {
  player: PlayerIdentity;
  registered: boolean;
  tags: NoteTag[];
  /** Matchs joués contre et avec ce joueur, visibles par tous */
  played: { against: number; together: number };
  /** Réservé au Premium */
  details: { against: Tally; together: Tally; form: boolean[]; recent: MatchCard[] } | null;
};

export async function playerSheet(userId: string, key: string): Promise<PlayerSheet> {
  const me = `u:${userId}`;
  const [matches, premium, tags] = await Promise.all([matchesOf(userId, 300), playerIsPremium(userId), tagsOf(userId, [key])]);
  let player: PlayerIdentity | null = matches.flatMap((m) => m.players).find((p) => p.key === key) ?? null;
  if (key.startsWith("u:") && /^[0-9a-f-]{36}$/.test(key.slice(2))) {
    const { data } = await db().from("profiles").select(PROFILE_FIELDS).eq("id", key.slice(2)).maybeSingle();
    player = data ? identity(data as Parameters<typeof identity>[0]) : null;
  }
  if (!player) throw new PlayerError("Ce joueur est introuvable.");
  const duel = duelWith(matches, me, key);
  return {
    player: { key, firstName: player.firstName, lastName: player.lastName, avatar: player.avatar, level: player.level },
    registered: key.startsWith("u:"),
    tags: tags.get(key) ?? [],
    played: { against: duel.against.wins + duel.against.losses, together: duel.together.wins + duel.together.losses },
    details: premium ? { ...duel, form: await formOf(key) } : null,
  };
}

export type PlanPlayer = { key: string | null; name: string; avatar: string | null; level: number | null; tags: NoteTag[]; against: Tally; together: Tally; form: boolean[] };

/** Les trois autres joueurs d'une partie, avec tout ce que l'on sait d'eux */
export async function gamePlan(userId: string, token: string): Promise<{ locked: boolean; players: PlanPlayer[] }> {
  const found = await gameByToken(token, userId);
  if (!found || !found.game.players.some((p) => p.isMe)) throw new PlayerError("Inscris-toi d'abord à cette partie.");
  if (!(await playerIsPremium(userId))) return { locked: true, players: [] };

  const matches = await matchesOf(userId, 300);
  const known = matches.flatMap((m) => m.players);
  const same = (a: string, b: string) => a.localeCompare(b, "fr", { sensitivity: "base" }) === 0;
  const others = found.game.players.filter((p) => !p.isMe).map((p) => {
    // Un ami sans compte est reconnu à son prénom
    const guest = p.key ? null : known.find((k) => k.key.startsWith("g:") && same([k.firstName, k.lastName].filter(Boolean).join(" "), p.name));
    return { ...p, key: p.key ?? guest?.key ?? null };
  });
  const tags = await tagsOf(userId, others.map((o) => o.key).filter((k): k is string => !!k));
  const players = await Promise.all(others.map(async (o): Promise<PlanPlayer> => {
    const duel = o.key ? duelWith(matches, `u:${userId}`, o.key) : null;
    const none = { wins: 0, losses: 0 };
    return {
      key: o.key, name: o.name, avatar: o.avatar, level: o.level, tags: (o.key && tags.get(o.key)) || [],
      against: duel?.against ?? none, together: duel?.together ?? none, form: o.key ? await formOf(o.key) : [],
    };
  }));
  return { locked: false, players };
}

/** Tous les matchs du joueur (gratuit) et ses bilans par joueur (Premium) */
export async function history(userId: string): Promise<{ matches: MatchCard[]; people: { partners: PersonTally[]; opponents: PersonTally[] } | null }> {
  const [matches, premium] = await Promise.all([matchesOf(userId, 300), playerIsPremium(userId)]);
  return { matches, people: premium ? peopleStats(matches, `u:${userId}`) : null };
}

export type ClubRow = { key: string; name: string; avatar: string | null; level: number | null; wins: number; losses: number; points: number; rank: number };
export type ClubSeason = { name: string; endsAt: string; rewards: { rank: number; label: string }[] } | null;

export async function clubRanking(userId: string): Promise<{ club: { name: string } | null; season: ClubSeason; period: string; rows: ClubRow[] }> {
  const { data } = await db().from("profiles").select("club_id, clubs(name)").eq("id", userId).maybeSingle();
  const profile = data as unknown as { club_id: string | null; clubs: { name: string } | null } | null;
  if (!profile?.club_id) return { club: null, season: null, period: "", rows: [] };

  const today = parisDay();
  const active = await db().from("seasons").select("name, start_date, end_date, club_id, season_rewards(rank, reward_label)")
    .or(`club_id.eq.${profile.club_id},club_id.is.null`).lte("start_date", today).gte("end_date", today)
    .order("club_id", { nullsFirst: false }).limit(1).maybeSingle();
  const s = active.data as { name: string; start_date: string; end_date: string; season_rewards: { rank: number; reward_label: string }[] } | null;
  const month = monthRange(today);
  const range = s
    ? { start: s.start_date.slice(0, 10), end: s.end_date.slice(0, 10) }
    : { start: month.from.toISOString(), end: new Date(month.to.getTime() - 1).toISOString().slice(0, 10) };
  const rows = await calculatePlayerLeaderboard(profile.club_id, range);
  return {
    club: profile.clubs,
    season: s ? { name: s.name, endsAt: s.end_date.slice(0, 10), rewards: [...s.season_rewards].sort((a, b) => a.rank - b.rank).map((r) => ({ rank: r.rank, label: r.reward_label })) } : null,
    period: s ? s.name : month.label,
    // Les membres sans match ni point n'encombrent pas le tableau (sauf soi-même)
    rows: rows.filter((r) => r.matches > 0 || r.points > 0 || r.user_id === userId).map((r) => ({ key: `u:${r.user_id}`, name: r.player_name, avatar: r.avatar_url, level: r.niveau_padel === null || r.niveau_padel === undefined ? null : Number(r.niveau_padel), wins: r.wins, losses: r.losses, points: r.points, rank: r.rank })),
  };
}

/** Rejoindre son club avec son code d'invitation */
export async function joinClub(userId: string, code: string): Promise<{ club: string }> {
  const wanted = code.trim().toUpperCase();
  const pattern = wanted.replace(/[\\%_]/g, "\\$&");
  // « * » est un joker pour l'API : on compare donc toujours le code exact ensuite
  const found = must(await db().from("clubs").select("id, name, slug, code_invitation").ilike("code_invitation", pattern).limit(20), "clubs") as { id: string; name: string; slug: string | null; code_invitation: string }[];
  const club = found.find((c) => c.code_invitation.trim().toUpperCase() === wanted);
  if (!club) throw new PlayerError("Ce code ne correspond à aucun club.");
  check(await db().from("profiles").update({ club_id: club.id, club_slug: club.slug }).eq("id", userId), "club du joueur");
  check(await db().from("user_clubs").upsert({ user_id: userId, club_id: club.id, role: "principal", joined_at: new Date().toISOString() }, { onConflict: "user_id,club_id" }), "adhésion au club");
  return { club: club.name };
}

export const LEVELS = [2, 3.5, 5, 6.5, 8] as const;

export async function updateProfile(userId: string, input: { firstName?: string; lastName?: string; side?: "left" | "right" | "indifferent" | null; level?: number }): Promise<void> {
  const patch: Record<string, unknown> = {};
  const { data } = await db().from("profiles").select("first_name, last_name, matchs_joues").eq("id", userId).maybeSingle();
  const now = (data ?? { first_name: null, last_name: null, matchs_joues: 0 }) as { first_name: string | null; last_name: string | null; matchs_joues: number | null };
  if (input.firstName !== undefined || input.lastName !== undefined) {
    const first = cleanName(input.firstName ?? now.first_name ?? "");
    const last = cleanName(input.lastName ?? now.last_name ?? "");
    if (first.length < 2) throw new PlayerError("Écris ton prénom.");
    Object.assign(patch, { first_name: first, last_name: last, display_name: `${first} ${last}`.trim() });
  }
  if (input.side !== undefined) patch.preferred_side = input.side;
  if (input.level !== undefined) {
    // Une fois le premier match joué, seuls les résultats font bouger le niveau
    if ((now.matchs_joues ?? 0) > 0) throw new PlayerError("Ton niveau évolue maintenant avec tes matchs.");
    if (!(LEVELS as readonly number[]).includes(input.level)) throw new PlayerError("Niveau inconnu.");
    patch.niveau_padel = input.level;
  }
  if (!Object.keys(patch).length) return;
  // À la première visite, la ligne du profil n'existe pas toujours
  check(data ? await db().from("profiles").update(patch).eq("id", userId) : await db().from("profiles").insert({ id: userId, ...patch }), "profil");
}
