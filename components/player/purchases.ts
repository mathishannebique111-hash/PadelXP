"use client";

/**
 * Achat du Premium dans l'app iPhone et Android (cordova-plugin-purchase 13).
 *
 * Le plugin fournit lui-même un reçu à jour au moment de `verify()` : on ne lit jamais un reçu
 * chargé avant l'achat. Une transaction n'est terminée (`finish`) que si le serveur l'a enregistrée ;
 * sinon elle revient au prochain lancement et l'accès s'active tout seul.
 */
import { Capacitor } from "@capacitor/core";
import { useSyncExternalStore } from "react";
import { api } from "./api";

const PRODUCT = "premium_monthly";
const CANCELLED = 6777006;
const REFUSED = 6778003;
const DAY = 86_400_000;

type Transaction = { transactionId?: string; products?: { id: string }[]; verify(): Promise<void> };
type Receipt = { nativeData?: { appStoreReceipt?: string }; verify(): Promise<void> };
type Offer = { id: string };
type Product = { id: string; pricing?: { price?: string }; getOffer(): Offer | undefined };
type StoreError = { code?: number; message?: string };
type Body = { id: string; transaction?: { type?: string; appStoreReceipt?: string; purchaseToken?: string } };
type When = {
  productUpdated(cb: (p: Product) => void): When;
  approved(cb: (t: Transaction) => void): When;
  verified(cb: (r: { finish(): Promise<void> }) => void): When;
  receiptsReady(cb: () => void): When;
};
type Store = {
  validator: (body: Body, done: (reply: object) => void) => void;
  localReceipts: Receipt[];
  register(product: object): void;
  when(): When;
  error(cb: (e: StoreError) => void): void;
  initialize(platforms: unknown[]): Promise<StoreError[] | undefined>;
  get(id: string): Product | undefined;
  order(offer: Offer): Promise<StoreError | undefined>;
  restorePurchases(): Promise<StoreError | undefined>;
};
type Plugin = { store: Store; ProductType: { PAID_SUBSCRIPTION: string }; Platform: { APPLE_APPSTORE: string; GOOGLE_PLAY: string } };

export type PurchaseState = {
  /** Dans l'app (achat par le store) ou sur le web (paiement par carte) */
  native: boolean;
  price: string | null;
  phase: "idle" | "buying" | "checking" | "restoring";
  notice: string | null;
  /** Augmente à chaque accès ouvert : l'écran recharge alors le profil */
  granted: number;
};

const initial: PurchaseState = { native: false, price: null, phase: "idle", notice: null, granted: 0 };
let state = initial;
let store: Store | null = null;
let started = false;
let watchdog: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

