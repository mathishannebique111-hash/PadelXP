import { after } from "next/server";
import { z } from "zod";
import { playerRoute } from "@/lib/player/server/context";
import { history } from "@/lib/player/server/details";
import { recordMatch } from "@/lib/player/server/matches";

const person = z.object({ key: z.string().max(60).nullish(), name: z.string().max(60).nullish() });
const side = z.enum(["us", "them"]);
const schema = z.object({
  partner: person,
  opponents: z.tuple([person, person]),
  sets: z.array(z.object({ us: z.number().int().min(0).max(99), them: z.number().int().min(0).max(99), superTieBreak: z.boolean().optional() })).min(1).max(3),
  ledBy: side.nullish(),
  gameId: z.string().uuid().nullish(),
});

export const dynamic = "force-dynamic";
export const GET = playerRoute("historique", null, async ({ userId }) => history(userId));
export const POST = playerRoute("noter un score", schema, async ({ userId, input }) => {
  const { match, later } = await recordMatch(userId, input);
  after(later);
  return { match };
});
