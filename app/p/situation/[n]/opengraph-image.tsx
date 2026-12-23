import { ogSize, preview } from "@/components/player/public/og";
import { sharedSituation } from "@/lib/player/training";

export const size = ogSize;
export const contentType = "image/png";
export const alt = "Une situation de padel : tu fais quoi ?";

export default async function Image({ params }: { params: Promise<{ n: string }> }) {
  const s = sharedSituation((await params).n);
  return preview({
    eyebrow: "La situation du jour",
    title: s?.title ?? "Padel",
    text: "Tu fais quoi ?",
    scene: s ? { players: [{ at: s.me, color: "#ddf247" }, { at: s.mate, color: "#fff" }, ...s.opponents.map((at) => ({ at, color: "#ff7452" }))], ball: s.ball } : { open: true },
  });
}