const set = (change: Partial<PurchaseState>) => {
  state = { ...state, ...change };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const usePurchases = () => useSyncExternalStore(subscribe, () => state, () => initial);

const isApple = () => Capacitor.getPlatform() === "ios";
const end = (notice: string | null = null) => {
  clearTimeout(watchdog);
  set({ phase: "idle", notice });
};

/** Le plugin a préparé un reçu à jour : le serveur décide */
async function validate(body: Body, done: (reply: object) => void) {
  clearTimeout(watchdog);
  // Un renouvellement traité au lancement reste silencieux
  const asked = state.phase !== "idle";
  const settle = (notice: string | null) => end(asked ? notice : null);
  const t = body.transaction;
  const receipt = t?.appStoreReceipt ?? t?.purchaseToken;
  if (!receipt) {
    settle("Le store n'a pas envoyé ton reçu. Rouvre l'app dans quelques minutes, l'accès s'activera tout seul.");
    return done({ ok: false, code: REFUSED, message: "reçu absent" });
  }
  const res = await api<{ premium: boolean; pending: boolean }>("POST", "/api/app/premium", { platform: isApple() ? "apple" : "android", receipt, intent: state.phase === "restoring" ? "restore" : "purchase" });
  if (!res.ok) {
    settle(res.status === 400 ? res.error : state.phase === "restoring" ? "La vérification a échoué. Réessaie dans quelques minutes." : "Ton paiement est bien passé, mais la vérification a échoué. Rouvre l'app dans quelques minutes, rien n'est perdu.");
    return done({ ok: false, code: REFUSED, message: res.error });
  }
  const recorded = res.premium || !res.pending;
  if (res.premium) set({ granted: state.granted + 1 });
  settle(res.premium ? null : res.pending ? "Le store n'a pas encore répondu. Réessaie dans quelques minutes." : "Aucun abonnement en cours sur ce compte.");
  done(recorded ? { ok: true, data: { id: body.id, latest_receipt: true, transaction: t, collection: [] } } : { ok: false, code: REFUSED, message: "à revérifier" });
}

/** Au plus une fois par jour : retrouve un abonnement renouvelé pendant que l'app était fermée */
async function dailyCheck() {
  if (!isApple()) return;
  try {
    if (Date.now() - Number(localStorage.getItem("pj-abo") ?? 0) < DAY) return;
    localStorage.setItem("pj-abo", String(Date.now()));
  } catch {
    return;
  }
  const receipt = store?.localReceipts.find((r) => r.nativeData?.appStoreReceipt)?.nativeData?.appStoreReceipt;
  if (!receipt) return;
  const res = await api<{ premium: boolean }>("POST", "/api/app/premium", { platform: "apple", receipt, intent: "check" });
  if (res.ok && res.premium) set({ granted: state.granted + 1 });
}

/** À appeler une fois au lancement : traite aussi les achats et renouvellements restés en attente */
export function startPurchases() {
  if (started || !Capacitor.isNativePlatform()) return;
  started = true;
  set({ native: true });
  let tries = 0;
  const timer = setInterval(() => {
    const plugin = (window as unknown as { CdvPurchase?: Plugin }).CdvPurchase;
    if (!plugin?.store && ++tries < 40) return;
    clearInterval(timer);
    if (!plugin?.store) return;
    store = plugin.store;
    const platform = isApple() ? plugin.Platform.APPLE_APPSTORE : plugin.Platform.GOOGLE_PLAY;
    store.validator = (body, done) => void validate(body, done);
    store.register({ id: PRODUCT, type: plugin.ProductType.PAID_SUBSCRIPTION, platform });
    store.when()
      .productUpdated((p) => p.id === PRODUCT && p.pricing?.price && set({ price: p.pricing.price }))
      .approved((t) => {
        // À chaque lancement, iOS annonce aussi l'app elle-même comme une transaction : seul l'abonnement compte
        if (!t.products?.some((p) => p.id === PRODUCT)) return;
        if (state.phase === "buying") set({ phase: "checking" });
        clearTimeout(watchdog);
        if (state.phase !== "idle") {
          watchdog = setTimeout(() => end("Ton paiement est bien passé, mais le reçu tarde à arriver. Rouvre l'app dans quelques minutes, l'accès s'activera tout seul."), 25_000);
        }
        void t.verify();
      })
      .verified((r) => void r.finish())
      .receiptsReady(() => void dailyCheck());
    store.error((e) => {
      if (state.phase !== "idle") end(e.code === CANCELLED ? null : "Le store ne répond pas. Réessaie dans un instant.");
    });
    void store.initialize([platform]);
  }, 500);
}

export async function buyPremium() {
  const offer = store?.get(PRODUCT)?.getOffer();
  if (!store || !offer) return set({ notice: "Le store n'est pas encore prêt. Réessaie dans quelques secondes." });
  set({ phase: "buying", notice: null });
  const error = await store.order(offer);
  if (error) return end(error.code === CANCELLED ? null : "L'achat n'a pas abouti. Rien n'a été débité.");
  // Achat soumis à l'accord d'un parent ou paiement différé : rien n'arrive tout de suite
  if (state.phase === "buying") watchdog = setTimeout(() => end("Ton achat attend une validation du store. L'accès s'activera tout seul."), 25_000);
}

export async function restorePremium() {
  if (!store) return set({ notice: "Le store n'est pas encore prêt. Réessaie dans quelques secondes." });
  set({ phase: "restoring", notice: null });
  const before = state.granted;
  await store.restorePurchases();
  // Sur iPhone, on vérifie le reçu même si aucun achat n'est revenu dans la file
  void store.localReceipts.find((r) => r.nativeData?.appStoreReceipt)?.verify();
  setTimeout(() => {
    if (state.phase === "restoring" && state.granted === before) end("Aucun abonnement trouvé avec ce compte.");
  }, 12_000);
}

export const manageUrl = () =>
  Capacitor.getPlatform() === "android"
    ? "https://play.google.com/store/account/subscriptions?package=eu.padelxp.player&sku=premium_monthly"
    : "https://apps.apple.com/account/subscriptions";
