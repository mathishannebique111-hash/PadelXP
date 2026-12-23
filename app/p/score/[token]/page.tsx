import type { Metadata } from "next";
import { playerFonts } from "@/components/player/fonts";
import { MissingPage } from "@/components/player/public/MissingPage";
import { ScorePage } from "@/components/player/public/ScorePage";
import { siteBase } from "@/components/player/public/site";
import { scoreFor } from "@/lib/player/rules";
import { currentUserId, db } from "@/lib/player/server/context";
import { matchByToken, teamNames } from "@/lib/player/server/matches";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const match = await matchByToken((await params).token).catch(() => null);
  if (!match) return { title: "PadelXP" };
  const title = `${scoreFor(match.score, 1).replace(/ {2}/g, " ")} : c'est bien ça ?`;
  const description = `${teamNames(match, 1)} contre ${teamNames(match, 2)}. Confirme en un geste, sans rien installer.`;
  return { metadataBase: await siteBase(), title, description, openGraph: { title, description, type: "website", locale: "fr_FR", siteName: "PadelXP" }, robots: { index: false } };
}

export default async function Page({ params }: Props) {
  const { token } = await params;
  const userId = await currentUserId().catch(() => null);
  const [match, profile] = await Promise.all([
    matchByToken(token),
    userId ? db().from("profiles").select("first_name").eq("id", userId).maybeSingle() : null,
  ]);
  if (!match) return <MissingPage fonts={playerFonts} text="Ce score a été corrigé ou supprimé. Demande le nouveau lien à celui qui l'a noté." />;
  const firstName = (profile?.data as { first_name: string | null } | null)?.first_name;
  return <ScorePage initial={match} token={token} me={userId && firstName ? { key: `u:${userId}`, firstName } : null} fonts={playerFonts} />;
}
