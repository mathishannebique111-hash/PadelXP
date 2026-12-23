import { z } from "zod";
import { playerRoute } from "@/lib/player/server/context";
import { activatePurchase } from "@/lib/player/server/premium";

const schema = z.object({ platform: z.enum(["apple", "android"]), receipt: z.string().min(20, "Reçu manquant.").max(2_000_000), intent: z.enum(["purchase", "restore", "check"]) });
export const POST = playerRoute("achat Premium", schema, async ({ userId, input }) => activatePurchase(userId, input.platform, input.receipt, input.intent));
