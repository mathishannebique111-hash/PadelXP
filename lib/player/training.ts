/**
 * Situation du jour et entraînement.
 * Tout le monde reçoit la même situation le même jour : on peut donc comparer dans sa bande.
 */
import { addDays, parisDay } from "./rules";
import { SITUATIONS, THEMES, type Situation, type ThemeKey } from "./situations";
import type { TrainingAnswer } from "./types";

const FIRST_DAY = "2026-12-01";

/** Numéro du jour, pour l'affichage (« n° 12 ») et le choix de la situation */
export function dayNumber(day: string): number {
  return Math.round((Date.parse(day) - Date.parse(FIRST_DAY)) / 86_400_000) + 1;
}

/**
 * Le pas de 11 est premier avec le nombre de situations : on parcourt toute la liste
 * avant de revoir la même, et deux jours de suite ne tombent pas sur le même thème.
 */
export function situationOfDay(day: string): Situation {
  const n = SITUATIONS.length;
  const i = (((dayNumber(day) - 1) * 11) % n + n) % n;
  return SITUATIONS[i];
}

/** Situation d'un lien partagé (/p/situation/12) : celle du jour ou d'un jour passé, jamais une future */
export function sharedSituation(n: string, today = parisDay()): Situation | null {
  const number = /^\d{1,5}$/.test(n) ? Number(n) : 0;
  return number >= 1 && number <= dayNumber(today) ? situationOfDay(addDays(FIRST_DAY, number - 1)) : null;
}

export const findSituation = (id: string) => SITUATIONS.find((s) => s.id === id) ?? null;

export type ThemeStat = { key: ThemeKey; label: string; done: number; correct: number };

/** Réussite par thème, sur la dernière réponse donnée à chaque situation */
export function themeStats(answers: TrainingAnswer[]): ThemeStat[] {
  const last = new Map<string, boolean>();
  for (const a of [...answers].sort((x, y) => x.day.localeCompare(y.day))) last.set(a.situationId, a.correct);
  return (Object.keys(THEMES) as ThemeKey[]).map((key) => {
    const list = SITUATIONS.filter((s) => s.theme === key && last.has(s.id));
    return { key, label: THEMES[key], done: list.length, correct: list.filter((s) => last.get(s.id)).length };
  });
}

/** Thème le plus raté, à partir de 2 situations vues */
export function weakestTheme(answers: TrainingAnswer[]): ThemeStat | null {
  return (
    themeStats(answers)
      .filter((t) => t.done >= 2 && t.correct < t.done)
      .sort((a, b) => a.correct / a.done - b.correct / b.done || b.done - a.done)[0] ?? null
  );
}

/**
 * Prochaine situation de l'entraînement libre : d'abord celles qu'on a ratées,
 * puis celles qu'on n'a jamais vues, puis les autres.
 */
export function nextPractice(answers: TrainingAnswer[], theme: ThemeKey | null, exclude: string[]): Situation | null {
  const last = new Map<string, boolean>();
  for (const a of answers) if (!last.has(a.situationId)) last.set(a.situationId, a.correct);
  const pool = SITUATIONS.filter((s) => (!theme || s.theme === theme) && !exclude.includes(s.id));
  const rank = (s: Situation) => (last.get(s.id) === false ? 0 : last.has(s.id) ? 2 : 1);
  return [...pool].sort((a, b) => rank(a) - rank(b))[0] ?? null;
}
