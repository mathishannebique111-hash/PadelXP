/**
 * Parties à venir : on propose un créneau, chacun prend sa place depuis le lien.
 */
import { randomBytes } from "crypto";
import { cleanName, GAME_SIZE, parisDay, fullDateLabel } from "../rules";
import type { GameCard, GamePlayer } from "../types";
import { check, db, must, PlayerError } from "./context";
import { newToken } from "./matches";
import { push } from "./notify";
import { identity, PROFILE_FIELDS, type PersonRef } from "./people";

const FIELDS = `id, token, starts_at, place, status, creator_id, invited, game_players(id, user_id, guest_name, joined_at, profiles(${PROFILE_FIELDS}))`;

type Row = {
  id: string; token: string; starts_at: string; place: string | null; status: "open" | "cancelled" | "played"; creator_id: string; invited: string[];
  game_players: { id: string; user_id: string | null; guest_name: string | null; joined_at: string; profiles: Parameters<typeof identity>[0] | null }[];
};

function toCard(row: Row, myId: string | null): GameCard {
  const list: GamePlayer[] = [...row.game_players]
    .sort((a, b) => a.joined_at.localeCompare(b.joined_at) || a.id.localeCompare(b.id))
    .map((p) => {
      const who = p.profiles ? identity(p.profiles) : null;
      return {
        id: p.id, key: who?.key ?? null, name: who?.firstName ?? p.guest_name ?? "Joueur", avatar: who?.avatar ?? null,
        level: who?.level ?? null, isMe: !!myId && p.user_id === myId, registered: !!p.user_id,
      };
    });
  return {
    id: row.id, token: row.token, startsAt: row.starts_at, place: row.place, isCreator: row.creator_id === myId,
    creatorName: list.find((p) => p.key === `u:${row.creator_id}`)?.name ?? "Un joueur",
    players: list.slice(0, GAME_SIZE), substitutes: list.slice(GAME_SIZE),
  };
}

async function fetchGame(by: { id: string } | { token: string }): Promise<Row | null> {
  const [column, value] = Object.entries(by)[0];
  if (!/^[\w-]{8,40}$/.test(value)) return null;
  const { data, error } = await db().from("games").select(FIELDS).eq(column, value).maybeSingle();
  if (error) throw new Error(`partie : ${error.message}`);
  return data as unknown as Row | null;
}

export async function gameByToken(token: string, myId: string | null): Promise<{ game: GameCard; status: Row["status"]; past: boolean } | null> {
  const row = await fetchGame({ token });
  return row ? { game: toCard(row, myId), status: row.status, past: Date.parse(row.starts_at) < Date.now() - 2 * 3_600_000 } : null;
}

/** Parties du joueur : à venir, invitations, et celles d'hier dont le score manque */
export async function gamesOf(userId: string, now = new Date()): Promise<GameCard[]> {
  const since = new Date(now.getTime() - 48 * 3_600_000).toISOString();
  const mine = must(await db().from("game_players").select("game_id").eq("user_id", userId), "mes parties") as { game_id: string }[];
  const ids = mine.map((g) => g.game_id);
  const filter = [`invited.cs.{${userId}}`, ...(ids.length ? [`id.in.(${ids.join(",")})`] : [])].join(",");
  const rows = must(
    await db().from("games").select(FIELDS).eq("status", "open").gt("starts_at", since).or(filter).order("starts_at").limit(20),
    "parties à venir",
  ) as unknown as Row[];
  return rows
    .map((r) => toCard(r, userId))
    // Une invitation passée ou complète n'a plus d'intérêt pour quelqu'un qui n'y joue pas
    .filter((g) => [...g.players, ...g.substitutes].some((p) => p.isMe) || (Date.parse(g.startsAt) > now.getTime() && g.players.length < GAME_SIZE));
}

