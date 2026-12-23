/**
 * Noter un score, le confirmer, le contester.
 * Un match ne compte que si un adversaire l'a confirmé (ou, s'il est inscrit, n'a pas réagi sous 72 h).
 */
import { randomBytes, randomUUID } from "crypto";
import { logger } from "@/lib/logger";
import { AUTO_CONFIRM_HOURS, listNames, resolveMatch, scoreFor, type SetScore, type Side } from "../rules";
import type { MatchCard } from "../types";
import { check, db, must, PlayerError } from "./context";
import { push } from "./notify";
import { resolvePeople, type Participant, type PersonRef } from "./people";
import { offerTrial } from "./premium";

export const newToken = () => randomBytes(9).toString("base64url");
const confirmation = (matchId: string, who: { user_id?: string; guest_player_id?: string }, confirmed: boolean) => ({
  match_id: matchId, ...who, confirmed, confirmation_token: randomUUID(), confirmed_at: confirmed ? new Date().toISOString() : null,
});

export async function matchCard(id: string): Promise<MatchCard | null> {
  const { data, error } = await db().rpc("match_card", { p_match: id });
  if (error) throw new Error(`match : ${error.message}`);
  return (data as MatchCard | null) ?? null;
}

export async function matchByToken(token: string): Promise<MatchCard | null> {
  if (!/^[\w-]{8,40}$/.test(token)) return null;
  const { data } = await db().from("matches").select("id").eq("share_token", token).maybeSingle();
  return data ? matchCard((data as { id: string }).id) : null;
}

export type NewMatch = { partner: PersonRef; opponents: [PersonRef, PersonRef]; sets: SetScore[]; ledBy?: Side | null; gameId?: string | null };

export async function recordMatch(userId: string, input: NewMatch): Promise<{ match: MatchCard; later: () => Promise<void> }> {
  const result = resolveMatch(input.sets, input.ledBy);
  if ("error" in result) throw new PlayerError(result.error);

  const [mate, ...opponents] = await resolvePeople(userId, [input.partner, ...input.opponents]);
  const everyone = [`u:${userId}`, mate.key, ...opponents.map((o) => o.key)];
  if (new Set(everyone).size !== 4) throw new PlayerError("Il faut quatre joueurs différents.");

  // Deux joueurs notent souvent la même partie : on renvoie vers le score déjà saisi
  const playedAt = await playedAtOf(userId, input.gameId);
  const recent = must(await db().rpc("player_matches", { p_user: userId, p_limit: 5 }), "matchs récents") as MatchCard[];
  const twin = recent.find((m) => {
    if (m.status === "rejected" || Math.abs(Date.parse(playedAt) - Date.parse(m.playedAt)) > 12 * 3_600_000) return false;
    const team = m.players.find((p) => p.key === `u:${userId}`)?.team ?? 1;
    // Noté par quelqu'un d'autre, un ami sans compte peut y figurer sous une autre fiche : on compare alors les inscrits
    const compared = m.createdBy === userId ? m.players : m.players.filter((p) => p.key.startsWith("u:"));
    return compared.every((p) => everyone.includes(p.key)) && scoreFor(m.score, team) === scoreFor(result.details, 1);
  });
  if (twin) throw new PlayerError("Ce score a déjà été noté. Tu le trouveras dans tes derniers matchs.");

  const { data: owner } = await db().from("profiles").select("club_id").eq("id", userId).maybeSingle();
  const clubId = (owner as { club_id: string | null } | null)?.club_id ?? null;
  const [team1, team2] = [randomUUID(), randomUUID()];
  const created = must(
    await db().from("matches").insert({
      team1_id: team1, team2_id: team2, winner_team_id: result.winner === "us" ? team1 : team2,
      score_team1: result.us, score_team2: result.them, score_details: result.details,
      decided_by_tiebreak: input.sets.some((s) => s.superTieBreak), status: "pending",
      played_at: playedAt, share_token: newToken(), created_by: userId,
      // Le tableau de bord d'un club retrouve ses matchs par ces deux colonnes
      location_club_id: clubId, is_registered_club: true,
      league_id: await sharedLeague([userId, mate.userId, ...opponents.map((o) => o.userId)]),
    }).select("id").single(),
    "enregistrement du match",
  ) as { id: string };

  const row = (p: Participant, team: 1 | 2) => ({
    match_id: created.id, team, player_type: p.userId ? "user" : "guest", user_id: p.userId ?? randomUUID(), guest_player_id: p.guestId,
  });
  const players = await db().from("match_participants").insert([
    { match_id: created.id, team: 1, player_type: "user", user_id: userId, guest_player_id: null },
    row(mate, 1), row(opponents[0], 2), row(opponents[1], 2),
  ]);
  if (players.error) {
    await removeMatch(created.id);
    throw new Error(`joueurs du match : ${players.error.message}`);
  }
  check(await db().from("match_confirmations").insert(confirmation(created.id, { user_id: userId }, true)), "confirmation");
  if (input.gameId) {
    await db().from("games").update({ status: "played", match_id: created.id }).eq("id", input.gameId).in("id", await myGameIds(userId));
  }

  const match = (await matchCard(created.id))!;
  const author = match.players.find((p) => p.key === `u:${userId}`)!.firstName;
  return {
    match,
    later: async () => {
      const won = result.winner === "us";
      await push(opponents.map((o) => o.userId), {
        kind: "score", path: `/home?match=${created.id}`, title: `${author} a noté votre match`,
        message: `${won ? "Défaite" : "Victoire"} ${scoreFor(result.details, 2).replace(/ {2}/g, " ")}. C'est bien ça ?`,
      });
      await push([mate.userId], {
        kind: "score", path: `/home?match=${created.id}`, title: `${author} a noté votre match`,
        message: `${won ? "Victoire" : "Défaite"} ${scoreFor(result.details, 1).replace(/ {2}/g, " ")}.`,
      });
      await countForClubs(match);
    },
  };
}

