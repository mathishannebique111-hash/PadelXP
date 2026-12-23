import { after } from "next/server";
import { z } from "zod";
import { playerRoute } from "@/lib/player/server/context";
import { addPlayer, cancelGame, joinGame, leaveGame, removePlayer, updateGame } from "@/lib/player/server/games";

const token = z.string().max(40);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("join"), token }),
  z.object({ action: z.literal("leave"), token }),
  z.object({ action: z.literal("cancel") }),
  z.object({ action: z.literal("add"), key: z.string().max(60).nullish(), name: z.string().max(60).nullish() }),
  z.object({ action: z.literal("remove"), playerId: z.string().uuid() }),
  z.object({ action: z.literal("update"), startsAt: z.string().max(40), place: z.string().max(200).nullish() }),
]);

export const PATCH = playerRoute("modifier une partie", schema, async ({ userId, input, params }) => {
  if (input.action === "join") {
    const { game, spot, later } = await joinGame(input.token, { userId });
    after(later);
    return { game, spot };
  }
  if (input.action === "update" || input.action === "add" || input.action === "remove") {
    const { game, later } =
      input.action === "update" ? await updateGame(userId, params.id, input)
      : input.action === "add" ? await addPlayer(userId, params.id, input)
      : await removePlayer(userId, params.id, input.playerId);
    after(later);
    return { game };
  }
  const { later } = input.action === "leave" ? await leaveGame(input.token, { userId }) : await cancelGame(userId, params.id);
  after(later);
});
