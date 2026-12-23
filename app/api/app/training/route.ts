import { z } from "zod";
import { playerRoute } from "@/lib/player/server/context";
import { answerSituation } from "@/lib/player/server/training";

const schema = z.object({ situationId: z.string().max(40), choice: z.number().int().min(0).max(2) });
export const POST = playerRoute("situation du jour", schema, async ({ userId, input }) => answerSituation(userId, input));
