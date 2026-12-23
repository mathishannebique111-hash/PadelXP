-- ============================================================
-- Refonte joueur : organiser, noter, progresser
-- ============================================================
-- À exécuter AVANT de mettre en ligne la nouvelle version du site.
-- Le script peut être relancé sans danger : il ne supprime aucune donnée.
--
--  1. Parties à venir (games, game_players)
--  2. Score confirmé par lien (matches.share_token, created_by)
--  3. Points attribués une seule fois, à la confirmation
--  4. Historique et classement de la bande en un seul appel
--  5. Situation du jour (training_answers)
--  6. Carnet d'adversaires (opponent_notes)
--  7. Achats Premium et essai de 14 jours
--  8. Sécurité : un joueur ne peut plus modifier ses points ni son Premium
--
-- Toutes les nouvelles tables ont la RLS active et aucune policy :
-- seul le serveur (service role) y accède.

BEGIN;

-- ============================================================
-- 1. PARTIES À VENIR
-- ============================================================
CREATE TABLE IF NOT EXISTS public.games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT NOT NULL UNIQUE,                 -- partie secrète du lien partagé
  creator_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  starts_at TIMESTAMPTZ NOT NULL,
  place TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'cancelled', 'played')),
  match_id UUID REFERENCES public.matches(id) ON DELETE SET NULL,
  invited UUID[] NOT NULL DEFAULT '{}',       -- joueurs inscrits prévenus par le créateur
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_games_invited ON public.games USING GIN (invited);
CREATE INDEX IF NOT EXISTS idx_games_creator ON public.games(creator_id, starts_at DESC);
CREATE INDEX IF NOT EXISTS idx_games_starts_at ON public.games(starts_at) WHERE status = 'open';

