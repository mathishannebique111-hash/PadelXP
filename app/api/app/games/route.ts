import { after } from "next/server";
import { z } from "zod";
import { playerRoute } from "@/lib/player/server/context";
import { createGame } from "@/lib/player/server/games";

const schema = z.object({ startsAt: z.string().max(40), place: z.string().max(200).nullish(), invite: z.array(z.string().max(60)).max(50).optional() });

export const POST = playerRoute("proposer une partie", schema, async ({ userId, input }) => {
  const { game, later } = await createGame(userId, input);
  after(later);
  return { game };
});
