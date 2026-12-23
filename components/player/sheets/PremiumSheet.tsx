"use client";

import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPremiumCheckoutSession } from "@/app/actions/premium";
import { TRIAL } from "@/lib/player/rules";
import { api } from "../api";
import { buyPremium, manageUrl, restorePremium, usePurchases } from "../purchases";
import { usePlayer, type SheetState } from "../store";
import { Button, plural, Sheet } from "../ui";
import { untilLabel } from "./MeSheet";

const HEADLINES = {
  prepare: "Arrive au match avec un plan",
  duels: "Sache enfin qui mène",
  training: "Entraîne tes réflexes sans limite",
  coach: "Continue avec le coach",
} as const;

const PERKS = [
  ["Un plan pour chaque match", "Le niveau, la forme et les habitudes de tes adversaires, et quoi en faire."],
  ["Tes duels et tes partenaires", "Avec qui tu gagnes, qui te bat, match après match."],
  ["L'entraînement sans limite", "Toutes les situations de jeu. Celles que tu rates reviennent en premier."],
  ["Le coach sans limite", "Pose toutes tes questions, il connaît tes matchs."],
] as const;

export function PremiumSheet({ state, onClose, closing, nested }: { state: Extract<SheetState, { type: "premium" }>; onClose: () => void; closing?: boolean; nested?: boolean }) {
  const { snap, refresh, toast } = usePlayer();
  const store = usePurchases();
  const [leaving, setLeaving] = useState(false);
  const { me } = snap;
  const trial = me.premiumSource === "trial";
  const paid = me.premium && !trial;

  // Retour du paiement par carte : la confirmation de la banque peut prendre quelques secondes
  const [waiting, setWaiting] = useState(!!state.thanks && !paid);
  const tries = useRef(0);
  useEffect(() => {
    if (!waiting) return;
    if (paid) return setWaiting(false);
    const t = setInterval(() => {
      if (++tries.current > 15) return setWaiting(false);
      void refresh();
    }, 2000);
    return () => clearInterval(t);
  }, [waiting, paid, refresh]);

  const buy = async () => {
    if (store.native) return void buyPremium();
    setLeaving(true);
    const res = await createPremiumCheckoutSession("/home").catch(() => null);
    if (res?.url) window.location.href = res.url;
    else {
      setLeaving(false);
      toast("Le paiement n'est pas disponible pour l'instant. Réessaie plus tard.");
    }
  };

  const manage = async () => {
    setLeaving(true);
    const res = await api<{ url: string }>("POST", "/api/app/premium/portal");
    if (res.ok) window.location.href = res.url;
    else {
      setLeaving(false);
      toast(res.error);
    }
  };

  const price = store.price ?? "4,99 €";
  const busy = leaving || waiting || store.phase !== "idle";
  const apple = store.native && /iphone|ipad|ipod|mac/i.test(navigator.userAgent);

  return (
    <Sheet title="Premium" tone="court" onClose={onClose} closing={closing} nested={nested}
      footer={paid ? <Button tone="ball" wide onClick={onClose}>Continuer</Button> : (
        <div className="pj-stack">
          <Button tone="ball" wide busy={busy} onClick={buy}>{trial ? "Garder le Premium" : "Passer Premium"} · {price} par mois</Button>
          <p className="pj-legal">
            {store.native
              ? <>Abonnement mensuel renouvelé automatiquement, sauf annulation au moins 24 h avant la fin du mois dans les réglages {apple ? "Apple" : "Google Play"}.</>
              : <>Abonnement mensuel, sans engagement. Tu l&apos;arrêtes quand tu veux.</>}
            {" "}<a href="/player/terms" target="_blank">Conditions</a> · <a href="/player/privacy" target="_blank">Confidentialité</a>
            {store.native && <> · <button type="button" disabled={busy} onClick={() => void restorePremium()}>Restaurer mes achats</button></>}
          </p>
        </div>
      )}>
      <div className="pj-premium">
        <h3>{paid ? "Merci, ton Premium est actif" : waiting ? "On active ton accès…" : state.reason ? HEADLINES[state.reason] : "Prépare mieux, gagne plus souvent"}</h3>
        {store.notice && <p className="pj-notice" role="status">{store.notice}</p>}
        <ul>
          {PERKS.map(([title, text]) => <li key={title}><Check size={22} strokeWidth={3} aria-hidden="true" /><span><strong>{title}</strong>{text}</span></li>)}
        </ul>
        {trial && me.premiumUntil && <p className="pj-offer">Offert jusqu&apos;au {untilLabel(me.premiumUntil)}. Ensuite, tu décides.</p>}
        {me.trialIn !== null && <p className="pj-offer"><strong>{TRIAL.days} jours offerts</strong> dès {me.trialIn === 1 ? "ton prochain match confirmé" : `tes ${plural(me.trialIn, "prochain match confirmé", "prochains matchs confirmés")}`}, sans carte bancaire.</p>}
        {paid && me.premiumSource === "subscription" && (
          <p className="pj-offer">{store.native ? <a href={manageUrl()}>Gérer mon abonnement</a> : <button type="button" className="pj-link" disabled={leaving} onClick={manage}>Gérer ou arrêter mon abonnement</button>}</p>
        )}
      </div>
    </Sheet>
  );
}
