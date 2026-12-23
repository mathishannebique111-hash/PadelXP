import { after } from "next/server";
import { z } from "zod";
import { PlayerError, publicRoute } from "@/lib/player/server/context";
import { answerMatch, matchByToken } from "@/lib/player/server/matches";
import { claimGuest } from "@/lib/player/server/people";

const guestKey = z.string().regex(/^g:[0-9a-f-]{36}$/, "Choisis ton prénom.");

async function matchWithGuest(token: string, key: string) {
  const match = await matchByToken(token);
  if (!match || !match.players.some((p) => p.key === key)) throw new PlayerError("Ce lien n'est plus valable.");
  return match;
}

/** Un ami sans compte confirme ou conteste le score */
export const POST = publicRoute("répondre par le lien", z.object({ key: guestKey, ok: z.boolean() }), async ({ input, params }) => {
  const match = await matchWithGuest(params.token, input.key);
  const { match: updated, later } = await answerMatch(match.id, input.key, input.ok);
  after(later);
  return { match: updated };
});

/** « C'est moi » : un joueur connecté récupère les matchs notés à son prénom */
export const PUT = publicRoute("récupérer ses matchs", z.object({ key: guestKey }), async ({ userId, input, params }) => {
  if (!userId) throw new PlayerError("Connecte-toi d'abord.");
  const match = await matchWithGuest(params.token, input.key);
  if (match.players.some((p) => p.key === `u:${userId}`)) throw new PlayerError("Tu es déjà dans ce match avec ton compte.");
  return { moved: await claimGuest(userId, input.key.slice(2)) };
});
