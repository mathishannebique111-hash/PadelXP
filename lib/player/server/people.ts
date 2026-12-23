/**
 * Qui joue ? Transforme ce que le joueur a choisi (un compte, un ami déjà noté, ou un simple prénom)
 * en participant de match, et retrouve les bonnes personnes d'une fois sur l'autre.
 */
import type { PlayerIdentity } from "../types";
import { check, db, must, PlayerError } from "./context";

export type PersonRef = { key?: string | null; name?: string | null };
export type Participant = { key: string; userId: string | null; guestId: string | null; firstName: string };

type ProfileRow = { id: string; first_name: string | null; last_name: string | null; display_name: string | null; avatar_url: string | null; niveau_padel: number | null };
export const PROFILE_FIELDS = "id, first_name, last_name, display_name, avatar_url, niveau_padel";

export function identity(p: ProfileRow): PlayerIdentity {
  const words = (p.display_name ?? "").trim().split(/\s+/);
  return {
    key: `u:${p.id}`,
    firstName: p.first_name?.trim() || words[0] || "Joueur",
    lastName: p.last_name?.trim() || words.slice(1).join(" "),
    avatar: p.avatar_url,
    level: p.niveau_padel === null ? null : Number(p.niveau_padel),
  };
}

/** Prénom propre : espaces réduits, première lettre en majuscule, 30 caractères au plus */
export function cleanName(raw: string): string {
  const name = raw.replace(/[^\p{L}\p{M}' .-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 30);
  return name.replace(/(^|[\s-])(\p{L})/gu, (_, sep: string, letter: string) => sep + letter.toUpperCase());
}

const sameName = (a: string, b: string) => normalize(a) === normalize(b);
const normalize = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

type GuestRow = { id: string; first_name: string; last_name: string | null; converted_to_user_id: string | null };

/** Amis sans compte que le joueur connaît : ceux qu'il a ajoutés et ceux avec qui il a joué */
async function knownGuests(userId: string): Promise<GuestRow[]> {
  const fields = "id, first_name, last_name, converted_to_user_id";
  const [invited, played] = await Promise.all([
    db().from("guest_players").select(fields).eq("invited_by_user_id", userId).order("created_at", { ascending: false }).limit(300),
    db().rpc("player_matches", { p_user: userId, p_limit: 100 }),
  ]);
  const rows = must(invited, "amis invités") as GuestRow[];
  const ids = ((played.data ?? []) as { players: { key: string }[] }[])
    .flatMap((m) => m.players.map((p) => p.key))
    .filter((k) => k.startsWith("g:"))
    .map((k) => k.slice(2))
    .filter((id) => !rows.some((r) => r.id === id));
  if (ids.length) {
    const others = await db().from("guest_players").select(fields).in("id", [...new Set(ids)]);
    rows.push(...((others.data ?? []) as GuestRow[]));
  }
  return rows;
}

export async function resolvePeople(userId: string, refs: PersonRef[]): Promise<Participant[]> {
  const userIds = refs.filter((r) => r.key?.startsWith("u:")).map((r) => r.key!.slice(2));
  const needGuests = refs.some((r) => !r.key?.startsWith("u:"));
  const [profiles, guests] = await Promise.all([
    userIds.length ? db().from("profiles").select(PROFILE_FIELDS).in("id", userIds) : null,
    needGuests ? knownGuests(userId) : [],
  ]);
  const byId = new Map(((profiles?.data ?? []) as ProfileRow[]).map((p) => [p.id, identity(p)]));

  const result: Participant[] = [];
  for (const ref of refs) {
    if (ref.key?.startsWith("u:")) {
      const p = byId.get(ref.key.slice(2));
      if (!p) throw new PlayerError("Ce joueur est introuvable.");
      result.push({ key: p.key, userId: ref.key.slice(2), guestId: null, firstName: p.firstName });
      continue;
    }
    if (ref.key?.startsWith("g:")) {
      const g = guests.find((x) => x.id === ref.key!.slice(2));
      if (!g) throw new PlayerError("Ce joueur est introuvable.");
      result.push(g.converted_to_user_id
        ? { key: `u:${g.converted_to_user_id}`, userId: g.converted_to_user_id, guestId: null, firstName: g.first_name }
        : { key: `g:${g.id}`, userId: null, guestId: g.id, firstName: g.first_name });
      continue;
    }
    const name = cleanName(ref.name ?? "");
    if (name.length < 2) throw new PlayerError("Indique le prénom de chaque joueur.");
    const known = guests.find((g) => !g.converted_to_user_id && sameName(`${g.first_name} ${g.last_name ?? ""}`, name) && !result.some((r) => r.guestId === g.id));
    if (known) {
      result.push({ key: `g:${known.id}`, userId: null, guestId: known.id, firstName: known.first_name });
      continue;
    }
    const [first, ...rest] = name.split(" ");
    const created = must(
      await db().from("guest_players").insert({ first_name: first, last_name: rest.join(" "), invited_by_user_id: userId }).select("id").single(),
      "ajout d'un ami",
    ) as { id: string };
    result.push({ key: `g:${created.id}`, userId: null, guestId: created.id, firstName: first });
  }
  return result;
}

/** Recherche d'un joueur inscrit par nom ou pseudo, son club d'abord */
export async function searchPlayers(userId: string, query: string): Promise<PlayerIdentity[]> {
  // Virgules, parenthèses et jokers ont un sens dans les filtres de l'API : on ne garde que le nom
  const q = query.replace(/[^\p{L}\p{M}\d' -]/gu, "").replace(/\s+/g, " ").trim().slice(0, 40);
  if (q.length < 2) return [];
  const me = await db().from("profiles").select("club_id").eq("id", userId).maybeSingle();
  const [first, last] = [q.split(" ")[0], q.split(" ").slice(1).join(" ")];
  let search = db().from("profiles").select(`${PROFILE_FIELDS}, club_id`).neq("id", userId).limit(30);
  search = last
    ? search.ilike("first_name", `${first}%`).ilike("last_name", `${last}%`)
    : search.or(`first_name.ilike.${first}%,last_name.ilike.${first}%,username.ilike.@${first}%`);
  const rows = must(await search, "recherche de joueurs") as (ProfileRow & { club_id: string | null })[];
  const mine = (me.data as { club_id: string | null } | null)?.club_id;
  return rows
    .filter((p) => p.first_name || p.display_name)
    .sort((a, b) => Number(!!mine && b.club_id === mine) - Number(!!mine && a.club_id === mine))
    .slice(0, 8)
    .map(identity);
}

/** Un ami crée son compte et récupère les matchs déjà notés à son prénom */
export async function claimGuest(userId: string, guestId: string): Promise<number> {
  const moved = Number(must(await db().rpc("claim_guest", { p_guest: guestId, p_user: userId }), "récupération des matchs"));
  if (moved > 0) {
    // Les notes prises sur l'invité suivent son compte
    const notes = await db().from("opponent_notes").select("user_id, tags").eq("player_key", `g:${guestId}`);
    for (const n of (notes.data ?? []) as { user_id: string; tags: string[] }[]) {
      check(await db().from("opponent_notes").upsert({ user_id: n.user_id, player_key: `u:${userId}`, tags: n.tags }), "carnet");
    }
    await db().from("opponent_notes").delete().eq("player_key", `g:${guestId}`);
  }
  return moved;
}
