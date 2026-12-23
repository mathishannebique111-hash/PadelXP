import { coachThread } from "@/lib/player/server/chats";
import { playerRoute } from "@/lib/player/server/context";

export const dynamic = "force-dynamic";
/** La conversation en cours. L'envoi d'un message passe par /api/coach/chat (réponse au fil de l'eau). */
export const GET = playerRoute("coach", null, async ({ userId }) => coachThread(userId));
