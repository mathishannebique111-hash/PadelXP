import { z } from "zod";
import { playerRoute } from "@/lib/player/server/context";
import { playerSheet, saveNote } from "@/lib/player/server/details";

export const dynamic = "force-dynamic";
export const GET = playerRoute("fiche joueur", null, async ({ userId, params }) => ({ sheet: await playerSheet(userId, decodeURIComponent(params.key)) }));
export const PUT = playerRoute("carnet", z.object({ tags: z.array(z.string().max(30)).max(20) }), async ({ userId, input, params }) => saveNote(userId, decodeURIComponent(params.key), input.tags));
