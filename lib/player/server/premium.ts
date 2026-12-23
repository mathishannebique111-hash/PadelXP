/**
 * Premium : essai offert, achats Apple / Google vérifiés, renouvellements suivis chaque jour.
 *
 * Principe : l'accès suit la date de fin donnée par le store. Quand le store ne répond pas,
 * un client qui vient de payer garde un accès provisoire, une seule fois, le temps de vérifier.
 */
import { createHash, createSign } from "crypto";
import { logger } from "@/lib/logger";
import { TRIAL } from "../rules";
import { check, db, must, PlayerError } from "./context";
import { push } from "./notify";

const DAY = 86_400_000;
const PRODUCTS = ["premium_monthly", "premium", "eu.padelxp.player.premium_monthly"];
const ANDROID_PACKAGE = process.env.ANDROID_PACKAGE_NAME || "eu.padelxp.player";
/** Marge après l'échéance : un renouvellement peut mettre quelques heures à remonter */
const MARGIN = DAY;

export type Platform = "apple" | "android";
export type Verdict =
  | { state: "active" | "expired"; originalId: string; expiresAt: Date }
  /** Reçu valable, mais sans abonnement dedans */
  | { state: "none" }
  /** Le store ne répond pas */
  | { state: "unknown" }
  | { state: "refused" }
  /** La clé du store manque côté serveur : rien ne peut être vérifié */
  | { state: "unconfigured" };

type PremiumRow = { is_premium: boolean | null; premium_until: string | null; payment_method: string | null };

export function isPremium(p: PremiumRow | null | undefined, now = new Date()): boolean {
  if (!p?.is_premium) return false;
  // Stripe coupe lui-même l'accès à la fin de l'abonnement ; un accès sans date est offert
  if (p.payment_method === "stripe" || !p.premium_until) return true;
  return Date.parse(p.premium_until) > now.getTime();
}

export async function playerIsPremium(userId: string): Promise<boolean> {
  const { data } = await db().from("profiles").select("is_premium, premium_until, payment_method").eq("id", userId).maybeSingle();
  return isPremium(data as PremiumRow | null);
}

// ------------------------------------------------------------
// Essai : 14 jours au 3e match confirmé, une seule fois
// ------------------------------------------------------------
export async function offerTrial(userId: string, now = new Date()): Promise<boolean> {
  const { data } = await db().from("profiles").select("is_premium, premium_until, payment_method, matchs_joues, premium_trial_at").eq("id", userId).maybeSingle();
  const p = data as (PremiumRow & { matchs_joues: number | null; premium_trial_at: string | null }) | null;
  if (!p || p.premium_trial_at || isPremium(p, now) || (p.matchs_joues ?? 0) < TRIAL.afterMatches) return false;

  const until = new Date(now.getTime() + TRIAL.days * DAY).toISOString();
  const won = await db().from("profiles")
    .update({ is_premium: true, premium_until: until, premium_since: now.toISOString(), payment_method: "trial", premium_trial_at: now.toISOString() })
    .eq("id", userId).is("premium_trial_at", null).select("id");
  if (won.error || !won.data?.length) return false;
  await push([userId], {
    kind: "premium", path: "/home?ecran=premium", title: `${TRIAL.days} jours de Premium offerts`,
    message: "Tu as assez de matchs pour voir contre qui tu gagnes, et préparer les prochains.",
  });
  return true;
}

// ------------------------------------------------------------
// Vérification auprès des stores
// ------------------------------------------------------------
type AppleItem = { product_id: string; original_transaction_id: string; expires_date_ms?: string; cancellation_date_ms?: string };
type AppleReply = { status: number; latest_receipt_info?: AppleItem[]; receipt?: { in_app?: AppleItem[] } };

/** Lecture d'une réponse d'Apple (séparée du réseau pour être testée) */
export function readAppleReply(reply: AppleReply, now = new Date()): Verdict {
  // 21002 à 21010 : reçu illisible ou refusé ; 21004 : mauvaise clé partagée ; 21005 et 211xx : Apple indisponible
  if (reply.status === 21004) return { state: "unconfigured" };
  if (reply.status === 21005 || reply.status === 21009 || (reply.status >= 21100 && reply.status < 21200)) return { state: "unknown" };
  if (reply.status !== 0 && reply.status !== 21006) return { state: "refused" };
  const items = [...(reply.latest_receipt_info ?? []), ...(reply.receipt?.in_app ?? [])]
    .filter((i) => PRODUCTS.includes(i.product_id) && i.expires_date_ms && !i.cancellation_date_ms)
    .sort((a, b) => Number(b.expires_date_ms) - Number(a.expires_date_ms));
  if (!items.length) return { state: "none" };
  const expiresAt = new Date(Number(items[0].expires_date_ms));
  return { state: expiresAt > now ? "active" : "expired", originalId: items[0].original_transaction_id, expiresAt };
}

