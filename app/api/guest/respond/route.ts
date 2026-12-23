import { NextResponse } from "next/server";

/** Remplacé par /api/public/scores/[token], qui vérifie que la réponse vient de la bonne équipe */
export const POST = () => NextResponse.json({ error: "Ce lien n'est plus valable. Demande à ton ami le nouveau lien du score." }, { status: 410 });
