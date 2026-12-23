import { playerRoute } from "@/lib/player/server/context";
import { gamePlan } from "@/lib/player/server/details";

export const dynamic = "force-dynamic";
export const GET = playerRoute("préparer un match", null, async ({ userId, params }) => gamePlan(userId, params.token));
