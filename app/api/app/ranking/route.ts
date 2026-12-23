import { playerRoute } from "@/lib/player/server/context";
import { clubRanking } from "@/lib/player/server/details";
import { circleOf } from "@/lib/player/server/snapshot";
import { parisDay } from "@/lib/player/rules";

export const dynamic = "force-dynamic";
/** ?mois=-1 : la bande le mois dernier. Sans paramètre : le club. */
export const GET = playerRoute("classements", null, async ({ userId, req }) => {
  const shift = Number(new URL(req.url).searchParams.get("mois"));
  if (Number.isInteger(shift) && shift < 0 && shift >= -12) return { circle: await circleOf(userId, parisDay(), shift) };
  return clubRanking(userId);
});
