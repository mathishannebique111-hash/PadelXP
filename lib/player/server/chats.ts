/** Conversations du joueur : le coach et l'aide PadelXP */
import { getCoachName } from "@/lib/coach/coach-names";
import { COACH_DAILY_LIMIT } from "@/lib/coach/limits";
import { check, db, must, PlayerError } from "./context";
import { playerIsPremium } from "./premium";

export type ChatLine = { id: string; mine: boolean; text: string };

export async function coachThread(userId: string): Promise<{ name: string; conversationId: string | null; messages: ChatLine[]; remaining: number | null }> {
  const [last, premium, used] = await Promise.all([
    db().from("coach_conversations").select("id").eq("user_id", userId).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    playerIsPremium(userId),
    db().rpc("get_coach_usage", { p_user_id: userId }),
  ]);
  const conversationId = (last.data as { id: string } | null)?.id ?? null;
  const rows = conversationId
    ? await db().from("coach_messages").select("id, role, content").eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(40)
    : null;
  return {
    name: getCoachName(userId),
    conversationId,
    messages: ((rows?.data ?? []) as { id: string; role: string; content: string }[]).reverse().map((m) => ({ id: m.id, mine: m.role === "user", text: m.content })),
    remaining: premium ? null : Math.max(0, COACH_DAILY_LIMIT - Number(used.data ?? 0)),
  };
}

async function supportConversation(userId: string): Promise<string | null> {
  const { data } = await db().from("conversations").select("id").eq("user_id", userId).maybeSingle();
  return (data as { id: string } | null)?.id ?? null;
}

export async function supportThread(userId: string): Promise<{ messages: ChatLine[] }> {
  const id = await supportConversation(userId);
  if (!id) return { messages: [] };
  const rows = must(
    await db().from("messages").select("id, content, is_admin").eq("conversation_id", id).order("created_at", { ascending: false }).limit(100),
    "messages",
  ) as { id: string; content: string; is_admin: boolean }[];
  await db().from("conversations").update({ is_read_by_user: true }).eq("id", id);
  return { messages: rows.reverse().map((m) => ({ id: m.id, mine: !m.is_admin, text: m.content })) };
}

export async function writeSupport(userId: string, text: string): Promise<{ message: ChatLine }> {
  const content = text.trim();
  if (!content) throw new PlayerError("Écris ton message.");
  let id = await supportConversation(userId);
  if (!id) {
    const { data } = await db().from("profiles").select("club_id").eq("id", userId).maybeSingle();
    const club = (data as { club_id: string | null } | null)?.club_id ?? "00000000-0000-0000-0000-000000000000";
    const created = await db().from("conversations").insert({ user_id: userId, club_id: club, status: "open" }).select("id").maybeSingle();
    id = (created.data as { id: string } | null)?.id ?? (await supportConversation(userId));
    if (!id) check(created, "ouverture de la conversation");
  }
  const row = must(await db().from("messages").insert({ conversation_id: id, sender_id: userId, content, type: "text", is_admin: false }).select("id").single(), "envoi du message") as { id: string };
  return { message: { id: row.id, mine: true, text: content } };
}
