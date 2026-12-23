import { ogSize, preview } from "@/components/player/public/og";
import { scoreFor } from "@/lib/player/rules";
import { matchByToken } from "@/lib/player/server/matches";

export const size = ogSize;
export const contentType = "image/png";
export const alt = "Score d'un match de padel à confirmer";

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const match = await matchByToken((await params).token).catch(() => null);
  const author = match?.players.find((p) => p.key === `u:${match.createdBy}`);
  return preview({
    eyebrow: author ? `${author.firstName} a noté votre match` : "PadelXP",
    title: match ? scoreFor(match.score, 1) : "Match de padel",
    text: "C'est bien ça ?",
    scene: { players: [{ at: [2.7, 5.4], color: "#fff" }, { at: [7.3, 5.4], color: "#fff" }, { at: [2.7, 14.6], color: "#ff7452" }, { at: [7.3, 14.6], color: "#ff7452" }], ball: [5.4, 9] },
  });
}
