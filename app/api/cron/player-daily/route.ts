import { NextResponse } from "next/server";
import { isCronAllowed } from "@/lib/cron-auth";
import { logger } from "@/lib/logger";
import { runDaily } from "@/lib/player/server/daily";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  if (!isCronAllowed(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json({ ok: true, ...(await runDaily()) });
  } catch (error) {
    logger.error("[cron/player-daily]", { error: (error as Error).message });
    return NextResponse.json({ error: "Erreur interne" }, { status: 500 });
  }
}
