/** @jest-environment node */
import {
  addDays, duelWith, gameMessage, isValidSet, listNames, monthRange, parisDay, parisMidnight, peopleStats, resolveMatch,
  claimMessage, gapLine, ofMonth, parisHour, parisTime, rankingMessage, rankOf, scoreFor, scoreMessage, setFrom, shortName, streakOf, superTieBreakFrom, viewMatch, weekOf, whenLabel,
} from "@/lib/player/rules";
import type { CircleRow, MatchCard, MatchPlayer } from "@/lib/player/types";

const player = (key: string, firstName: string, team: 1 | 2, answer: boolean | null = null, lastName = ""): MatchPlayer => ({
  key, firstName, lastName, team, answer, avatar: null, level: 5, delta: null, levelAfter: null,
});
const match = (over: Partial<MatchCard> = {}): MatchCard => ({
  id: "m", playedAt: "2026-12-20T18:00:00Z", status: "confirmed", score: "6-4 / 3-6 / 10-7", winner: 1, token: "t", createdBy: "a",
  players: [player("u:a", "Camille", 1, true), player("u:b", "Inès", 1), player("u:c", "Léa", 2), player("g:d", "Hugo", 2)],
  ...over,
});

describe("scores", () => {
  test("deux gestes suffisent pour un set valide", () => {
    expect(setFrom("us", 4)).toEqual({ us: 6, them: 4 });
    expect(setFrom("them", 5)).toEqual({ us: 5, them: 7 });
    expect(setFrom("us", 6)).toEqual({ us: 7, them: 6 });
    for (const side of ["us", "them"] as const) for (let g = 0; g <= 6; g++) expect(isValidSet(setFrom(side, g))).toBe(true);
    for (let p = 0; p <= 14; p++) expect(isValidSet(superTieBreakFrom("us", p))).toBe(true);
  });

  test.each([[6, 5], [6, 6], [7, 4], [8, 6], [5, 3], [0, 0], [-1, 6], [6, 1.5]])("%s-%s est refusé", (us, them) => {
    expect(isValidSet({ us, them })).toBe(false);
  });

  test("super tie-break : 10 points et 2 d'écart", () => {
    expect(isValidSet({ us: 10, them: 9, superTieBreak: true })).toBe(false);
    expect(isValidSet({ us: 12, them: 10, superTieBreak: true })).toBe(true);
    expect(isValidSet({ us: 14, them: 10, superTieBreak: true })).toBe(false);
  });

  test("vainqueur déduit des sets", () => {
    expect(resolveMatch([setFrom("us", 4), setFrom("us", 3)])).toMatchObject({ winner: "us", us: 2, them: 0, details: "6-4 / 6-3", stopped: false });
    expect(resolveMatch([setFrom("us", 4), setFrom("them", 3), superTieBreakFrom("them", 7)])).toMatchObject({ winner: "them", details: "6-4 / 3-6 / 7-10" });
    expect(resolveMatch([setFrom("them", 2)])).toMatchObject({ winner: "them", us: 0, them: 1 });
  });

  test("un set partout : il faut un set décisif ou l'équipe qui menait", () => {
    const split = [setFrom("us", 4), setFrom("them", 3)];
    expect(resolveMatch(split)).toHaveProperty("error");
    expect(resolveMatch(split, "them")).toMatchObject({ winner: "them", us: 1, them: 1, stopped: true });
  });

  test("scores incohérents refusés", () => {
    expect(resolveMatch([])).toHaveProperty("error");
    expect(resolveMatch([setFrom("us", 1), setFrom("us", 1), setFrom("us", 1)])).toHaveProperty("error");
    expect(resolveMatch([{ us: 6, them: 5 }])).toHaveProperty("error");
    expect(resolveMatch([superTieBreakFrom("us", 3)])).toHaveProperty("error");
  });

  test("le score se lit du côté du joueur", () => {
    expect(scoreFor("6-4 / 3-6 / 10-7", 1)).toBe("6-4  3-6  10-7");
    expect(scoreFor("6-4 / 3-6 / 10-7", 2)).toBe("4-6  6-3  7-10");
    expect(scoreFor(null, 1)).toBe("");
  });
});

