import { playerRoute } from "@/lib/player/server/context";
import { loadSnapshot } from "@/lib/player/server/snapshot";

export const dynamic = "force-dynamic";
export const GET = playerRoute("snapshot", null, async ({ userId }) => ({ snapshot: await loadSnapshot(userId) }));
