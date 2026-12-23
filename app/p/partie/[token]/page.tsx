import type { Metadata } from "next";
import { playerFonts } from "@/components/player/fonts";
import { GamePage } from "@/components/player/public/GamePage";
import { MissingPage } from "@/components/player/public/MissingPage";
import { siteBase } from "@/components/player/public/site";
import { fullDateLabel } from "@/lib/player/rules";
import { currentUserId, db } from "@/lib/player/server/context";
import { gameByToken } from "@/lib/player/server/games";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await gameByToken((await params).token, null).catch(() => null);
  if (!found) return { title: "PadelXP" };
  const title = `Padel ${fullDateLabel(found.game.startsAt)}`;
  const description = `${found.game.creatorName} t'invite${found.game.place ? ` à ${found.game.place}` : ""}. Prends ta place en un geste, sans rien installer.`;
  return { metadataBase: await siteBase(), title, description, openGraph: { title, description, type: "website", locale: "fr_FR", siteName: "PadelXP" }, robots: { index: false } };
}

export default async function Page({ params }: Props) {
  const { token } = await params;
  const userId = await currentUserId().catch(() => null);
  const [found, profile] = await Promise.all([
    gameByToken(token, userId),
    userId ? db().from("profiles").select("first_name").eq("id", userId).maybeSingle() : null,
  ]);
  if (!found) return <MissingPage fonts={playerFonts} text="Ce lien ne correspond à aucun match. Demande à ton ami de te le renvoyer." />;
  const closed = found.status === "cancelled" ? "cancelled" : found.status === "played" || found.past ? "past" : null;
  return <GamePage initial={found.game} closed={closed} account={(profile?.data as { first_name: string | null } | null)?.first_name ?? null} fonts={playerFonts} />;
}
