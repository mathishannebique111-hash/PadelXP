"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { targetFrom, type Tab } from "@/lib/player/links";
import type { ThemeKey } from "@/lib/player/situations";
import type { GameCard, MatchCard, Snapshot } from "@/lib/player/types";
import { api } from "./api";
import { startPush } from "./push";

export type TabKey = Tab;

/** Joueur déjà choisi quand on ouvre la saisie d'un score */
export type Prefill = { key: string | null; name: string; avatar?: string | null };

export type SheetState =
  | { type: "score"; gameId?: string; people?: Prefill[]; partner?: Prefill; opponents?: Prefill[] }
  | { type: "new-game"; edit?: GameCard; invite?: string[] }
  | { type: "game"; id: string; created?: boolean }
  | { type: "match"; id: string; match?: MatchCard }
  | { type: "player"; playerKey: string; name: string }
  | { type: "prepare"; game: GameCard }
  | { type: "premium"; reason?: "prepare" | "duels" | "training" | "coach"; thanks?: boolean }
  | { type: "me" }
  | { type: "history" }
  | { type: "duels" }
  | { type: "profile" }
  | { type: "practice"; theme?: ThemeKey }
  | { type: "coach"; question?: string }
  | { type: "help" };

type Open = SheetState & { id_: number; closing?: boolean };

type Store = {
  snap: Snapshot;
  tab: TabKey;
  setTab: (t: TabKey) => void;
  sheets: Open[];
  open: (s: SheetState) => void;
  /** Remplace l'écran du dessus sans ajouter d'étape au bouton retour */
  replace: (s: SheetState) => void;
  close: () => void;
  closeAll: () => void;
  refresh: () => Promise<void>;
  patch: (change: (s: Snapshot) => Snapshot) => void;
  toast: (message: string) => void;
  message: string | null;
  /** Le club propose la réservation de terrains */
  canBook: boolean;
  /** À appeler quand une notification devient utile (match proposé, score noté) */
  askPush: () => void;
};

const Context = createContext<Store | null>(null);

export function usePlayer(): Store {
  const store = useContext(Context);
  if (!store) throw new Error("usePlayer doit être utilisé dans PlayerProvider");
  return store;
}

const TAB_PARAM = "onglet";
const EXIT_MS = 190;

export function PlayerProvider({ initial, startTab, startSheet, canBook, children }: { initial: Snapshot; startTab: TabKey; startSheet: SheetState | null; canBook: boolean; children: ReactNode }) {
  const [snap, setSnap] = useState(initial);
  const [tab, setTabState] = useState<TabKey>(startTab);
  const [sheets, setSheets] = useState<Open[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const depth = useRef(0);
  const ids = useRef(0);
  const loadedAt = useRef(Date.now());
  const loading = useRef(false);

  const userId = initial.me.id;
  const askPush = useCallback(() => void startPush(userId, true), [userId]);
  useEffect(() => void startPush(userId, false), [userId]);

  const toast = useCallback((text: string) => setMessage(text), []);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), Math.min(6000, 2200 + message.length * 40));
    return () => clearTimeout(t);
  }, [message]);

  const refresh = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    const res = await api<{ snapshot: Snapshot }>("GET", "/api/app/snapshot");
    loading.current = false;
    if (res.ok) {
      loadedAt.current = Date.now();
      setSnap(res.snapshot);
    } else if (res.status === 401) window.location.href = "/player/login";
  }, []);

  // Au retour dans l'app, tout est remis à jour sans rien demander
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && Date.now() - loadedAt.current > 15_000 && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    document.addEventListener("resume", onVisible);
    window.addEventListener("focus", onVisible);
    const timer = setInterval(() => document.visibilityState === "visible" && void refresh(), 90_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      document.removeEventListener("resume", onVisible);
      window.removeEventListener("focus", onVisible);
      clearInterval(timer);
    };
  }, [refresh]);

  const setTab = useCallback((t: TabKey) => {
    setTabState(t);
    const url = new URL(window.location.href);
    if (t === "matchs") url.searchParams.delete(TAB_PARAM);
    else url.searchParams.set(TAB_PARAM, t);
    window.history.replaceState(window.history.state, "", url);
  }, []);

  /* Chaque écran ouvert ajoute une étape à l'historique : le geste « retour » du téléphone le referme. */
  const open = useCallback((s: SheetState) => {
    depth.current += 1;
    ids.current += 1;
    window.history.pushState({ pjDepth: depth.current }, "");
    setSheets((list) => [...list.filter((x) => !x.closing), { ...s, id_: ids.current }]);
  }, []);
  const replace = useCallback((s: SheetState) => {
    ids.current += 1;
    setSheets((list) => [...list.filter((x) => !x.closing).slice(0, -1), { ...s, id_: ids.current }]);
  }, []);
  const close = useCallback(() => {
    if (depth.current > 0) window.history.back();
  }, []);
  const closeAll = useCallback(() => {
    if (depth.current > 0) window.history.go(-depth.current);
  }, []);

  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const target = Number((e.state as { pjDepth?: number } | null)?.pjDepth ?? 0);
      if (target >= depth.current) return;
      depth.current = target;
      setSheets((list) => list.map((s, i) => (i >= target ? { ...s, closing: true } : s)));
      setTimeout(() => setSheets((list) => list.filter((s) => !s.closing)), EXIT_MS);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Lien profond (notification, lien partagé) : on ouvre le bon écran puis on nettoie l'adresse
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const url = new URL(window.location.href);
    ["match", "partie", "joueur", "ecran", "tab", "premium_success"].forEach((p) => url.searchParams.delete(p));
    window.history.replaceState({ ...window.history.state, pjDepth: 0 }, "", url);
    if (startSheet) open(startSheet);
  }, [open, startSheet]);

  // Notification touchée alors que l'app est déjà ouverte : pas de rechargement de page
  useEffect(() => {
    const onOpen = (e: Event) => {
      const path = (e as CustomEvent<string | null>).detail;
      void refresh();
      if (!path) return;
      const url = new URL(path, window.location.origin);
      if (url.pathname !== "/home") return;
      e.preventDefault();
      const { tab: to, sheet } = targetFrom(url.searchParams);
      const go = () => {
        setTab(to);
        if (sheet) open(sheet);
      };
      if (depth.current === 0) return go();
      closeAll();
      setTimeout(go, EXIT_MS + 60);
    };
    window.addEventListener("pj-open", onOpen);
    return () => window.removeEventListener("pj-open", onOpen);
  }, [refresh, setTab, open, closeAll]);

  const value = useMemo<Store>(
    () => ({ snap, tab, setTab, sheets, open, replace, close, closeAll, refresh, patch: setSnap, toast, message, canBook, askPush }),
    [snap, tab, setTab, sheets, open, replace, close, closeAll, refresh, toast, message, canBook, askPush],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
