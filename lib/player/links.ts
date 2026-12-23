/**
 * Adresses qui ouvrent un écran précis de l'app (notifications, liens partagés, anciennes pages).
 * Exemple : /home?onglet=classement, /home?partie=<id>, /home?ecran=premium
 */
export type Target =
  | { type: "match" | "game"; id: string }
  | { type: "player"; playerKey: string; name: string }
  | { type: "score" } | { type: "new-game" } | { type: "me" } | { type: "history" } | { type: "profile" } | { type: "help" } | { type: "coach" }
  | { type: "premium"; thanks?: boolean };
export type Tab = "matchs" | "classement" | "progresser";

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const SCREENS = new Map<string, Target>([
  ["score", { type: "score" }], ["partie", { type: "new-game" }], ["premium", { type: "premium" }], ["moi", { type: "me" }],
  ["matchs", { type: "history" }], ["profil", { type: "profile" }], ["aide", { type: "help" }], ["coach", { type: "coach" }],
]);

export function targetFrom(params: URLSearchParams): { tab: Tab; sheet: Target | null } {
  const wanted = params.get("onglet");
  const tab: Tab = wanted === "classement" || wanted === "progresser" ? wanted : "matchs";
  const id = (name: string) => {
    const value = params.get(name) ?? "";
    return UUID.test(value) ? value : null;
  };
  const [match, game, player] = [id("match"), id("partie"), id("joueur")];
  const sheet: Target | null = match ? { type: "match", id: match }
    : game ? { type: "game", id: game }
    : player ? { type: "player", playerKey: `u:${player}`, name: "Joueur" }
    : params.get("premium_success") === "true" ? { type: "premium", thanks: true }
    : SCREENS.get(params.get("ecran") ?? "") ?? null;
  return { tab, sheet };
}