/** Heure du match prévu, pour un score noté le lendemain ; sinon maintenant */
async function playedAtOf(userId: string, gameId?: string | null): Promise<string> {
  const now = new Date();
  if (!gameId || !(await myGameIds(userId)).includes(gameId)) return now.toISOString();
  const { data } = await db().from("games").select("starts_at").eq("id", gameId).maybeSingle();
  const start = Date.parse((data as { starts_at: string } | null)?.starts_at ?? "");
  return start < now.getTime() ? new Date(start).toISOString() : now.toISOString();
}

/** Ligue de club en cours, quand les quatre joueurs en font partie (et de la même division s'il y en a) */
async function sharedLeague(ids: (string | null)[]): Promise<string | null> {
  if (!ids.every(Boolean)) return null;
  const { data, error } = await db().from("league_players").select("league_id, player_id, division, leagues(status, ends_at, format)").in("player_id", ids);
  if (error) {
    logger.warn("[joueur] ligue du match", { error: error.message });
    return null;
  }
  const rows = (data ?? []) as unknown as { league_id: string; division: number | null; leagues: { status: string; ends_at: string | null; format: string | null } | null }[];
  for (const id of new Set(rows.map((r) => r.league_id))) {
    const members = rows.filter((r) => r.league_id === id);
    const league = members[0].leagues;
    const open = league?.status === "active" && (!league.ends_at || Date.parse(league.ends_at) > Date.now());
    if (open && members.length === 4 && (league.format !== "divisions" || new Set(members.map((m) => m.division)).size === 1)) return id;
  }
  return null;
}

/** Points de ligue, une seule fois par match même si deux adversaires confirment en même temps */
async function countForLeague(matchId: string) {
  try {
    const { data } = await db().from("matches").update({ league_counted: true }).eq("id", matchId).eq("league_counted", false).not("league_id", "is", null)
      .select("league_id, winner_team_id, team1_id, team2_id, match_participants(user_id, team, player_type)").maybeSingle();
    if (!data) return;
    const m = data as { league_id: string; winner_team_id: string; team1_id: string; team2_id: string; match_participants: { user_id: string; team: number; player_type: string }[] };
    const { processLeagueMatchStats } = await import("@/lib/utils/league-match-utils");
    await processLeagueMatchStats(db(), matchId, m.league_id, m.match_participants, m.winner_team_id, m);
  } catch (error) {
    logger.error("[joueur] points de ligue", { matchId, error: (error as Error).message });
  }
}

async function myGameIds(userId: string): Promise<string[]> {
  const { data } = await db().from("game_players").select("game_id").eq("user_id", userId);
  return ((data ?? []) as { game_id: string }[]).map((g) => g.game_id);
}

/** Réponse d'un joueur : le compte connecté, ou un ami sans compte passé par le lien */
export async function answerMatch(matchId: string, playerKey: string, ok: boolean): Promise<{ match: MatchCard; later: () => Promise<void> }> {
  const match = await matchCard(matchId);
  if (!match) throw new PlayerError("Ce match n'existe plus.");
  if (match.status === "confirmed") throw new PlayerError("Ce score est déjà confirmé.");
  if (match.status === "rejected") throw new PlayerError("Ce score a été contesté. Il faut le noter à nouveau.");
  const player = match.players.find((p) => p.key === playerKey);
  if (!player) throw new PlayerError("Tu ne fais pas partie de ce match.");
  if (match.players.some((p) => p.team === player.team && p.answer === true)) throw new PlayerError("C'est à vos adversaires de confirmer.");

  // Un prénom ne suffit pas à valider une défaite pour un joueur inscrit : c'est à lui de le faire
  const account = match.players.find((p) => p.team === player.team && p.key.startsWith("u:"));
  if (ok && account && !playerKey.startsWith("u:")) throw new PlayerError(`C'est à ${account.firstName} de confirmer, depuis l'app.`);

  const id = playerKey.slice(2);
  const who = playerKey.startsWith("u:") ? { user_id: id } : { guest_player_id: id };
  const { error } = await db().from("match_confirmations").insert(confirmation(matchId, who, ok));
  if (error && !/duplicate|unique/i.test(error.message)) throw new Error(`réponse au score : ${error.message}`);
  if (!ok) check(await db().from("matches").update({ status: "rejected" }).eq("id", matchId).eq("status", "pending"), "contestation");

  const updated = (await matchCard(matchId))!;
  return {
    match: updated,
    later: async () => {
      if (ok && updated.status === "confirmed") return afterConfirmed(updated, player.firstName);
      if (!ok) {
        await push([updated.createdBy], {
          kind: "score", path: `/home?match=${matchId}`, title: "Score contesté",
          message: `${player.firstName} n'est pas d'accord avec le score. Mettez-vous d'accord et note-le à nouveau.`,
        });
      }
    },
  };
}

