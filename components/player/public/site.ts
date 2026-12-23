import { headers } from "next/headers";

/** Adresse du site pour les aperçus de liens : celle par laquelle la page a été demandée */
export async function siteBase(): Promise<URL> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "padelxp.eu";
  return new URL(`${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`);
}