describe("un match vu par un joueur", () => {
  test("gagné, perdu, partenaire et adversaires", () => {
    expect(viewMatch(match(), "u:a")).toMatchObject({ won: true, mate: { key: "u:b" }, toConfirm: false, waiting: false });
    const lea = viewMatch(match(), "u:c")!;
    expect(lea.won).toBe(false);
    expect(lea.opponents.map((o) => o.key)).toEqual(["u:a", "u:b"]);
    expect(viewMatch(match(), "u:z")).toBeNull();
  });

  test("seule l'équipe adverse a quelque chose à confirmer", () => {
    const pending = match({ status: "pending" });
    expect(viewMatch(pending, "u:c")).toMatchObject({ toConfirm: true, waiting: false });
    expect(viewMatch(pending, "u:b")).toMatchObject({ toConfirm: false, waiting: true });
    expect(viewMatch(pending, "u:a")).toMatchObject({ toConfirm: false, waiting: true });
  });

  test("bilan contre et avec un joueur, sans les matchs non confirmés", () => {
    const list = [match(), match({ id: "2", winner: 2 }), match({ id: "3", status: "pending" }), match({ id: "4", players: [player("u:a", "Camille", 2), player("u:c", "Léa", 2), player("u:x", "Tom", 1), player("u:y", "Zoé", 1)] })];
    expect(duelWith(list, "u:a", "u:c")).toMatchObject({ against: { wins: 1, losses: 1 }, together: { wins: 0, losses: 1 } });
    const { partners, opponents } = peopleStats(list, "u:a");
    expect(partners[0]).toMatchObject({ player: { key: "u:b" }, wins: 1, losses: 1 });
    expect(opponents.find((o) => o.player.key === "g:d")).toMatchObject({ wins: 1, losses: 1 });
  });

  test("les joueurs anonymes n'apparaissent pas dans les bilans", () => {
    const anon = match({ players: [player("u:a", "Camille", 1), player("g:1", "Joueur", 1, null, "Anonyme A"), player("g:2", "Joueur", 2, null, "Anonyme B"), player("g:3", "Joueur", 2, null, "Anonyme C")] });
    expect(peopleStats([anon], "u:a")).toEqual({ partners: [], opponents: [] });
    expect(shortName(anon.players[1])).toBe("Anonyme");
  });
});

describe("noms", () => {
  test("l'initiale n'apparaît que pour les homonymes", () => {
    const a = { firstName: "Hugo", lastName: "Bernard" }, b = { firstName: "Hugo", lastName: "Petit" }, c = { firstName: "Léa", lastName: "Roy" };
    expect(shortName(a, [a, c])).toBe("Hugo");
    expect(shortName(a, [a, b, c])).toBe("Hugo B.");
    expect(listNames(["Léa"])).toBe("Léa");
    expect(listNames(["Léa", "Hugo", "Inès"])).toBe("Léa, Hugo et Inès");
  });
});

describe("jours en heure de Paris", () => {
  test("le jour change à minuit à Paris, pas à Londres", () => {
    expect(parisDay(new Date("2026-12-24T22:59:00Z"))).toBe("2026-12-24");
    expect(parisDay(new Date("2026-12-24T23:01:00Z"))).toBe("2026-12-25");
    expect(parisDay(new Date("2026-07-01T22:01:00Z"))).toBe("2026-07-02");
  });

  test("début de journée et de mois, hiver comme été", () => {
    expect(parisMidnight("2026-12-01").toISOString()).toBe("2026-11-30T23:00:00.000Z");
    expect(parisMidnight("2026-07-01").toISOString()).toBe("2026-06-30T22:00:00.000Z");
    const dec = monthRange("2026-12-24");
    expect([dec.label, dec.from.toISOString(), dec.to.toISOString()]).toEqual(["décembre", "2026-11-30T23:00:00.000Z", "2026-12-31T23:00:00.000Z"]);
    expect(monthRange("2027-01-05", -1).label).toBe("décembre");
  });

  test("heure choisie : la même pour tout le monde, été comme hiver et les jours de changement", () => {
    expect(parisTime("2026-12-24", "19:30").toISOString()).toBe("2026-12-24T18:30:00.000Z");
    expect(parisTime("2026-07-14", "19:30").toISOString()).toBe("2026-07-14T17:30:00.000Z");
    expect(parisTime("2027-03-28", "10:00").toISOString()).toBe("2027-03-28T08:00:00.000Z");
    expect(parisTime("2026-10-25", "10:00").toISOString()).toBe("2026-10-25T09:00:00.000Z");
    for (const day of ["2026-12-24", "2027-03-28", "2026-10-25"]) for (const h of ["07:00", "12:30", "22:30"]) expect(parisHour(parisTime(day, h).toISOString())).toBe(h);
  });

  test("série : elle tient tant que la journée n'est pas finie", () => {
    expect(streakOf(["2026-12-22", "2026-12-23", "2026-12-24"], "2026-12-24")).toBe(3);
    expect(streakOf(["2026-12-22", "2026-12-23"], "2026-12-24")).toBe(2);
    expect(streakOf(["2026-12-21", "2026-12-22"], "2026-12-24")).toBe(0);
    expect(streakOf([], "2026-12-24")).toBe(0);
    expect(streakOf(["2026-12-31", "2027-01-01"], "2027-01-01")).toBe(2);
  });

  test("semaine du lundi au dimanche", () => {
    expect(weekOf("2026-12-24")[0]).toBe("2026-12-21");
    expect(weekOf("2026-12-27")[6]).toBe("2026-12-27");
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
  });

  test("libellés de date", () => {
    const now = new Date("2026-12-23T10:00:00Z");
    expect(whenLabel("2026-12-23T18:00:00Z", now)).toBe("aujourd'hui à 19 h");
    expect(whenLabel("2026-12-24T18:30:00Z", now)).toBe("demain à 19 h 30");
    expect(whenLabel("2026-12-31T18:00:00Z", now)).toMatch(/^jeudi 31 déc\.? à 19 h$/);
  });
});

