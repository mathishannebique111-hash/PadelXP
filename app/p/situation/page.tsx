import { redirect } from "next/navigation";
import { parisDay } from "@/lib/player/rules";
import { dayNumber } from "@/lib/player/training";

export const dynamic = "force-dynamic";
/** Chaque jour a sa propre adresse : l'aperçu WhatsApp et la page montrent bien la même situation */
export default function Page() {
  redirect(`/p/situation/${dayNumber(parisDay())}`);
}
