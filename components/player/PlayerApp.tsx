"use client";

import { CalendarDays, GraduationCap, Trophy } from "lucide-react";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import HideSplashScreen from "@/components/HideSplashScreen";
import type { Snapshot } from "@/lib/player/types";
import { amIn, isOver } from "./GameBits";
import { MatchesTab } from "./MatchesTab";
import { useMatchViews } from "./MatchBits";
import { startPurchases, usePurchases } from "./purchases";
import { RankingTab } from "./RankingTab";
import { CoachSheet, HelpSheet } from "./sheets/ChatSheets";
import { GameSheet } from "./sheets/GameSheet";
import { DuelsSheet, HistorySheet } from "./sheets/HistorySheet";
import { MatchSheet } from "./sheets/MatchSheet";
import { MeSheet } from "./sheets/MeSheet";
import { NewGameSheet } from "./sheets/NewGameSheet";
import { PlayerSheet } from "./sheets/PlayerSheet";
import { PracticeSheet } from "./sheets/PracticeSheet";
import { PremiumSheet } from "./sheets/PremiumSheet";
import { PrepareSheet } from "./sheets/PrepareSheet";
import { ProfileSheet } from "./sheets/ProfileSheet";
import { ScoreSheet } from "./sheets/ScoreSheet";
import { PlayerProvider, usePlayer, type SheetState, type TabKey } from "./store";
import { TrainingTab } from "./TrainingTab";
import "./player.css";

const TABS = [
  { key: "matchs", label: "Matchs", icon: CalendarDays, view: MatchesTab },
  { key: "classement", label: "Classement", icon: Trophy, view: RankingTab },
  { key: "progresser", label: "Progresser", icon: GraduationCap, view: TrainingTab },
] as const;

export function PlayerApp({ snapshot, tab, sheet, canBook, fonts, court }: { snapshot: Snapshot; tab: TabKey; sheet: SheetState | null; canBook: boolean; fonts: string; /** Couleur du club, quand le joueur ouvre l'app de son club */ court?: string }) {
  return (
    <PlayerProvider initial={snapshot} startTab={tab} startSheet={sheet} canBook={canBook}>
      <div className={`pj ${fonts}`} data-chrome={court ?? "#0e52c2"} style={court ? ({ "--court": court } as CSSProperties) : undefined}>
        <HideSplashScreen />
        <Tabs />
        <Sheets />
        <Toast />
        <Background />
      </div>
    </PlayerProvider>
  );
}

function Tabs() {
  const { tab, setTab, snap, sheets } = usePlayer();
  const waiting = useMatchViews(snap.matches).filter((v) => v.toConfirm).length + snap.games.filter((g) => amIn(g) && isOver(g)).length;
  const practised = snap.training.answers.some((a) => a.isDaily && a.day === snap.today);
  const panels = useRef<Record<string, HTMLElement | null>>({});

  const badge: Record<TabKey, ReactNode> = {
    matchs: waiting > 0 && <i className="pj-badge" aria-label={`${waiting} à traiter`}>{waiting}</i>,
    classement: null,
    progresser: !practised && <i className="pj-badge is-dot" aria-label="situation du jour à faire" />,
  };

  // Chaque onglet garde sa position ; retoucher l'onglet ouvert ramène en haut
  const select = (key: TabKey) => (key === tab ? panels.current[key]?.scrollTo({ top: 0, behavior: "smooth" }) : setTab(key));
  const covered = sheets.some((s) => !s.closing);

  return (
    <>
      {TABS.map(({ key, label, view: View }) => (
        <main key={key} ref={(el) => { panels.current[key] = el; }} className={`pj-tab ${key === tab ? "" : "is-hidden"}`} aria-label={label} aria-hidden={key !== tab || covered}>
          <View />
        </main>
      ))}
      <nav className="pj-tabs" aria-label="Onglets" aria-hidden={covered}>
        {TABS.map(({ key, label, icon: Icon }) => (
          <button key={key} type="button" aria-current={key === tab ? "page" : undefined} onClick={() => select(key)}>
            <span><Icon size={25} strokeWidth={key === tab ? 2.5 : 2} aria-hidden="true" />{badge[key]}</span>
            {label}
          </button>
        ))}
      </nav>
    </>
  );
}

function Sheets() {
  const { sheets, close } = usePlayer();
  return sheets.map((s, i) => {
    const common = { onClose: close, closing: s.closing, nested: i > 0 };
    switch (s.type) {
      case "score": return <ScoreSheet key={s.id_} state={s} {...common} />;
      case "new-game": return <NewGameSheet key={s.id_} state={s} {...common} />;
      case "game": return <GameSheet key={s.id_} state={s} {...common} />;
      case "match": return <MatchSheet key={s.id_} state={s} {...common} />;
      case "player": return <PlayerSheet key={s.id_} state={s} {...common} />;
      case "prepare": return <PrepareSheet key={s.id_} state={s} {...common} />;
      case "premium": return <PremiumSheet key={s.id_} state={s} {...common} />;
      case "practice": return <PracticeSheet key={s.id_} state={s} {...common} />;
      case "coach": return <CoachSheet key={s.id_} state={s} {...common} />;
      case "me": return <MeSheet key={s.id_} {...common} />;
      case "history": return <HistorySheet key={s.id_} {...common} />;
      case "duels": return <DuelsSheet key={s.id_} {...common} />;
      case "profile": return <ProfileSheet key={s.id_} {...common} />;
      case "help": return <HelpSheet key={s.id_} {...common} />;
    }
  });
}

function Toast() {
  const { message } = usePlayer();
  return <div className={`pj-toast ${message ? "is-on" : ""}`} role="status" aria-live="polite">{message}</div>;
}

/** Réserve la hauteur du clavier : le bas des écrans (bouton, champ de message) reste au-dessus de lui */
function useKeyboardInset() {
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const update = () => {
      const hidden = window.innerHeight - view.height - view.offsetTop;
      // Sous 120 px, c'est une barre du navigateur, pas un clavier
      document.documentElement.style.setProperty("--keyboard", hidden > 120 ? `${Math.round(hidden)}px` : "0px");
    };
    view.addEventListener("resize", update);
    view.addEventListener("scroll", update);
    return () => {
      view.removeEventListener("resize", update);
      view.removeEventListener("scroll", update);
    };
  }, []);
}

/** Tâches de fond : achats en attente, clavier */
function Background() {
  useKeyboardInset();
  const { refresh } = usePlayer();
  const { granted } = usePurchases();
  useEffect(() => {
    startPurchases();
  }, []);
  useEffect(() => {
    if (granted) void refresh();
  }, [granted, refresh]);
  return null;
}