-- Les 4 premiers inscrits jouent, les suivants sont remplaçants :
-- quand quelqu'un se retire, le premier remplaçant prend sa place.
CREATE TABLE IF NOT EXISTS public.game_players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  guest_name TEXT,
  secret TEXT,                                -- permet à un invité de se retirer depuis son téléphone
  joined_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK (user_id IS NOT NULL OR guest_name IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_game_players_user ON public.game_players(game_id, user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_game_players_guest ON public.game_players(game_id, lower(guest_name)) WHERE guest_name IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_game_players_by_user ON public.game_players(user_id) WHERE user_id IS NOT NULL;

ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_players ENABLE ROW LEVEL SECURITY;

-- Le verrou sur la partie évite que deux personnes prennent la même dernière place.
CREATE OR REPLACE FUNCTION public.join_game(p_token TEXT, p_user UUID, p_name TEXT, p_secret TEXT)
RETURNS TABLE (game_id UUID, player_id UUID, spot INTEGER)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  g public.games%ROWTYPE;
  v_player UUID;
BEGIN
  SELECT * INTO g FROM public.games WHERE token = p_token FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'GAME_NOT_FOUND'; END IF;
  IF g.status <> 'open' OR g.starts_at < now() - interval '2 hours' THEN RAISE EXCEPTION 'GAME_CLOSED'; END IF;

  IF p_user IS NOT NULL THEN
    SELECT gp.id INTO v_player FROM public.game_players gp WHERE gp.game_id = g.id AND gp.user_id = p_user;
  ELSE
    IF EXISTS (SELECT 1 FROM public.game_players gp WHERE gp.game_id = g.id AND lower(gp.guest_name) = lower(p_name)) THEN
      RAISE EXCEPTION 'NAME_TAKEN';
    END IF;
  END IF;

  IF v_player IS NULL THEN
    IF (SELECT count(*) FROM public.game_players gp WHERE gp.game_id = g.id) >= 8 THEN RAISE EXCEPTION 'GAME_FULL'; END IF;
    INSERT INTO public.game_players (game_id, user_id, guest_name, secret)
    VALUES (g.id, p_user, CASE WHEN p_user IS NULL THEN p_name END, p_secret)
    RETURNING id INTO v_player;
  END IF;

  RETURN QUERY
    SELECT g.id, v_player, r.n::INTEGER
    FROM (SELECT gp.id, row_number() OVER (ORDER BY gp.joined_at, gp.id) AS n
          FROM public.game_players gp WHERE gp.game_id = g.id) r
    WHERE r.id = v_player;
END $$;

-- ============================================================
-- 2. SCORE CONFIRMÉ PAR LIEN
-- ============================================================
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS share_token TEXT;
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS created_by UUID;
CREATE UNIQUE INDEX IF NOT EXISTS idx_matches_share_token ON public.matches(share_token) WHERE share_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_match_participants_user ON public.match_participants(user_id);
CREATE INDEX IF NOT EXISTS idx_match_participants_guest ON public.match_participants(guest_player_id) WHERE guest_player_id IS NOT NULL;

-- Enregistrer ou confirmer un match passe désormais toujours par le serveur, qui vérifie qui fait quoi.
-- Avant, n'importe quel joueur connecté pouvait modifier un match ou confirmer à la place d'un autre.
-- La lecture n'est pas touchée ; le serveur (service_role) n'est pas concerné par ces règles.
ALTER TABLE public.match_confirmations ENABLE ROW LEVEL SECURITY;
DO $$
DECLARE p RECORD;
BEGIN
  FOR p IN SELECT policyname, tablename FROM pg_policies
           WHERE schemaname = 'public' AND tablename IN ('match_confirmations', 'matches', 'match_participants')
             AND cmd IN ('INSERT', 'UPDATE', 'DELETE')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, p.tablename);
  END LOOP;
END $$;
REVOKE INSERT, UPDATE, DELETE ON public.matches, public.match_participants, public.match_confirmations FROM anon, authenticated;

-- ============================================================
-- 3. POINTS : UNE SEULE FOIS, À LA CONFIRMATION
-- ============================================================
-- 10 points par victoire, 3 par défaite, comme avant. La colonne garde la trace : même si un match
-- repasse en attente puis est confirmé à nouveau, ses points ne sont jamais redonnés.
-- Les matchs déjà en base ont reçu les leurs, sauf ceux encore en attente.
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS points_awarded BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.matches ALTER COLUMN points_awarded SET DEFAULT FALSE;
UPDATE public.matches SET points_awarded = FALSE WHERE status = 'pending' AND points_awarded;

-- Même garantie pour les points de ligue des clubs.
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS league_counted BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.matches ALTER COLUMN league_counted SET DEFAULT FALSE;

CREATE OR REPLACE FUNCTION public.award_match_points()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'confirmed' AND NOT NEW.points_awarded AND NEW.winner_team_id IS NOT NULL THEN
    UPDATE public.profiles p
    SET global_points = COALESCE(p.global_points, 0)
                      + CASE WHEN (mp.team = 1) = (NEW.winner_team_id = NEW.team1_id) THEN 10 ELSE 3 END
    FROM public.match_participants mp
    WHERE mp.match_id = NEW.id AND mp.player_type = 'user' AND p.id = mp.user_id;

    UPDATE public.user_clubs uc
    SET club_points = COALESCE(uc.club_points, 0)
                    + CASE WHEN (mp.team = 1) = (NEW.winner_team_id = NEW.team1_id) THEN 10 ELSE 3 END
    FROM public.match_participants mp
    JOIN public.profiles p ON p.id = mp.user_id
    WHERE mp.match_id = NEW.id AND mp.player_type = 'user'
      AND uc.user_id = mp.user_id AND uc.club_id = p.club_id;

    NEW.points_awarded := TRUE;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trigger_award_match_points ON public.matches;
CREATE TRIGGER trigger_award_match_points
  BEFORE UPDATE OF status ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.award_match_points();

-- ============================================================
-- 4. HISTORIQUE ET CLASSEMENT DE LA BANDE
-- ============================================================
-- Un joueur est identifié par 'u:<id>' (inscrit) ou 'g:<id>' (pas encore inscrit).
CREATE OR REPLACE FUNCTION public.match_card(p_match UUID)
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'id', m.id,
    'playedAt', m.played_at,
    'status', m.status,
    'score', m.score_details,
    'winner', CASE WHEN m.winner_team_id = m.team1_id THEN 1 WHEN m.winner_team_id = m.team2_id THEN 2 END,
    'token', m.share_token,
    'createdBy', m.created_by,
    'players', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'key', CASE WHEN mp.player_type = 'user' THEN 'u:' || mp.user_id ELSE 'g:' || mp.guest_player_id END,
        'firstName', COALESCE(NULLIF(p.first_name, ''), NULLIF(split_part(p.display_name, ' ', 1), ''), g.first_name, 'Joueur'),
        'lastName', COALESCE(p.last_name, g.last_name, ''),
        'avatar', p.avatar_url,
        'level', p.niveau_padel,
        'team', mp.team,
        'delta', mp.level_change,
        'levelAfter', mp.level_after,
        'answer', mc.confirmed
      ) ORDER BY mp.team, mp.player_type DESC, mp.user_id)
      FROM public.match_participants mp
      LEFT JOIN public.profiles p ON mp.player_type = 'user' AND p.id = mp.user_id
      LEFT JOIN public.guest_players g ON mp.player_type = 'guest' AND g.id = mp.guest_player_id
      LEFT JOIN public.match_confirmations mc ON mc.match_id = m.id
        AND ((mp.player_type = 'user' AND mc.user_id = mp.user_id)
          OR (mp.player_type = 'guest' AND mc.guest_player_id = mp.guest_player_id))
      WHERE mp.match_id = m.id
    ), '[]'::jsonb)
  )
  FROM public.matches m WHERE m.id = p_match
