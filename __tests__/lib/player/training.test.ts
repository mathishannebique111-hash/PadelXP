/** @jest-environment node */
import { buildPlan } from "@/lib/player/plan";
import { addDays } from "@/lib/player/rules";
import { optionOrder, SITUATIONS, THEMES } from "@/lib/player/situations";
import { dayNumber, nextPractice, sharedSituation, situationOfDay, themeStats, weakestTheme } from "@/lib/player/training";
import type { TrainingAnswer } from "@/lib/player/types";

const answer = (situationId: string, correct: boolean, day = "2026-12-24"): TrainingAnswer => ({ day, situationId, correct, choice: correct ? 0 : 1, isDaily: false });

describe("contenu des situations", () => {
  test("identifiants uniques et textes complets", () => {
    expect(new Set(SITUATIONS.map((s) => s.id)).size).toBe(SITUATIONS.length);
    for (const s of SITUATIONS) {
      expect(s.options).toHaveLength(3);
      expect(new Set(s.options.map((o) => o.text)).size).toBe(3);
      for (const o of s.options) expect(o.ball || o.move).toBeTruthy();
      expect(s.why.length).toBeGreaterThan(40);
      expect(s.rule.length).toBeGreaterThan(8);
    }
  });

  test("chaque joueur est du bon côté du filet", () => {
    for (const s of SITUATIONS) {
      for (const [x, y] of [s.me, s.mate]) expect(x > 0 && x < 10 && y > 0 && y < 10).toBe(true);
      for (const [x, y] of s.opponents) expect(x > 0 && x < 10 && y > 10 && y < 20).toBe(true);
      for (const o of s.options) if (o.move) expect(o.move[1]).toBeLessThan(10);
    }
  });

  test("la bonne réponse n'est pas toujours à la même place", () => {
    const places = SITUATIONS.map((s) => optionOrder(s).indexOf(0));
    for (const p of [0, 1, 2]) expect(places.filter((x) => x === p).length).toBeGreaterThan(SITUATIONS.length / 6);
    for (const s of SITUATIONS) expect([...optionOrder(s)].sort()).toEqual([0, 1, 2]);
  });
});

describe("situation du jour", () => {
  test("toute la liste passe avant une répétition, sans deux thèmes identiques de suite", () => {
    const days = Array.from({ length: SITUATIONS.length }, (_, i) => situationOfDay(addDays("2026-12-24", i)));
    expect(new Set(days.map((s) => s.id)).size).toBe(SITUATIONS.length);
    for (let i = 1; i < days.length; i++) expect(days[i].theme).not.toBe(days[i - 1].theme);
    expect(dayNumber("2026-12-24")).toBe(24);
    expect(situationOfDay("2025-01-01")).toBeTruthy();
  });
});

describe("situation partagée", () => {
  test("le lien d'un jour montre toujours la même situation, jamais une future", () => {
    expect(sharedSituation("24", "2026-12-24")).toBe(situationOfDay("2026-12-24"));
    expect(sharedSituation("20", "2026-12-24")).toBe(situationOfDay("2026-12-20"));
    for (const n of ["25", "0", "-1", "abc", "1.5", ""]) expect(sharedSituation(n, "2026-12-24")).toBeNull();
  });
});

describe("progression", () => {
  test("seule la dernière réponse compte", () => {
    const stats = themeStats([answer("filet-1", false, "2026-12-20"), answer("filet-1", true, "2026-12-24")]);
    expect(stats.find((t) => t.key === "filet")).toMatchObject({ done: 1, correct: 1 });
    expect(stats).toHaveLength(Object.keys(THEMES).length);
  });

  test("thème le plus raté", () => {
    expect(weakestTheme([answer("filet-1", true)])).toBeNull();
    expect(weakestTheme([answer("lobs-1", false), answer("lobs-2", false), answer("filet-1", true), answer("filet-2", false)])).toMatchObject({ key: "lobs", done: 2, correct: 0 });
  });

  test("l'entraînement ramène d'abord les erreurs, puis l'inconnu", () => {
    const answers = [answer("filet-1", true), answer("filet-3", false)];
    expect(nextPractice(answers, "filet", [])?.id).toBe("filet-3");
    expect(nextPractice(answers, "filet", ["filet-3"])?.id).toBe("filet-2");
    expect(nextPractice(answers, "filet", SITUATIONS.map((s) => s.id))).toBeNull();
  });
});

describe("plan de match", () => {
  const nobody = { wins: 0, losses: 0 };
  test("ne dit que ce qu'on sait", () => {
    expect(buildPlan({ myLevel: null, opponents: [{ name: "Hugo", level: null, tags: [], against: nobody }], weakest: null })).toEqual([]);
  });
  test("carnet, bilan, niveau, dans cet ordre et quatre au plus", () => {
    const plan = buildPlan({
      myLevel: 5,
      opponents: [
        { name: "Hugo", level: 6, tags: ["lobe", "revers"], against: { wins: 1, losses: 3 } },
        { name: "Léa", level: 6, tags: [], against: nobody },
      ],
      weakest: { key: "lobs", label: "Lobs et smashs", done: 4, correct: 1 },
    });
    expect(plan).toHaveLength(4);
    expect(plan[0]).toMatch(/^Hugo : ne colle pas le filet/);
    expect(plan[2]).toContain("Hugo mène 3 à 1");
    expect(plan[3]).toContain("meilleur niveau");
  });
});
