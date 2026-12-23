import { NextResponse } from "next/server";

/**
 * Remplacé par /api/app/matches : un score ne compte que lorsqu'un adversaire l'a confirmé,
 * et c'est la base (déclencheur award_match_points) qui attribue les points, une seule fois.
 */
const gone = () => NextResponse.json({ error: "Cette page n'est plus à jour. Ferme puis rouvre PadelXP." }, { status: 410 });

export const GET = gone;
export const POST = gone;
