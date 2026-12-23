import { redirect } from "next/navigation";
import { AuthScreen } from "@/components/player/auth/AuthScreen";
import { playerFonts } from "@/components/player/fonts";
import { currentUserId } from "@/lib/player/server/context";

export const dynamic = "force-dynamic";

/** Connexion des joueurs (les clubs passent par /clubs/login) */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ "password-reset"?: string }> }) {
  // /home choisit la bonne suite : questions de bienvenue, app ou administration
  if (await currentUserId()) redirect("/home");
  const reset = (await searchParams)["password-reset"] === "success";
  return <AuthScreen mode="login" fonts={playerFonts} notice={reset ? "Ton mot de passe est changé. Connecte-toi." : undefined} />;
}
