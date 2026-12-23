import { ogSize, preview } from "@/components/player/public/og";
import { fullDateLabel } from "@/lib/player/rules";
import { gameByToken } from "@/lib/player/server/games";

export const size = ogSize;
export const contentType = "image/png";
export const alt = "Un match de padel avec des places à prendre";

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const found = await gameByToken((await params).token, null).catch(() => null);
  const when = found ? fullDateLabel(found.game.startsAt) : "Match de padel";
  return preview({
    eyebrow: found ? `${found.game.creatorName} t'invite au padel` : "PadelXP",
    title: when.charAt(0).toUpperCase() + when.slice(1),
    text: "Prends ta place",
    scene: { open: true },
  });
}
