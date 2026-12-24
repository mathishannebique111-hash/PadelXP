import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { playerFonts } from "@/components/player/fonts";
import { PlayerApp } from "@/components/player/PlayerApp";
import { Unavailable } from "@/components/player/Unavailable";
import { extractSubdomain, getClubBranding, getContrastColor } from "@/lib/club-branding";
import { logger } from "@/lib/logger";
import { SHOW_CLUBS } from "@/lib/player/features";
import { targetFrom } from "@/lib/player/links";
import { db } from "@/lib/player/server/context";
import { loadSnapshot } from "@/lib/player/server/snapshot";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "PadelXP" };

export default async function HomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) redirect("/login");

  const { data: profile } = await db().from("profiles").select("has_completed_onboarding, is_admin").eq("id", user.id).maybeSingle();
  if (profile?.is_admin) redirect("/admin/messages");
  if (!profile?.has_completed_onboarding) redirect("/player/onboarding");

  const params = new URLSearchParams(Object.entries(await searchParams).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
  const { tab, sheet } = targetFrom(params);

  const head = await headers();
  const [branding, snapshot] = await Promise.all([
    getClubBranding(head.get("x-club-subdomain") || extractSubdomain(head.get("host") ?? "")),
    loadSnapshot(user.id).catch((error: Error) => {
      logger.error("[joueur] chargement de l'app", { error: error.message });
      return null;
    }),
  ]);
  if (!snapshot) return <Unavailable fonts={playerFonts} />;

  // Couleur du club, seulement si le texte blanc y reste lisible
  const court = SHOW_CLUBS && branding.id && getContrastColor(branding.primary_color) === "#ffffff" ? branding.primary_color : undefined;
  return <PlayerApp snapshot={snapshot} tab={tab} sheet={sheet} canBook={!!branding.enabled_features.reservations} fonts={playerFonts} court={court} />;
}
