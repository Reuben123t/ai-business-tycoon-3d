-- AI Business Tycoon 3D — Supabase Postgres Schema
-- Idempotent migration script safe to run multiple times via scripts/setup-db.mjs

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_handle text NOT NULL DEFAULT 'Founder',
  business_type text NOT NULL CHECK (business_type IN ('software', 'finance', 'investments', 'bank', 'college', 'ai_lab', 'custom')),
  business_name text NOT NULL,
  custom_focus text NULL,
  cash numeric(18, 2) NOT NULL DEFAULT 1000.00,
  reputation int NOT NULL DEFAULT 50 CHECK (reputation >= 0 AND reputation <= 100),
  business_level int NOT NULL DEFAULT 1 CHECK (business_level >= 1),
  tick_count int NOT NULL DEFAULT 0 CHECK (tick_count >= 0),
  upgrades jsonb NOT NULL DEFAULT '{"talent":0,"infrastructure":0,"marketing":0,"automation":0}'::jsonb,
  portfolio jsonb NOT NULL DEFAULT '{}'::jsonb,
  market_prices jsonb NOT NULL DEFAULT '{}'::jsonb,
  automation_log jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.emails (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  sender text NOT NULL,
  recipient text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  direction text NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  category text NOT NULL DEFAULT 'opportunity' CHECK (category IN ('opportunity', 'client', 'crisis', 'market', 'operations', 'player')),
  status text NOT NULL DEFAULT 'unread' CHECK (status IN ('unread', 'read', 'acted', 'sent')),
  action_options jsonb NOT NULL DEFAULT '[]'::jsonb,
  chosen_action text NULL,
  ai_generated boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  acted_at timestamptz NULL
);

CREATE TABLE IF NOT EXISTS public.leaderboard (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NULL UNIQUE REFERENCES public.games(id) ON DELETE SET NULL,
  handle text NOT NULL,
  business_type text NOT NULL,
  business_name text NOT NULL,
  net_worth numeric(18, 2) NOT NULL,
  cash numeric(18, 2) NOT NULL,
  business_level int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_emails_game_created
  ON public.emails (game_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_leaderboard_rank
  ON public.leaderboard (net_worth DESC, business_level DESC, updated_at ASC);

ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'leaderboard'
      AND policyname = 'leaderboard_public_read'
  ) THEN
    CREATE POLICY leaderboard_public_read
      ON public.leaderboard
      FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;
END
$$;