$$;

CREATE OR REPLACE FUNCTION public.player_matches(p_user UUID, p_limit INTEGER DEFAULT 20)
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(jsonb_agg(public.match_card(t.id) ORDER BY t.played_at DESC, t.id), '[]'::jsonb)
  FROM (
    SELECT m.id, m.played_at
    FROM public.match_participants mp JOIN public.matches m ON m.id = mp.match_id
    WHERE mp.user_id = p_user AND mp.player_type = 'user'
    ORDER BY m.played_at DESC, m.id
    LIMIT p_limit
  ) t
$$;

-- La bande = les joueurs croisés dans les 6 derniers mois.
-- Un match compte s'il est confirmé et si au moins 3 de ses joueurs font partie de la bande :
-- les parties entre amis comptent donc aussi quand on n'y était pas.
CREATE OR REPLACE FUNCTION public.circle_ranking(p_user UUID, p_from TIMESTAMPTZ, p_to TIMESTAMPTZ)
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH ident AS (
    SELECT mp.match_id, mp.team,
           CASE WHEN mp.player_type = 'user' THEN 'u:' || mp.user_id ELSE 'g:' || mp.guest_player_id END AS k,
           CASE WHEN mp.player_type = 'user' THEN mp.user_id END AS uid,
           mp.guest_player_id AS gid
    FROM public.match_participants mp
  ), circle AS (
    SELECT DISTINCT i.k, i.uid, i.gid
    FROM public.match_participants me
    JOIN public.matches m ON m.id = me.match_id
    JOIN ident i ON i.match_id = me.match_id
    LEFT JOIN public.guest_players g ON g.id = i.gid
    WHERE me.user_id = p_user AND me.player_type = 'user'
      AND m.status <> 'rejected' AND m.played_at > now() - interval '6 months'
      AND i.k IS NOT NULL
      AND NOT COALESCE(g.first_name = 'Joueur' AND g.last_name ILIKE 'anonyme%', FALSE)
    UNION
    SELECT 'u:' || p_user, p_user, NULL::UUID
  ), counted AS (
    SELECT m.id, (m.winner_team_id = m.team1_id) AS team1_won
    FROM public.matches m
    WHERE m.status = 'confirmed' AND m.winner_team_id IS NOT NULL
      AND m.played_at >= p_from AND m.played_at < p_to
      AND m.id IN (SELECT i.match_id FROM ident i JOIN circle c ON c.k = i.k GROUP BY i.match_id HAVING count(*) >= 3)
  ), stats AS (
    SELECT c.k,
           count(*) FILTER (WHERE (i.team = 1) = x.team1_won) AS wins,
           count(*) FILTER (WHERE (i.team = 1) <> x.team1_won) AS losses
    FROM circle c JOIN ident i ON i.k = c.k JOIN counted x ON x.id = i.match_id
    GROUP BY c.k
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'key', c.k,
           'firstName', COALESCE(NULLIF(p.first_name, ''), NULLIF(split_part(p.display_name, ' ', 1), ''), g.first_name, 'Joueur'),
           'lastName', COALESCE(p.last_name, g.last_name, ''),
           'avatar', p.avatar_url,
           'level', p.niveau_padel,
           'wins', COALESCE(s.wins, 0),
           'losses', COALESCE(s.losses, 0),
           'points', COALESCE(s.wins, 0) * 10 + COALESCE(s.losses, 0) * 3
         ) ORDER BY COALESCE(s.wins, 0) * 10 + COALESCE(s.losses, 0) * 3 DESC, COALESCE(s.wins, 0) DESC, p.niveau_padel DESC NULLS LAST, c.k), '[]'::jsonb)
  FROM circle c
  LEFT JOIN stats s ON s.k = c.k
  LEFT JOIN public.profiles p ON p.id = c.uid
  LEFT JOIN public.guest_players g ON g.id = c.gid
