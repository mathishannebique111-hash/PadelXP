import { z } from "zod";
import { playerRoute } from "@/lib/player/server/context";
import { updateProfile } from "@/lib/player/server/details";

const schema = z.object({
  firstName: z.string().max(60).optional(), lastName: z.string().max(60).optional(),
  side: z.enum(["left", "right", "indifferent"]).nullish(), level: z.number().optional(),
});
export const PATCH = playerRoute("profil", schema, async ({ userId, input }) => updateProfile(userId, input));
