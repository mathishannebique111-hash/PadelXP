import { redirect } from "next/navigation";
import { Welcome } from "@/components/player/auth/Welcome";
import { playerFonts } from "@/components/player/fonts";
import { db } from "@/lib/player/server/context";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function PlayerOnboardingPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");

  const { data: row } = await db().from("profiles").select("has_completed_onboarding, is_admin, first_name, last_name").eq("id", data.user.id).maybeSingle();
  const profile = row as { has_completed_onboarding: boolean | null; is_admin: boolean | null; first_name: string | null; last_name: string | null } | null;
  if (profile?.is_admin) redirect("/admin/messages");
  if (profile?.has_completed_onboarding) redirect("/home");

  // Nom déjà connu (compte Google, ancienne inscription) : proposé, modifiable
  const [first = "", ...rest] = String(data.user.user_metadata?.full_name ?? data.user.user_metadata?.name ?? "").trim().split(/\s+/);
  return <Welcome fonts={playerFonts} first={profile?.first_name ?? first} last={profile?.last_name ?? rest.join(" ")} />;
}
