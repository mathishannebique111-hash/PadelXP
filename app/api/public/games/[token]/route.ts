import { after } from "next/server";
import { z } from "zod";
import { publicRoute } from "@/lib/player/server/context";
import { joinGame, leaveGame } from "@/lib/player/server/games";

/** Prendre sa place depuis le lien : avec son compte s'il est connecté, sinon avec un prénom */
export const POST = publicRoute("rejoindre par le lien", z.object({ name: z.string().max(60).optional() }), async ({ userId, input, params }) => {
  const { game, playerId, secret, spot, later } = await joinGame(params.token, userId ? { userId } : { name: input.name ?? "" });
  after(later);
  return { game, playerId, secret, spot };
});

export const DELETE = publicRoute("se retirer par le lien", z.object({ playerId: z.string().uuid(), secret: z.string().min(8).max(60) }), async ({ input, params }) => {
  const { later } = await leaveGame(params.token, input);
  after(later);
});
