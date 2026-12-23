import type { ActionResult } from "@/lib/player/types";

export type Reply<T> = ({ ok: true } & T) | { ok: false; error: string; status: number };

/** Appel d'une route de l'app joueur. Ne lève jamais d'erreur : la réponse dit toujours quoi afficher. */
export async function api<T = object>(method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", path: string, body?: unknown): Promise<Reply<T>> {
  try {
    const res = await fetch(path, {
      method, cache: "no-store", credentials: "include",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as ActionResult<T> | null;
    if (res.ok && data?.ok) return data as { ok: true } & T;
    if (res.status === 401) return { ok: false, status: 401, error: "Reconnecte-toi pour continuer." };
    if (res.status === 429) return { ok: false, status: 429, error: "Trop de demandes d'un coup. Réessaie dans une minute." };
    const message = data && !data.ok && typeof data.error === "string" ? data.error : "Un problème est survenu. Réessaie dans un instant.";
    return { ok: false, status: res.status, error: message };
  } catch {
    return { ok: false, status: 0, error: "Pas de connexion. Vérifie ton réseau et réessaie." };
  }
}

/** Les liens partagés utilisent padelxp.eu : c'est l'adresse qui ouvre l'app chez ceux qui l'ont */
export function shareUrl(path: string): string {
  const { hostname, origin } = window.location;
  return (hostname === "padelxp.eu" || hostname.endsWith(".padelxp.eu") ? "https://padelxp.eu" : origin) + path;
}

export async function shareText(text: string): Promise<"shared" | "copied" | "cancelled"> {
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return "shared";
    } catch (error) {
      if ((error as Error).name === "AbortError") return "cancelled";
    }
  }
  await navigator.clipboard.writeText(text);
  return "copied";
}
