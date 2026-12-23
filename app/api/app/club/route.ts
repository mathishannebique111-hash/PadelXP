import { z } from "zod";
import { playerRoute } from "@/lib/player/server/context";
import { joinClub } from "@/lib/player/server/details";

export const POST = playerRoute("rejoindre un club", z.object({ code: z.string().min(3, "Entre le code du club.").max(60) }), async ({ userId, input }) => joinClub(userId, input.code));
