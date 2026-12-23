"use client";

import { ChevronRight, CircleHelp, Crown, Gift, History, Lock, LogOut, MapPin, MessageCircle, Swords, UserRound } from "lucide-react";
import type { ReactNode } from "react";
import { viewMatch, type MatchView } from "@/lib/player/rules";
import { shareText, shareUrl } from "../api";
import { LevelCurve } from "../LevelCurve";
import { usePlayer } from "../store";
import { Avatar, Form, levelText, plural, Sheet } from "../ui";

export function untilLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" });
}

export function MeSheet({ onClose, closing, nested }: { onClose: () => void; closing?: boolean; nested?: boolean }) {
  const { snap, open, canBook, toast } = usePlayer();
  const { me } = snap;
  const views = snap.matches.filter((m) => m.status === "confirmed").map((m) => viewMatch(m, me.key)).filter((v): v is MatchView => !!v);
  const form = views.slice(0, 5).map((v) => v.won).reverse();

  const invite = async () => {
    const text = `Rejoins-moi sur PadelXP pour noter nos matchs. Avec le code ${me.referralCode} à l'inscription, on gagne chacun 15 jours de Premium : ${shareUrl("/download?de=parrainage")}`;
    const res = await shareText(text).catch(() => null);
    if (res === "copied") toast("Message copié, envoie-le à ton ami");
  };

  const logout = () => {
    try {
      sessionStorage.clear();
    } catch { /* sans conséquence */ }
    window.location.href = "/logout";
  };

  return (
    <Sheet title={`${me.firstName} ${me.lastName}`.trim()} onClose={onClose} closing={closing} nested={nested} footer={undefined}>
      <div className="pj-id">
        <Avatar name={me.firstName} src={me.avatar} size={84} tone="me" />
        <div>
          <p className="pj-level"><b>{levelText(me.level)}</b><span>niveau</span></p>
          {form.length > 0 ? <Form results={form} size={13} /> : <p>Ton niveau évolue dès ton premier match confirmé.</p>}
        </div>
      </div>
      <LevelCurve />

      <nav className="pj-menu" aria-label="Mon espace">
        <Item icon={<History />} label="Tous mes matchs" note={me.matchCount ? plural(me.matchCount, "match", "matchs") : undefined} onClick={() => open({ type: "history" })} />
        <Item icon={<Swords />} label="Avec qui je gagne" locked={!me.premium} onClick={() => open(me.premium ? { type: "duels" } : { type: "premium", reason: "duels" })} />
        <Item icon={<Crown />} label="Premium" note={me.premium ? (me.premiumSource === "trial" && me.premiumUntil ? `offert jusqu'au ${untilLabel(me.premiumUntil)}` : "actif") : undefined} onClick={() => open({ type: "premium" })} />
        <Item icon={<MessageCircle />} label="Demander au coach" onClick={() => open({ type: "coach" })} />
        {me.referralCode && <Item icon={<Gift />} label="Inviter un ami" note="15 jours offerts" onClick={invite} />}
        {canBook && <Item icon={<MapPin />} label="Réserver un terrain" onClick={() => { window.location.href = "/book"; }} />}
      </nav>
      <nav className="pj-menu" aria-label="Compte">
        <Item icon={<UserRound />} label="Mon profil" onClick={() => open({ type: "profile" })} />
        <Item icon={<CircleHelp />} label="Aide" onClick={() => open({ type: "help" })} />
        <Item icon={<LogOut />} label="Me déconnecter" onClick={logout} />
      </nav>
    </Sheet>
  );
}

function Item({ icon, label, note, locked, onClick }: { icon: ReactNode; label: string; note?: string; locked?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}>
      {icon}
      <span>{label}</span>
      {note && <small>{note}</small>}
      {locked ? <Lock size={17} aria-label="Premium" /> : <ChevronRight size={18} aria-hidden="true" />}
    </button>
  );
}
