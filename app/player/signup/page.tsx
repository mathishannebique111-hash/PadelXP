import { redirect } from "next/navigation";
import { AuthScreen } from "@/components/player/auth/AuthScreen";
import { playerFonts } from "@/components/player/fonts";
import { currentUserId } from "@/lib/player/server/context";

export const dynamic = "force-dynamic";

export default async function PlayerSignupPage() {
  // /home envoie vers les deux questions de bienvenue tant qu'elles n'ont pas de réponse
  if (await currentUserId()) redirect("/home");
  return <AuthScreen mode="signup" fonts={playerFonts} />;
}
