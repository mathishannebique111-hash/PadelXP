/**
 * Tout ce qu'il faut pour afficher les trois onglets, en un seul aller-retour :
 * passer d'un onglet à l'autre est ensuite instantané.
 */
import { monthRange, parisDay, TRIAL } from "../rules";
import type { CircleRow, MatchCard, Snapshot } from "../types";
import { db, must } from "./context";
import { gamesOf } from "./games";
import { isPremium } from "./premium";
import { answersOf, circleAnswers } from "./training";

type Profile = {
  id: string; first_name: string | null; last_name: string | null; display_name: string | null; avatar_url: string | null; niveau_padel: number | null;
  matchs_joues: number | null; club_id: string | null; preferred_side: Snapshot["me"]["side"]; is_premium: boolean | null; premium_until: string | null; payment_method: string | null; premium_trial_at: string | null; referral_code: string | null;
  clubs: { name: string } | null;
};

export async function circleOf(userId: string, day: string, shift = 0): Promise<CircleRow[]> {
  const { from, to } = monthRange(day, shift);
  return must(await db().rpc("circle_ranking", { p_user: userId, p_from: from.toISOString(), p_to: to.toISOString() }), "classement de la bande") as CircleRow[];
}

export async function matchesOf(userId: string, limit: number): Promise<MatchCard[]> {
  return must(await db().rpc("player_matches", { p_user: userId, p_limit: limit }), "matchs") as MatchCard[];
}

export async function loadSnapshot(userId: string, now = new Date()): Promise<Snapshot> {
  const today = parisDay(now);
  const [profile, games, matches, circle, answers] = await Promise.all([
    db().from("profiles").select("id, first_name, last_name, display_name, avatar_url, niveau_padel, matchs_joues, club_id, preferred_side, is_premium, premium_until, payment_method, premium_trial_at, referral_code, clubs(name)").eq("id", userId).single(),
    gamesOf(userId, now),
    matchesOf(userId, 20),
    circleOf(userId, today),
    answersOf(userId),
  ]);
  const p = must(profile, "profil") as unknown as Profile;
  const others = circle.filter((c) => c.key !== `u:${userId}`);
  return {
    me: {
      id: userId, key: `u:${userId}`,
      firstName: p.first_name?.trim() || (p.display_name ?? "").split(/\s+/)[0] || "Joueur",
      lastName: p.last_name?.trim() ?? "", avatar: p.avatar_url,
      level: p.niveau_padel === null ? null : Number(p.niveau_padel), matchCount: p.matchs_joues ?? 0,
      clubId: p.club_id, clubName: p.clubs?.name ?? null, side: p.preferred_side,
      premium: isPremium(p, now), premiumUntil: p.premium_until,
      premiumSource: !isPremium(p, now) ? null : p.payment_method === "trial" ? "trial" : ["apple", "android", "stripe"].includes(p.payment_method ?? "") ? "subscription" : "gift",
      trialIn: isPremium(p, now) || p.premium_trial_at ? null : Math.max(1, TRIAL.afterMatches - (p.matchs_joues ?? 0)),
      referralCode: p.referral_code,
    },
    games, matches, circle,
    training: { answers, circleToday: await circleAnswers(others, today) },
    today,
  };
}
