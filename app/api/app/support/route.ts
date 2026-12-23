import { z } from "zod";
import { supportThread, writeSupport } from "@/lib/player/server/chats";
import { playerRoute } from "@/lib/player/server/context";

export const dynamic = "force-dynamic";
export const GET = playerRoute("aide", null, async ({ userId }) => supportThread(userId));
export const POST = playerRoute("message à l'aide", z.object({ text: z.string().min(1, "Écris ton message.").max(4000) }), async ({ userId, input }) => writeSupport(userId, input.text));
