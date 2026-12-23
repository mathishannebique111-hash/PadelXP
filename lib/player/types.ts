/**
 * Types partagés par la nouvelle app joueur (serveur et écrans).
 * Un joueur est identifié par « u:<id> » (inscrit) ou « g:<id> » (pas encore inscrit).
 */

export type PlayerIdentity = {
  key: string;
  firstName: string;
  lastName: string;
  avatar: string | null;
  level: number | null;
};

export type MatchPlayer = PlayerIdentity & {
  team: 1 | 2;
  delta: number | null;
  levelAfter: number | null;
  /** true : a confirmé, false : a contesté, null : n'a pas répondu */
  answer: boolean | null;
};

export type MatchCard = {
  id: string;
  playedAt: string;
  status: "pending" | "confirmed" | "rejected";
  /** Score vu de l'équipe 1, par exemple « 6-4 / 3-6 / 10-7 » */
  score: string | null;
  winner: 1 | 2 | null;
  token: string | null;
  createdBy: string | null;
  players: MatchPlayer[];
};

export type GamePlayer = {
  id: string;
  key: string | null;
  name: string;
  avatar: string | null;
  level: number | null;
  isMe: boolean;
  registered: boolean;
};

export type GameCard = {
  id: string;
  token: string;
  startsAt: string;
  place: string | null;
  isCreator: boolean;
  creatorName: string;
  players: GamePlayer[];
  /** Au-delà de 4 inscrits : le premier remplaçant prend la place de celui qui se retire */
  substitutes: GamePlayer[];
};

export type CircleRow = PlayerIdentity & { wins: number; losses: number; points: number };

export type TrainingAnswer = { day: string; situationId: string; choice: number; correct: boolean; isDaily: boolean };

export type CircleAnswer = { key: string; firstName: string; avatar: string | null; correct: boolean };

export type Snapshot = {
  me: {
    id: string;
    key: string;
    firstName: string;
    lastName: string;
    avatar: string | null;
    level: number | null;
    matchCount: number;
    clubId: string | null;
    clubName: string | null;
    side: "left" | "right" | "indifferent" | null;
    premium: boolean;
    premiumUntil: string | null;
    premiumSource: "trial" | "subscription" | "gift" | null;
    /** Matchs confirmés restants avant l'essai offert, ou null s'il a déjà servi */
    trialIn: number | null;
    /** Code à donner à un ami : 15 jours de Premium pour chacun */
    referralCode: string | null;
  };
  games: GameCard[];
  matches: MatchCard[];
  circle: CircleRow[];
  training: { answers: TrainingAnswer[]; circleToday: CircleAnswer[] };
  /** Jour courant à Paris, « 2026-12-24 » */
  today: string;
};

export type ActionResult<T = unknown> = ({ ok: true } & T) | { ok: false; error: string };
