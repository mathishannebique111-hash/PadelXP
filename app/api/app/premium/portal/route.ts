import Stripe from "stripe";
import { PlayerError, playerRoute } from "@/lib/player/server/context";

/** Abonnement pris par carte sur le web : gérer ou arrêter, chez Stripe */
export const POST = playerRoute("gérer l'abonnement", null, async ({ userId, req }) => {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? "", { apiVersion: "2025-10-29.clover" });
  const found = await stripe.subscriptions.search({ query: `metadata['userId']:'${userId}'`, limit: 10 });
  const subscription = found.data.find((s) => s.status === "active" || s.status === "trialing" || s.status === "past_due");
  if (!subscription) throw new PlayerError("Aucun abonnement par carte trouvé. S'il a été pris dans l'app, gère-le dans les réglages de ton téléphone.");
  const customer = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
  const session = await stripe.billingPortal.sessions.create({ customer, return_url: new URL("/home?ecran=premium", process.env.NEXT_PUBLIC_SITE_URL ?? req.url).toString() });
  return { url: session.url };
});