$$;

-- Supprimer son compte doit rester possible après avoir récupéré ses matchs.
DO $$
DECLARE c TEXT;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
           WHERE conrelid = 'public.guest_players'::regclass AND contype = 'f'
             AND conkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = 'public.guest_players'::regclass AND attname = 'converted_to_user_id')]
  LOOP
    EXECUTE format('ALTER TABLE public.guest_players DROP CONSTRAINT %I', c);
  END LOOP;
  ALTER TABLE public.guest_players ADD CONSTRAINT guest_players_converted_to_user_id_fkey
    FOREIGN KEY (converted_to_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
END $$;

-- Un ami invité par son prénom crée son compte : ses matchs, ses points et sa place le suivent.
CREATE OR REPLACE FUNCTION public.claim_guest(p_guest UUID, p_user UUID)
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  moved UUID[];
BEGIN
  PERFORM 1 FROM public.guest_players WHERE id = p_guest AND converted_to_user_id IS NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN 0; END IF;

  -- On laisse de côté les matchs où le joueur figure déjà avec son compte
  SELECT array_agg(mp.match_id) INTO moved
  FROM public.match_participants mp
  WHERE mp.guest_player_id = p_guest
    AND NOT EXISTS (SELECT 1 FROM public.match_participants x WHERE x.match_id = mp.match_id AND x.user_id = p_user);
  IF moved IS NULL THEN RETURN 0; END IF;

  UPDATE public.match_participants SET player_type = 'user', user_id = p_user, guest_player_id = NULL
  WHERE guest_player_id = p_guest AND match_id = ANY (moved);

  -- Le déclencheur de confirmation ignore les matchs déjà validés : rien n'est compté deux fois
  UPDATE public.match_confirmations SET user_id = p_user, guest_player_id = NULL
  WHERE guest_player_id = p_guest AND match_id = ANY (moved);

  UPDATE public.profiles p
  SET matchs_joues = COALESCE(p.matchs_joues, 0) + t.n, global_points = COALESCE(p.global_points, 0) + t.pts
  FROM (
    SELECT count(*) AS n, COALESCE(sum(CASE WHEN (mp.team = 1) = (m.winner_team_id = m.team1_id) THEN 10 ELSE 3 END), 0) AS pts
    FROM public.match_participants mp JOIN public.matches m ON m.id = mp.match_id
    WHERE mp.user_id = p_user AND mp.match_id = ANY (moved) AND m.status = 'confirmed'
  ) t
  WHERE p.id = p_user;

  UPDATE public.guest_players SET converted_to_user_id = p_user WHERE id = p_guest;
  RETURN array_length(moved, 1);
END $$;

-- ============================================================
-- 5. SITUATION DU JOUR
-- ============================================================
CREATE TABLE IF NOT EXISTS public.training_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  day DATE NOT NULL,                          -- jour en heure de Paris
  situation_id TEXT NOT NULL,
  choice SMALLINT NOT NULL,
  correct BOOLEAN NOT NULL,
  is_daily BOOLEAN NOT NULL,                  -- la situation du jour, ou un entraînement libre
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_training_one_daily ON public.training_answers(user_id, day) WHERE is_daily;
CREATE INDEX IF NOT EXISTS idx_training_user ON public.training_answers(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_training_day ON public.training_answers(day) WHERE is_daily;
ALTER TABLE public.training_answers ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- 6. CARNET D'ADVERSAIRES (privé)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.opponent_notes (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  player_key TEXT NOT NULL,
  tags TEXT[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, player_key)
);
ALTER TABLE public.opponent_notes ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- 7. PREMIUM : ACHATS ET ESSAI
-- ============================================================
-- Garder le reçu permet de vérifier chaque jour si l'abonnement a été renouvelé.
CREATE TABLE IF NOT EXISTS public.premium_purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('apple', 'android')),
  original_id TEXT NOT NULL,                  -- identifiant stable de l'abonnement dans le store
  receipt TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (platform, original_id)              -- un achat ne peut servir qu'à un seul compte
);
CREATE INDEX IF NOT EXISTS idx_premium_purchases_user ON public.premium_purchases(user_id);
CREATE INDEX IF NOT EXISTS idx_premium_purchases_expiry ON public.premium_purchases(expires_at);
ALTER TABLE public.premium_purchases ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS premium_trial_at TIMESTAMPTZ;