function checkDate(startsAt: string): string {
  const t = Date.parse(startsAt);
  if (Number.isNaN(t)) throw new PlayerError("Choisis une date et une heure.");
  if (t < Date.now() - 10 * 60_000) throw new PlayerError("Choisis un horaire à venir.");
  if (t > Date.now() + 120 * 86_400_000) throw new PlayerError("Choisis une date dans les 4 prochains mois.");
  return new Date(t).toISOString();
}

const cleanPlace = (place?: string | null) => place?.replace(/\s+/g, " ").trim().slice(0, 80) || null;

export async function createGame(userId: string, input: { startsAt: string; place?: string | null; invite?: string[] }): Promise<{ game: GameCard; later: () => Promise<void> }> {
  const startsAt = checkDate(input.startsAt);
  const place = cleanPlace(input.place);
  const wanted = (input.invite ?? []).filter((k) => k.startsWith("u:")).map((k) => k.slice(2)).filter((id) => id !== userId).slice(0, 20);
  const invited = wanted.length ? (must(await db().from("profiles").select("id").in("id", wanted), "invités") as { id: string }[]).map((p) => p.id) : [];

  const row = must(await db().from("games").insert({ token: newToken(), creator_id: userId, starts_at: startsAt, place, invited }).select("id, token").single(), "création de la partie") as { id: string; token: string };
  const joined = await db().rpc("join_game", { p_token: row.token, p_user: userId, p_name: null, p_secret: null });
  if (joined.error) {
    await db().from("games").delete().eq("id", row.id);
    throw new Error(`création de la partie : ${joined.error.message}`);
  }
  const game = toCard((await fetchGame({ id: row.id }))!, userId);
  return {
    game,
    later: () => push(invited, {
      kind: "game", path: `/home?partie=${row.id}`, title: `${game.creatorName} te propose un match`,
      message: `${capital(fullDateLabel(startsAt))}${place ? `, ${place}` : ""}. Tu viens ?`,
    }),
  };
}

const JOIN_ERRORS: Record<string, string> = {
  GAME_NOT_FOUND: "Cette partie n'existe plus.",
  GAME_CLOSED: "Cette partie est terminée ou annulée.",
  GAME_FULL: "Il n'y a plus de place, même en remplaçant.",
  NAME_TAKEN: "Ce prénom est déjà pris. Ajoute ton initiale.",
};

/** Rejoindre avec son compte, ou avec un simple prénom depuis le navigateur */
export async function joinGame(token: string, who: { userId: string } | { name: string }): Promise<{ game: GameCard; playerId: string; secret: string | null; spot: number; later: () => Promise<void> }> {
  const userId = "userId" in who ? who.userId : null;
  const name = "name" in who ? cleanName(who.name) : null;
  if (!userId && (!name || name.length < 2)) throw new PlayerError("Écris ton prénom.");
  const secret = userId ? null : randomBytes(12).toString("base64url");

  const { data, error } = await db().rpc("join_game", { p_token: token, p_user: userId, p_name: name, p_secret: secret });
  if (error) {
    const known = Object.keys(JOIN_ERRORS).find((k) => error.message.includes(k));
    if (known) throw new PlayerError(JOIN_ERRORS[known]);
    throw new Error(`inscription à la partie : ${error.message}`);
  }
  const { player_id: playerId, spot } = (data as { player_id: string; spot: number }[])[0];
  const row = (await fetchGame({ token }))!;
  const game = toCard(row, userId);
  const player = [...game.players, ...game.substitutes].find((p) => p.id === playerId)!;
  return {
    game, playerId, secret, spot,
    later: async () => {
      const missing = GAME_SIZE - game.players.length;
      const when = fullDateLabel(row.starts_at);
      if (missing === 0 && spot === GAME_SIZE) {
        const team = row.game_players.map((p) => p.user_id).filter((id) => id !== userId);
        await push(team, { kind: "game", path: `/home?partie=${row.id}`, title: "C'est complet !", message: `${player.name} prend la dernière place. Rendez-vous ${when}.` });
      } else {
        await push([row.creator_id === userId ? null : row.creator_id], {
          kind: "game", path: `/home?partie=${row.id}`, title: spot > GAME_SIZE ? `${player.name} est remplaçant` : `${player.name} vient ${when}`,
          message: missing > 0 ? `Il manque encore ${missing} joueur${missing > 1 ? "s" : ""}.` : "Vous êtes au complet.",
        });
      }
    },
  };
}

