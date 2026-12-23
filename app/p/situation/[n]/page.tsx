import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { playerFonts } from "@/components/player/fonts";
import { siteBase } from "@/components/player/public/site";
import { SituationPage } from "@/components/player/public/SituationPage";
import { currentUserId } from "@/lib/player/server/context";
import { sharedSituation } from "@/lib/player/training";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ n: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const situation = sharedSituation((await params).n);
  if (!situation) return { title: "PadelXP" };
  const title = `${situation.title} : tu fais quoi ?`;
  return { metadataBase: await siteBase(), title, description: situation.text, openGraph: { title, description: situation.text, type: "website", locale: "fr_FR", siteName: "PadelXP" } };
}

export default async function Page({ params }: Props) {
  const { n } = await params;
  const situation = sharedSituation(n);
  if (!situation) redirect("/p/situation");
  const userId = await currentUserId().catch(() => null);
  return <SituationPage situation={situation} number={Number(n)} account={!!userId} fonts={playerFonts} />;
}