describe("classement", () => {
  const row = (key: string, firstName: string, wins: number, losses: number): CircleRow => ({ key, firstName, lastName: "", avatar: null, level: null, wins, losses, points: wins * 10 + losses * 3 });
  const rows = [row("a", "Léa", 4, 0), row("b", "Tom", 2, 1), row("c", "Inès", 2, 1), row("d", "Hugo", 0, 1), row("e", "Nora", 0, 0)];

  test("les ex æquo partagent la place, sans match on n'est pas classé", () => {
    expect(rows.map((r) => rankOf(rows, r.key))).toEqual([1, 2, 2, 4, null]);
    expect(rankOf(rows, "inconnu")).toBeNull();
  });
  test("ce qu'il manque pour passer devant", () => {
    expect(gapLine(rows, "b")).toBe("Encore 2 victoires et tu passes devant Léa");
    expect(gapLine(rows, "d")).toMatch(/^Encore 3 victoires et tu passes devant (Tom|Inès)$/);
    expect(gapLine(rows, "a")).toBe("Tom te passe devant en 2 victoires");
    expect(gapLine(rows, "e")).toBeNull();
    expect(gapLine([rows[0]], "a")).toBeNull();
  });
  test("messages pour le groupe et pour un ami sans compte", () => {
    expect(ofMonth("avril")).toBe("d'avril");
    expect(rankingMessage("octobre", rows, "u")).toBe("Notre classement padel d'octobre :\n1. Léa, 40 pts\n2. Tom, 23 pts\n2. Inès, 23 pts\n4. Hugo, 3 pts\nOn note nos matchs ici : u");
    expect(claimMessage("Hugo", 1, "u")).toBe("Hugo, ton dernier match avec nous est déjà noté sur PadelXP. Récupère-le ici : u");
    expect(claimMessage("Hugo", 3, "u")).toBe("Hugo, tes 3 derniers matchs avec nous sont déjà notés sur PadelXP. Récupère-les ici : u");
  });
});

describe("messages partagés", () => {
  test("invitation : la date reste juste même lue le lendemain", () => {
    expect(gameMessage("2026-12-24T18:00:00Z", "Padel Square", 2, "https://x/1")).toMatch(/^Padel jeudi 24 déc\.? à 19 h, Padel Square\. Il manque 2 joueurs : https:\/\/x\/1$/);
    expect(gameMessage("2026-12-24T18:00:00Z", null, 1, "u")).toContain("Il manque 1 joueur ");
    expect(gameMessage("2026-12-24T18:00:00Z", null, 0, "u")).toContain("remplaçant");
  });
  test("score, du côté de celui qui envoie", () => {
    expect(scoreMessage(viewMatch(match(), "u:a")!, "u")).toBe("Camille et Inès ont battu Léa et Hugo : 6-4 3-6 10-7. Tu confirmes ? u");
    expect(scoreMessage(viewMatch(match(), "u:c")!, "u")).toContain("Léa et Hugo ont perdu contre Camille et Inès : 4-6 6-3 7-10");
  });
});