async function afterConfirmed(match: MatchCard, by: string | null) {
  const registered = match.players.filter((p) => p.key.startsWith("u:")).map((p) => p.key.slice(2));
  if (by) {
    await push([match.createdBy], {
      kind: "score", path: "/home?onglet=classement", title: "Score confirmé",
      message: `${by} a confirmé votre match. Ton classement a bougé.`,
    });
  }
  await countForLeague(match.id);
  await Promise.all(registered.map((id) => offerTrial(id)));
}

/** L'auteur peut retirer un score tant que personne ne l'a confirmé */
export async function deleteMatch(userId: string, matchId: string): Promise<void> {
  const match = await matchCard(matchId);
  if (!match || match.createdBy !== userId) throw new PlayerError("Seul l'auteur du score peut le supprimer.");
  if (match.status === "confirmed") throw new PlayerError("Ce score est confirmé, il ne peut plus être supprimé.");
  // On écarte d'abord le score : s'il vient d'être confirmé à l'instant, on n'y touche plus
  const { data } = await db().from("matches").update({ status: "rejected" }).eq("id", matchId).neq("status", "confirmed").select("id");
  if (!data?.length) throw new PlayerError("Ce score vient d'être confirmé, il ne peut plus être supprimé.");
  await db().from("games").update({ status: "open", match_id: null }).eq("match_id", matchId);
  await removeMatch(matchId);
}

/** Les dépendances d'abord : la suppression en cascade n'est pas garantie sur la base de production */
async function removeMatch(id: string): Promise<void> {
  check(await db().from("match_confirmations").delete().eq("match_id", id), "suppression des réponses");
  check(await db().from("match_participants").delete().eq("match_id", id), "suppression des joueurs");
  check(await db().from("matches").delete().eq("id", id), "suppression du score");
}

/** Sans réponse d'un adversaire inscrit au bout de 72 h, le score est accepté */
export async function autoConfirm(now = new Date()): Promise<number> {
  const limit = new Date(now.getTime() - AUTO_CONFIRM_HOURS * 3_600_000).toISOString();
  const rows = must(
    await db().from("matches").select("id").eq("status", "pending").not("share_token", "is", null).lt("created_at", limit)
      // Les scores entre amis sans compte restent en attente : au-delà de 10 jours, on ne les relit plus
      .gt("created_at", new Date(now.getTime() - 10 * 86_400_000).toISOString()).order("created_at").limit(1000),
    "scores en attente",
  ) as { id: string }[];
  let done = 0;
  for (const { id } of rows) {
    const match = await matchCard(id);
    const author = match?.players.find((p) => p.answer === true);
    const notified = match?.players.some((p) => p.team !== author?.team && p.key.startsWith("u:"));
    if (!match || !author || !notified) continue;
    const { error } = await db().from("matches").update({ status: "confirmed", confirmed_at: now.toISOString() }).eq("id", id).eq("status", "pending");
    if (error) { logger.error("[joueur] confirmation automatique", { id, error: error.message }); continue; }
    await afterConfirmed({ ...match, status: "confirmed" }, null);
    done++;
  }
  return done;
}

/** Côté club : un match joué prolonge l'essai du club, comme avant */
async function countForClubs(match: MatchCard) {
  try {
    const ids = match.players.filter((p) => p.key.startsWith("u:")).map((p) => p.key.slice(2));
    const { data } = await db().from("profiles").select("club_id").in("id", ids).not("club_id", "is", null);
    const clubs = [...new Set(((data ?? []) as { club_id: string }[]).map((c) => c.club_id))];
    if (!clubs.length) return;
    const { updateEngagementMetrics, checkAutoExtensionEligibility, grantAutoExtension } = await import("@/lib/trial-hybrid");
    for (const club of clubs) {
      await updateEngagementMetrics(club);
      const { eligible, reason } = await checkAutoExtensionEligibility(club);
      if (eligible && reason) await grantAutoExtension(club, reason);
    }
  } catch (error) {
    logger.error("[joueur] suivi du club", { error: (error as Error).message });
  }
}

export const teamNames = (match: MatchCard, team: 1 | 2) => listNames(match.players.filter((p) => p.team === team).map((p) => p.firstName));
