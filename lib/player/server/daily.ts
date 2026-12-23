/**
 * Passage quotidien, en fin d'après-midi : scores acceptés d'office après 72 h et rappels.
 * Règle d'or : un joueur reçoit au plus UN rappel par jour, le plus utile, et jamais « tu nous manques ».
 */
import { logger } from "@/lib/logger";
import { addDays, GAME_SIZE, monthRange, ofMonth, parisDay, parisHour, parisMidnight, rankOf, streakOf } from "../rules";
import type { MatchCard } from "../types";
import { db, must } from "./context";
import { gamesOn } from "./games";
import { autoConfirm, matchCard } from "./matches";
import { push, type Push } from "./notify";
import { circleOf } from "./snapshot";
import { answersOf, streaksAtRisk } from "./training";

const HOUR = 3_600_000;
const hour = (iso: string) => parisHour(iso).replace(/^0/, "").replace(":", " h ").replace(" 00", "");

/** Traite une liste par petits groupes, pour ne pas saturer la base */
async function each<T>(items: T[], job: (item: T) => Promise<void>, size = 10) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(job));
}

export async function runDaily(now = new Date()): Promise<{ confirmed: number; reminders: Record<string, number> }> {
  const today = parisDay(now);
  const confirmed = await autoConfirm(now);

  const reminders = new Map<string, Push>();
  const add = (id: string | null | undefined, reminder: Push) => {
    if (id && !reminders.has(id)) reminders.set(id, { ...reminder, kind: `rappel-${reminder.kind}` });
  };

  // 1. Le premier du mois : le podium de la bande, puis on repart de zéro
  if (today.endsWith("-01")) {
    const { from, to, label } = monthRange(today, -1);
    const played = must(await db().from("matches").select("match_participants(user_id, player_type)").eq("status", "confirmed").gte("played_at", from.toISOString()).lt("played_at", to.toISOString()).limit(5000), "matchs du mois") as { match_participants: { user_id: string; player_type: string }[] }[];
    const ids = [...new Set(played.flatMap((m) => m.match_participants.filter((p) => p.player_type === "user").map((p) => p.user_id)))];
    await each(ids, async (id) => {
      const rows = await circleOf(id, today, -1).catch(() => []);
      const rank = rankOf(rows, `u:${id}`);
      if (!rank || rows.length < 3) return;
      add(id, { kind: "podium", path: "/home?onglet=classement", title: rank === 1 ? `Tu gagnes le mois ${ofMonth(label)}` : `Tu finis ${rank}e ${ofMonth(label)}`, message: "Les compteurs repartent de zéro. Le premier match du mois prend la tête." });
    });
  }

  // 2. Match joué sans score
  for (const game of [...(await gamesOn(today)), ...(await gamesOn(addDays(today, -1)))]) {
    if (Date.parse(game.starts_at) + 1.5 * HOUR > now.getTime()) continue;
    const players = game.game_players.map((p) => p.user_id).filter((id): id is string => !!id);
    add(players.includes(game.creator_id) ? game.creator_id : players[0], { kind: "score", path: `/home?partie=${game.id}`, title: "Alors, qui a gagné ?", message: "Note le score en quatre gestes, le classement de ta bande suit." });
  }

  // 3. Match demain
  for (const game of await gamesOn(addDays(today, 1))) {
    const missing = GAME_SIZE - game.game_players.length;
    const when = `Demain à ${hour(game.starts_at)}${game.place ? `, ${game.place}` : ""}`;
    for (const p of game.game_players.slice(0, GAME_SIZE)) {
      const organiser = p.user_id === game.creator_id;
      add(p.user_id, missing > 0 && organiser
        ? { kind: "place", path: `/home?partie=${game.id}`, title: `Il manque ${missing} joueur${missing > 1 ? "s" : ""} demain`, message: `${when}. Relance ton groupe en un geste.` }
        : { kind: "demain", path: `/home?partie=${game.id}`, title: "Tu joues demain", message: `${when}.` });
    }
  }

  // 4. Score noté hier, toujours sans réponse
  const waiting = must(
    await db().from("matches").select("id").eq("status", "pending").not("share_token", "is", null)
      .lt("created_at", new Date(now.getTime() - 20 * HOUR).toISOString()).gt("created_at", new Date(now.getTime() - 48 * HOUR).toISOString()).limit(300),
    "scores sans réponse",
  ) as { id: string }[];
  await each(waiting, async ({ id }) => {
    const match: MatchCard | null = await matchCard(id).catch(() => null);
    const author = match?.players.find((p) => p.answer === true);
    if (!match || !author) return;
    for (const p of match.players) {
      if (p.team !== author.team && p.key.startsWith("u:")) add(p.key.slice(2), { kind: "confirmer", path: `/home?match=${id}`, title: `${author.firstName} attend ta réponse`, message: "Un geste suffit pour confirmer votre score." });
    }
  });

  // 5. Belle série sur le point de s'arrêter
  await each(await streaksAtRisk(today, addDays(today, -1)), async (id) => {
    if (reminders.has(id)) return;
    const streak = streakOf((await answersOf(id)).filter((a) => a.isDaily).map((a) => a.day), today);
    if (streak >= 3) add(id, { kind: "serie", path: "/home?onglet=progresser", title: `${streak} jours d'affilée`, message: "Ta situation du jour te prend une minute, et la série continue." });
  });

  // 6. Nouveau joueur sans aucun match, une seule fois, deux jours après son arrivée
  const arrived = must(
    await db().from("profiles").select("id, first_name").eq("has_completed_onboarding", true).or("matchs_joues.is.null,matchs_joues.eq.0")
      .gte("created_at", parisMidnight(addDays(today, -2)).toISOString()).lt("created_at", parisMidnight(addDays(today, -1)).toISOString()).limit(500),
    "nouveaux joueurs",
  ) as { id: string; first_name: string | null }[];
  for (const p of arrived) add(p.id, { kind: "premier", path: "/home?ecran=score", title: "Ton dernier match compte aussi", message: "Ajoute son score : ton niveau et ton classement démarrent tout de suite." });

  // Relancé deux fois le même jour, le passage n'envoie rien en double
  const ids = [...reminders.keys()];
  const already = new Set<string>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db().from("notifications").select("user_id").in("user_id", ids.slice(i, i + 200)).gte("created_at", parisMidnight(today).toISOString()).like("data->>kind", "rappel-%");
    for (const n of (data ?? []) as { user_id: string }[]) already.add(n.user_id);
  }

  const sent: Record<string, number> = {};
  await each([...reminders].filter(([id]) => !already.has(id)), async ([id, reminder]) => {
    await push([id], reminder);
    sent[reminder.kind] = (sent[reminder.kind] ?? 0) + 1;
  });
  logger.info("[joueur] passage quotidien", { confirmed, sent });
  return { confirmed, reminders: sent };
}
