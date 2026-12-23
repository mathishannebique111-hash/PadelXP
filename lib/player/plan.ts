/**
 * Carnet d'adversaires et plan de match.
 * Le plan part uniquement de faits connus (carnet, niveaux, bilan, entraînement) :
 * rien n'est inventé sur le jeu d'un adversaire.
 */
import type { Tally } from "./rules";
import type { ThemeStat } from "./training";

export const NOTE_TAGS = {
  lobe: { label: "Lobe beaucoup", tip: "ne colle pas le filet, garde deux à trois mètres et recule dès que sa raquette s'ouvre" },
  smash: { label: "Smashe fort", tip: "lobe profond ou ne lobe pas : un lob court lui donne le point" },
  revers: { label: "Fragile en revers", tip: "joue sur son revers, surtout quand vous vous affrontez au filet" },
  vitres: { label: "Mal à l'aise avec les vitres", tip: "joue lent et profond dans son coin, la vitre fera le reste" },
  filet: { label: "Solide au filet", tip: "ne cherche pas à le traverser : balle basse au milieu, puis lob" },
  fautes: { label: "Fait des fautes", tip: "remets une balle de plus à chaque échange, la faute viendra d'en face" },
  mobile: { label: "Court partout", tip: "joue au milieu plutôt que dans les coins" },
  gaucher: { label: "Main gauche", tip: "repère vite où se trouve son coup droit avant de viser le milieu" },
} as const;

export type NoteTag = keyof typeof NOTE_TAGS;
export const isNoteTag = (t: string): t is NoteTag => Object.prototype.hasOwnProperty.call(NOTE_TAGS, t);

export type PlanOpponent = { name: string; level: number | null; tags: NoteTag[]; against: Tally };

export function buildPlan(input: { myLevel: number | null; opponents: PlanOpponent[]; weakest: ThemeStat | null }): string[] {
  const { myLevel, opponents, weakest } = input;
  const tips: string[] = [];

  for (const o of opponents) {
    for (const tag of o.tags) tips.push(`${o.name} : ${NOTE_TAGS[tag].tip}.`);
  }

  const nemesis = opponents.find((o) => o.against.losses >= 2 && o.against.losses > o.against.wins);
  if (nemesis) tips.push(`${nemesis.name} mène ${nemesis.against.losses} à ${nemesis.against.wins} contre toi. Change quelque chose dès le premier set : le rythme, ou le côté que tu vises.`);

  const levels = opponents.map((o) => o.level).filter((l): l is number => l !== null);
  if (myLevel !== null && levels.length) {
    const gap = levels.reduce((a, b) => a + b, 0) / levels.length - myLevel;
    if (gap >= 0.5) tips.push("Ils ont un meilleur niveau que toi. Allonge les échanges et sers-toi du lob pour reprendre le filet.");
    else if (gap <= -0.5) tips.push("Tu as l'avantage du niveau. Joue simple, garde le filet et laisse-les prendre les risques.");
    else tips.push("Vos niveaux se valent. L'équipe qui tiendra le filet le plus longtemps gagnera.");
  }

  if (weakest) tips.push(`Ton point à surveiller : ${weakest.label.toLowerCase()} (${weakest.correct} bonne${weakest.correct > 1 ? "s" : ""} réponse${weakest.correct > 1 ? "s" : ""} sur ${weakest.done} à l'entraînement).`);

  return tips.slice(0, 4);
}