async function askApple(receipt: string): Promise<Verdict> {
  const password = process.env.APPLE_IAP_SHARED_SECRET;
  if (!password) return { state: "unconfigured" };
  const ask = async (host: string) => {
    const res = await fetch(`https://${host}.itunes.apple.com/verifyReceipt`, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({ "receipt-data": receipt, password, "exclude-old-transactions": true }),
    });
    return (await res.json()) as AppleReply;
  };
  try {
    let reply = await ask("buy");
    if (reply.status === 21007) reply = await ask("sandbox");
    return readAppleReply(reply);
  } catch (error) {
    logger.warn("[premium] Apple ne répond pas", { error: (error as Error).message });
    return { state: "unknown" };
  }
}

async function googleToken(): Promise<string | null> {
  const raw = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_KEY;
  if (!raw) return null;
  const key = JSON.parse(raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8")) as { client_email: string; private_key: string };
  const now = Math.floor(Date.now() / 1000);
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = `${part({ alg: "RS256", typ: "JWT" })}.${part({ iss: key.client_email, scope: "https://www.googleapis.com/auth/androidpublisher", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(key.private_key, "base64url");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", signal: AbortSignal.timeout(15_000),
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
  });
  if (!res.ok) throw new Error(`connexion Google : ${res.status}`);
  return ((await res.json()) as { access_token: string }).access_token;
}

/** Jeton d'achat Android : identifiant stable d'un abonnement, renouvellements compris */
const androidId = (purchaseToken: string) => createHash("sha256").update(purchaseToken).digest("hex");

async function askGoogle(purchaseToken: string): Promise<Verdict> {
  try {
    const token = await googleToken();
    if (!token) return { state: "unconfigured" };
    const res = await fetch(
      `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${ANDROID_PACKAGE}/purchases/subscriptions/premium_monthly/tokens/${encodeURIComponent(purchaseToken)}`,
      { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) },
    );
    if (res.status === 400 || res.status === 404 || res.status === 410) return { state: "refused" };
    if (!res.ok) return { state: "unknown" };
    const { expiryTimeMillis } = (await res.json()) as { expiryTimeMillis?: string };
    if (!expiryTimeMillis) return { state: "unknown" };
    const expiresAt = new Date(Number(expiryTimeMillis));
    return { state: expiresAt > new Date() ? "active" : "expired", originalId: androidId(purchaseToken), expiresAt };
  } catch (error) {
    logger.warn("[premium] Google ne répond pas", { error: (error as Error).message });
    return { state: "unknown" };
  }
}

const verify = (platform: Platform, receipt: string) => (platform === "apple" ? askApple(receipt) : askGoogle(receipt));

// ------------------------------------------------------------
// Activation
// ------------------------------------------------------------
async function grant(userId: string, platform: Platform, until: Date) {
  const { data } = await db().from("profiles").select("is_premium, premium_until, payment_method, premium_since").eq("id", userId).maybeSingle();
  const p = data as (PremiumRow & { premium_since: string | null }) | null;
  // Un accès déjà plus long (offert, parrainage) n'est jamais raccourci
  const keep = isPremium(p) && (!p!.premium_until || Date.parse(p!.premium_until) > until.getTime());
  check(await db().from("profiles").update({
    is_premium: true, payment_method: platform, premium_since: isPremium(p) ? p!.premium_since : new Date().toISOString(),
    ...(keep ? {} : { premium_until: until.toISOString() }),
  }).eq("id", userId), "activation du Premium");
}

async function remember(userId: string, platform: Platform, originalId: string, receipt: string, expiresAt: Date) {
  const { data } = await db().from("premium_purchases").select("user_id").eq("platform", platform).eq("original_id", originalId).maybeSingle();
  if (data && (data as { user_id: string }).user_id !== userId) throw new PlayerError("Cet abonnement est déjà lié à un autre compte PadelXP. Écris-nous pour le transférer.");
  check(await db().from("premium_purchases").upsert(
    { user_id: userId, platform, original_id: originalId, receipt, expires_at: expiresAt.toISOString(), checked_at: new Date().toISOString() },
    { onConflict: "platform,original_id" },
  ), "suivi de l'achat");
}

export type Activation = { premium: boolean; /** La vérification devra être refaite */ pending: boolean };

/**
 * purchase : le store vient de valider un paiement. Le joueur a payé, il ne doit pas attendre.
 * restore  : le joueur cherche un ancien abonnement.
 * check    : contrôle silencieux au lancement, pour retrouver un renouvellement.
 * Seul un achat peut ouvrir un accès avant que le store l'ait confirmé.
 */
export type Intent = "purchase" | "restore" | "check";

export async function activatePurchase(userId: string, platform: Platform, receipt: string, intent: Intent = "purchase"): Promise<Activation> {
  if (intent === "check") {
    const { data } = await db().from("profiles").select("payment_method").eq("id", userId).maybeSingle();
    const method = (data as { payment_method: string | null } | null)?.payment_method ?? "";
    if (!method.startsWith(platform)) return { premium: await playerIsPremium(userId), pending: false };
  }

  const verdict = await verify(platform, receipt);
  if (verdict.state === "active") {
    await remember(userId, platform, verdict.originalId, receipt, verdict.expiresAt);
    await grant(userId, platform, new Date(verdict.expiresAt.getTime() + MARGIN));
    return { premium: true, pending: false };
  }
  if (verdict.state === "refused" && intent !== "check") {
    logger.warn("[premium] reçu refusé par le store", { userId, platform });
    throw new PlayerError("Le store n'a pas reconnu cet achat.");
  }

  // Sans la clé Google, un jeton d'achat Android reste une preuve correcte : le téléphone ne le donne que pour un abonnement en cours
  const trusted = intent === "purchase" || (intent === "restore" && platform === "android");
  if (verdict.state === "unconfigured") {
    logger.error("[premium] clé du store absente sur le serveur : achats impossibles à vérifier", { userId, platform, intent });
    if (!trusted) return { premium: await playerIsPremium(userId), pending: true };
    // iPhone : le mois payé. Android : 7 jours, prolongés à chaque ouverture tant que l'abonnement court
    const until = new Date(Date.now() + (platform === "apple" ? 31 : 7) * DAY);
    await remember(userId, platform, platform === "android" ? androidId(receipt) : `sans-cle:${userId}`, receipt, until);
    await grant(userId, platform, until);
    return { premium: true, pending: true };
  }
  if ((verdict.state === "none" || verdict.state === "unknown") && intent === "purchase") {
    // Accès provisoire de 3 jours, une seule fois par compte, le temps que l'achat remonte
    const until = new Date(Date.now() + 3 * DAY);
    const first = await db().from("premium_purchases").insert({ user_id: userId, platform, original_id: `provisoire:${userId}`, receipt, expires_at: until.toISOString() });
    if (!first.error) await grant(userId, platform, until);
    logger.warn("[premium] achat à revérifier", { userId, platform, state: verdict.state, provisoire: !first.error });
    return { premium: await playerIsPremium(userId), pending: true };
  }
  return { premium: await playerIsPremium(userId), pending: verdict.state === "unknown" };
}

/** Chaque jour : prolonge les abonnements renouvelés. Les autres s'arrêtent à leur date de fin. */
export async function refreshPurchases(now = new Date()): Promise<{ checked: number; renewed: number }> {
  const rows = must(
    await db().from("premium_purchases").select("id, user_id, platform, receipt, original_id, expires_at")
      .lt("expires_at", new Date(now.getTime() + DAY).toISOString())
      .gt("expires_at", new Date(now.getTime() - 30 * DAY).toISOString()).limit(500),
    "abonnements à vérifier",
  ) as { id: string; user_id: string; platform: Platform; receipt: string; original_id: string; expires_at: string }[];
  let renewed = 0;
  for (const p of rows) {
    const verdict = await verify(p.platform, p.receipt);
    if (verdict.state !== "active") continue;
    try {
      await remember(p.user_id, p.platform, verdict.originalId, p.receipt, verdict.expiresAt);
      await grant(p.user_id, p.platform, new Date(verdict.expiresAt.getTime() + MARGIN));
      // L'accès provisoire a trouvé son abonnement
      if (p.original_id !== verdict.originalId) await db().from("premium_purchases").delete().eq("id", p.id);
      renewed++;
    } catch (error) {
      logger.error("[premium] renouvellement", { userId: p.user_id, error: (error as Error).message });
    }
  }
  return { checked: rows.length, renewed };
}
