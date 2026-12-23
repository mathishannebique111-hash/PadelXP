/**
 * Accès serveur de l'app joueur : session, base de données et format commun des routes.
 */
import { createClient as createAdminClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "../types";

let admin: SupabaseClient | null = null;

/** Client « service role » : chaque fonction vérifie elle-même les droits du joueur avant de l'utiliser */
export function db(): SupabaseClient {
  admin ??= createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return admin;
}

export async function currentUserId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

/** Erreur à montrer telle quelle au joueur */
export class PlayerError extends Error {}

export function must<T>(result: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (result.error || result.data === null || result.data === undefined) {
    throw new Error(`${what} : ${result.error?.message ?? "aucune donnée"}`);
  }
  return result.data as NonNullable<T>;
}

export function check(result: { error: { message: string } | null }, what: string): void {
  if (result.error) throw new Error(`${what} : ${result.error.message}`);
}

type Handler<I, P> = (args: { userId: string; input: I; params: P; req: Request }) => Promise<object | void>;

function respond(body: ActionResult<object>, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function run<I, P>(name: string, req: Request, schema: z.ZodType<I> | null, ctx: { params: Promise<P> }, userId: string | null, handler: (args: { userId: string | null; input: I; params: P; req: Request }) => Promise<object | void>) {
  try {
    let input = undefined as I;
    if (schema) {
      const parsed = schema.safeParse(await req.json().catch(() => null));
      if (!parsed.success) return respond({ ok: false, error: parsed.error.issues[0]?.message ?? "Données invalides." }, 400);
      input = parsed.data;
    }
    const result = await handler({ userId, input, params: await ctx.params, req });
    return respond({ ok: true, ...(result ?? {}) });
  } catch (error) {
    if (error instanceof PlayerError) return respond({ ok: false, error: error.message }, 400);
    logger.error(`[joueur] ${name}`, { error: (error as Error).message });
    return respond({ ok: false, error: "Un problème est survenu. Réessaie dans un instant." }, 500);
  }
}

/** Route réservée aux joueurs connectés */
export function playerRoute<I = undefined, P = Record<string, string>>(name: string, schema: z.ZodType<I> | null, handler: Handler<I, P>) {
  return async (req: Request, ctx: { params: Promise<P> }) => {
    const userId = await currentUserId();
    if (!userId) return respond({ ok: false, error: "Reconnecte-toi pour continuer." }, 401);
    return run(name, req, schema, ctx, userId, (args) => handler({ ...args, userId }));
  };
}

/** Route ouverte à tous : le lien partagé fait office d'autorisation, la session est facultative */
export function publicRoute<I = undefined, P = Record<string, string>>(name: string, schema: z.ZodType<I> | null, handler: (args: { userId: string | null; input: I; params: P; req: Request }) => Promise<object | void>) {
  return async (req: Request, ctx: { params: Promise<P> }) => run(name, req, schema, ctx, await currentUserId().catch(() => null), handler);
}