/** Se retirer : le premier remplaçant prend la place, sinon le créateur est prévenu qu'il manque quelqu'un */
export async function leaveGame(token: string, who: { userId: string } | { playerId: string; secret: string }): Promise<{ later: () => Promise<void> }> {
  const row = await fetchGame({ token });
  if (!row || row.status !== "open") throw new PlayerError("Cette partie n'existe plus.");
  const before = toCard(row, null);
  const target = "userId" in who ? row.game_players.find((p) => p.user_id === who.userId) : row.game_players.find((p) => p.id === who.playerId && !p.user_id);
  if (!target) throw new PlayerError("Tu n'es pas inscrit à cette partie.");

  let del = db().from("game_players").delete().eq("id", target.id);
  if ("secret" in who) del = del.eq("secret", who.secret);
  const removed = must(await del.select("id"), "désinscription") as { id: string }[];
  if (!removed.length) throw new PlayerError("Ouvre le lien depuis le téléphone avec lequel tu t'es inscrit.");

  const wasPlaying = before.players.some((p) => p.id === target.id);
  const next = wasPlaying ? before.substitutes[0] : undefined;
  const name = [...before.players, ...before.substitutes].find((p) => p.id === target.id)!.name;
  const when = fullDateLabel(row.starts_at);
  return {
    later: async () => {
      // Match déjà commencé : plus personne à remplacer
      if (!wasPlaying || Date.parse(row.starts_at) < Date.now()) return;
      const promoted = row.game_players.find((p) => p.id === next?.id)?.user_id;
      await push([promoted], { kind: "game", path: `/home?partie=${row.id}`, title: "Une place s'est libérée", message: `Tu joues ${when} !` });
      // Quand c'est l'organisateur qui se retire, tous les autres sont prévenus
      const others = row.creator_id === target.user_id ? row.game_players.map((p) => p.user_id).filter((id) => id !== target.user_id && id !== promoted) : [row.creator_id];
      await push(others, {
        kind: "game", path: `/home?partie=${row.id}`, title: `${name} ne vient plus`,
        message: next ? `${next.name} prend sa place.` : `Il manque un joueur ${when}. Relance ton groupe.`,
      });
    },
  };
}

/** L'organisateur inscrit un ami qui a dit oui de vive voix ou dans la conversation */
export async function addPlayer(userId: string, id: string, ref: PersonRef): Promise<{ game: GameCard; later: () => Promise<void> }> {
  const row = await ownGame(userId, id);
  let who: { userId: string } | { name: string } = { name: ref.name ?? "" };
  if (ref.key?.startsWith("u:")) {
    // Seulement quelqu'un avec qui il a déjà joué : on n'inscrit pas un inconnu
    const matches = must(await db().rpc("player_matches", { p_user: userId, p_limit: 300 }), "matchs") as { players: { key: string }[] }[];
    if (!matches.some((m) => m.players.some((p) => p.key === ref.key))) throw new PlayerError("Envoie-lui plutôt le lien : vous n'avez pas encore joué ensemble.");
    who = { userId: ref.key.slice(2) };
  }
  const joined = await joinGame(row.token, who);
  const game = toCard((await fetchGame({ id }))!, userId);
  return {
    game,
    later: async () => {
      if (!("userId" in who)) return;
      await push([who.userId], {
        kind: "game", path: `/home?partie=${id}`, title: `${game.creatorName} compte sur toi`,
        message: joined.spot > GAME_SIZE ? `Tu es en attente pour le match prévu ${fullDateLabel(row.starts_at)}.` : `Match ${fullDateLabel(row.starts_at)}${row.place ? `, ${row.place}` : ""}. Un empêchement ? Dis-le dans l'app.`,
      });
    },
  };
}

