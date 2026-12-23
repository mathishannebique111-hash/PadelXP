/** Réponses à la situation du jour et à l'entraînement libre */
import { parisDay } from "../rules";
import { isCorrect } from "../situations";
import { findSituation, situationOfDay } from "../training";
import type { CircleAnswer, TrainingAnswer } from "../types";
import { check, db, must, PlayerError } from "./context";
import { playerIsPremium } from "./premium";

type Row = { day: string; situation_id: string; choice: number; correct: boolean; is_daily: boolean };
const toAnswer = (r: Row): TrainingAnswer => ({ day: r.day, situationId: r.situation_id, choice: r.choice, correct: r.correct, isDaily: r.is_daily });

export async function answersOf(userId: string): Promise<TrainingAnswer[]> {
  const { data, error } = await db().from("training_answers").select("day, situation_id, choice, correct, is_daily").eq("user_id", userId).order("created_at", { ascending: false }).limit(800);
  if (error) throw new Error(`entraînement : ${error.message}`);
  return ((data ?? []) as Row[]).map(toAnswer);
}

/** Qui, dans la bande, a déjà répondu aujourd'hui */
export async function circleAnswers(people: { key: string; firstName: string; avatar: string | null }[], today: string): Promise<CircleAnswer[]> {
  const ids = people.filter((p) => p.key.startsWith("u:")).map((p) => p.key.slice(2));
  if (!ids.length) return [];
  const { data } = await db().from("training_answers").select("user_id, correct").eq("day", today).eq("is_daily", true).in("user_id", ids);
  return ((data ?? []) as { user_id: string; correct: boolean }[]).flatMap((a) => {
    const p = people.find((x) => x.key === `u:${a.user_id}`);
    return p ? [{ key: p.key, firstName: p.firstName, avatar: p.avatar, correct: a.correct }] : [];
  });
}

export async function answerSituation(userId: string, input: { situationId: string; choice: number }): Promise<{ answer: TrainingAnswer }> {
  const situation = findSituation(input.situationId);
  if (!situation) throw new PlayerError("Cette situation n'existe plus.");
  const today = parisDay();
  const isDaily = situationOfDay(today).id === situation.id;
  const done = isDaily ? await db().from("training_answers").select("day, situation_id, choice, correct, is_daily").eq("user_id", userId).eq("day", today).eq("is_daily", true).maybeSingle() : null;
  // La première réponse du jour est la bonne : on ne la rejoue pas
  if (done?.data) return { answer: toAnswer(done.data as Row) };
  if (!isDaily && !(await playerIsPremium(userId))) throw new PlayerError("L'entraînement libre fait partie du Premium.");

  const row = { user_id: userId, day: today, situation_id: situation.id, choice: input.choice, correct: isCorrect(input.choice), is_daily: isDaily };
  const saved = await db().from("training_answers").insert(row);
  if (saved.error && !/duplicate|unique/i.test(saved.error.message)) check(saved, "réponse");
  return { answer: toAnswer(row) };
}

/** Pour le rappel du soir : joueurs dont la série s'arrêterait aujourd'hui */
export async function streaksAtRisk(today: string, yesterday: string): Promise<string[]> {
  const [before, now] = await Promise.all([
    db().from("training_answers").select("user_id").eq("day", yesterday).eq("is_daily", true).limit(5000),
    db().from("training_answers").select("user_id").eq("day", today).eq("is_daily", true).limit(5000),
  ]);
  const done = new Set((must(now, "réponses du jour") as { user_id: string }[]).map((r) => r.user_id));
  return (must(before, "réponses d'hier") as { user_id: string }[]).map((r) => r.user_id).filter((id) => !done.has(id));
}
