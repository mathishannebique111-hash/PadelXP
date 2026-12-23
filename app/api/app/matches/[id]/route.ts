import { after } from "next/server";
import { z } from "zod";
import { playerRoute } from "@/lib/player/server/context";
import { answerMatch, deleteMatch } from "@/lib/player/server/matches";

export const PATCH = playerRoute("répondre à un score", z.object({ ok: z.boolean() }), async ({ userId, input, params }) => {
  const { match, later } = await answerMatch(params.id, `u:${userId}`, input.ok);
  after(later);
  return { match };
});
export const DELETE = playerRoute("supprimer un score", null, async ({ userId, params }) => deleteMatch(userId, params.id));
