/**
 * Notifications de l'app joueur. Volontairement peu nombreuses :
 * seulement ce qui demande une réponse ou change un match à venir.
 */
import { logger } from "@/lib/logger";
import { sendPushNotification } from "@/lib/notifications/send-push";
import { db } from "./context";

export type Push = { title: string; message: string; path: string; kind: string };

/** Garde une trace (utile au plafond quotidien) puis envoie sur le téléphone. Ne lève jamais d'erreur. */
export async function push(userIds: (string | null | undefined)[], { title, message, path, kind }: Push): Promise<void> {
  const ids = [...new Set(userIds.filter((id): id is string => !!id))];
  if (!ids.length) return;
  try {
    const { error } = await db().from("notifications").insert(
      ids.map((user_id) => ({ user_id, type: "system", title, message, data: { kind, path }, is_read: true, read: true })),
    );
    if (error) logger.warn("[joueur] trace de notification", { error: error.message });
    await Promise.allSettled(ids.map((id) => sendPushNotification(id, title, message, { path, kind })));
  } catch (error) {
    logger.error("[joueur] notification", { error: (error as Error).message });
  }
}
