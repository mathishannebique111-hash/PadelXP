import { after } from "next/server";
import { z } from "zod";
import { playerRoute } from "@/lib/player/server/context";
import { cancelGame, joinGame, leaveGame, updateGame } from "@/lib/player/server/games";

const token = z.string().max(40);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("join"), token }),
  z.object({ action: z.literal("leave"), token }),
  z.object({ action: z.literal("cancel") }),
  z.object({ action: z.literal("update"), startsAt: z.string().max(40), place: z.string().max(200).nullish() }),
]);

export const PATCH = playerRoute("modifier une partie", schema, async ({ userId, input, params }) => {
  if (input.action === "join") {
    const { game, spot, later } = await joinGame(input.token, { userId });
    after(later);
    return { game, spot };
  }
  if (input.action === "update") {
    const { game, later } = await updateGame(userId, params.id, input);
    after(later);
    return { game };
  }
  const { later } = input.action === "leave" ? await leaveGame(input.token, { userId }) : await cancelGame(userId, params.id);
  after(later);
});