-- ============================================================
-- 8. SÉCURITÉ
-- ============================================================
-- Ces fonctions étaient appelables par tout joueur connecté : on pouvait s'ajouter des points.
DO $$
DECLARE f TEXT;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'increment_global_points(uuid, integer)', 'increment_club_points(uuid, uuid, integer)',
    'join_game(text, uuid, text, text)', 'claim_guest(uuid, uuid)', 'match_card(uuid)', 'player_matches(uuid, integer)',
    'circle_ranking(uuid, timestamptz, timestamptz)'
  ] LOOP
    IF to_regprocedure('public.' || f) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
      EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', f);
    END IF;
  END LOOP;
END $$;

-- Un joueur peut modifier son profil, mais pas son Premium, ses points, son niveau ni ses droits.
-- La liste est comparée aux colonnes réellement présentes : une colonne absente est ignorée.
CREATE OR REPLACE FUNCTION public.protect_profile_columns()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  guarded CONSTANT TEXT[] := ARRAY['is_admin', 'is_premium', 'premium_since', 'premium_until', 'premium_trial_at',
    'payment_method', 'points', 'global_points', 'niveau_padel', 'matchs_joues', 'referral_count'];
  patch JSONB;
BEGIN
  -- Seules les écritures directes depuis l'app sont filtrées ; le serveur et les déclencheurs passent.
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;

  IF TG_OP = 'UPDATE' THEN
    SELECT jsonb_object_agg(key, value) INTO patch FROM jsonb_each(to_jsonb(OLD)) WHERE key = ANY (guarded);
  ELSE
    SELECT jsonb_object_agg(key, CASE jsonb_typeof(value) WHEN 'boolean' THEN 'false'::jsonb WHEN 'number' THEN '0'::jsonb ELSE 'null'::jsonb END)
      INTO patch FROM jsonb_each(to_jsonb(NEW)) WHERE key = ANY (guarded) AND key <> 'niveau_padel';
    patch := COALESCE(patch, '{}'::jsonb) || CASE WHEN to_jsonb(NEW) ? 'niveau_padel' THEN '{"niveau_padel": null}'::jsonb ELSE '{}'::jsonb END;
  END IF;

  IF patch IS NOT NULL THEN NEW := jsonb_populate_record(NEW, patch); END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trigger_protect_profile_columns ON public.profiles;
CREATE TRIGGER trigger_protect_profile_columns
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_columns();

COMMIT;

-- Rend les nouvelles tables visibles tout de suite par l'API
NOTIFY pgrst, 'reload schema';
