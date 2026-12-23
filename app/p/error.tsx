"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { playerFonts } from "@/components/player/fonts";
import { Unavailable } from "@/components/player/Unavailable";

export default function PlayerError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return <Unavailable fonts={playerFonts} title="Un souci est survenu sur cet écran." />;
}
