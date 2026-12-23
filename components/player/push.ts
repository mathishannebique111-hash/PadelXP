import { Capacitor } from "@capacitor/core";

/**
 * Notifications du téléphone. L'autorisation n'est demandée (`ask`) qu'au moment où elle a un sens :
 * après avoir proposé un match, pris une place ou noté un score.
 */
export async function startPush(userId: string, ask: boolean): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const { PushNotificationsService } = await import("@/lib/notifications/push-notifications");
  await PushNotificationsService.initialize(userId, { ask });
}