export async function removePlayer(userId: string, id: string, playerId: string): Promise<{ game: GameCard; later: () => Promise<void> }> {
  const row = await ownGame(userId, id);
  const target = row.game_players.find((p) => p.id === playerId);
  if (!target || target.user_id === userId) throw new PlayerError("Ce joueur n'est pas dans la partie.");
  const before = toCard(row, userId);
  check(await db().from("game_players").delete().eq("id", playerId), "retrait d'un joueur");
  return {
    game: toCard({ ...row, game_players: row.game_players.filter((p) => p.id !== playerId) }, userId),
    later: async () => {
      if (Date.parse(row.starts_at) < Date.now()) return;
      const when = fullDateLabel(row.starts_at);
      await push([target.user_id], { kind: "game", path: "/home", title: "Changement de joueurs", message: `${before.creatorName} ne compte plus sur toi pour le match prévu ${when}.` });
      const promoted = before.players.some((p) => p.id === playerId) ? row.game_players.find((p) => p.id === before.substitutes[0]?.id)?.user_id : null;
      await push([promoted], { kind: "game", path: `/home?partie=${row.id}`, title: "Une place s'est libérée", message: `Tu joues ${when} !` });
    },
  };
}

async function ownGame(userId: string, id: string): Promise<Row> {
  const row = await fetchGame({ id });
  if (!row || row.status !== "open") throw new PlayerError("Cette partie n'existe plus.");
  if (row.creator_id !== userId) throw new PlayerError("Seul le joueur qui a proposé la partie peut la modifier.");
  return row;
}

export async function updateGame(userId: string, id: string, input: { startsAt: string; place?: string | null }): Promise<{ game: GameCard; later: () => Promise<void> }> {
  const row = await ownGame(userId, id);
  const startsAt = checkDate(input.startsAt);
  const place = cleanPlace(input.place);
  check(await db().from("games").update({ starts_at: startsAt, place }).eq("id", id), "modification de la partie");
  const changed = startsAt !== new Date(row.starts_at).toISOString() || place !== row.place;
  return {
    game: toCard({ ...row, starts_at: startsAt, place }, userId),
    later: async () => {
      if (!changed) return;
      await push(row.game_players.map((p) => p.user_id).filter((u) => u !== userId), {
        kind: "game", path: `/home?partie=${id}`, title: "Votre match change", message: `Nouveau rendez-vous : ${fullDateLabel(startsAt)}${place ? `, ${place}` : ""}.`,
      });
    },
  };
}

export async function cancelGame(userId: string, id: string): Promise<{ later: () => Promise<void> }> {
  const row = await ownGame(userId, id);
  check(await db().from("games").update({ status: "cancelled" }).eq("id", id), "annulation");
  return {
    later: async () => {
      if (Date.parse(row.starts_at) < Date.now()) return;
      await push(row.game_players.map((p) => p.user_id).filter((u) => u !== userId), {
        kind: "game", path: "/home", title: "Match annulé", message: `Le match prévu ${fullDateLabel(row.starts_at)} n'aura pas lieu.`,
      });
    },
  };
}

/** Pour le rappel quotidien : parties d'un jour donné, à Paris */
export async function gamesOn(day: string): Promise<Row[]> {
  const from = new Date(Date.parse(`${day}T00:00:00Z`) - 3 * 3_600_000).toISOString();
  const to = new Date(Date.parse(`${day}T00:00:00Z`) + 27 * 3_600_000).toISOString();
  const rows = must(await db().from("games").select(FIELDS).eq("status", "open").gte("starts_at", from).lte("starts_at", to), "parties du jour") as unknown as Row[];
  return rows.filter((r) => parisDay(new Date(r.starts_at)) === day);
}

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
