import { headers } from "next/headers";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import DownloadClient from "./DownloadClient";

// Recompute on every request so each visit (= 1 QR scan) is counted.
export const dynamic = "force-dynamic";

const supabaseAdmin = createAdminClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

// Filtre les bots / aperçus de lien (WhatsApp, Telegram, crawlers...) pour que
// le compteur reflète des scans humains réels et pas des fetchs automatiques.
const BOT_UA =
  /bot|crawler|spider|crawling|preview|facebookexternalhit|slurp|bingpreview|whatsapp|telegram|discord|headless|monitor|uptime|curl|wget|python-requests|axios/i;

/**
 * L'affiche pointe vers /download sans paramètre. Les boutons « Installer l'app » de nos pages ajoutent
 * ?de=partie, ?de=score… : ils sont suivis à part et ne gonflent pas le compteur de scans du QR code.
 */
async function recordScan(from: string | undefined) {
  try {
    const h = await headers();
    const ua = h.get("user-agent") || "";
    if (!ua || BOT_UA.test(ua)) return;

    await supabaseAdmin.from("qr_scans").insert({
      source: from ? `lien-${from.replace(/[^a-z-]/g, "").slice(0, 20)}` : "download",
      user_agent: ua.slice(0, 500),
      referer: h.get("referer"),
    });
  } catch {
    // Le suivi ne doit jamais casser la page de téléchargement.
  }
}

export default async function DownloadPage({ searchParams }: { searchParams: Promise<{ de?: string | string[] }> }) {
  const { de } = await searchParams;
  await recordScan(typeof de === "string" ? de : undefined);
  return <DownloadClient />;
}
