import { playerRoute } from "@/lib/player/server/context";
import { searchPlayers } from "@/lib/player/server/people";

export const dynamic = "force-dynamic";
export const GET = playerRoute("chercher un joueur", null, async ({ userId, req }) => ({
  players: await searchPlayers(userId, new URL(req.url).searchParams.get("q") ?? ""),
}));
