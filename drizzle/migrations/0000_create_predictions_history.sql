CREATE TABLE public.predictions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  event_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Deporte',
  pick TEXT NOT NULL,
  played_at TIMESTAMPTZ NOT NULL,
  outcome TEXT NOT NULL DEFAULT 'pending' CHECK (outcome IN ('pending', 'win', 'loss')),
  notes TEXT,
  source_url TEXT,
  ai_analysis TEXT,
  ai_sources JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.predictions TO authenticated;
GRANT ALL ON public.predictions TO service_role;

ALTER TABLE public.predictions ENABLE ROW LEVEL SECURITY;

CREATE INDEX predictions_user_played_at_idx ON public.predictions (user_id, played_at DESC);

CREATE POLICY "Users can read their own predictions"
ON public.predictions FOR SELECT TO authenticated
USING ((select auth.uid()) = user_id);

CREATE POLICY "Users can create their own predictions"
ON public.predictions FOR INSERT TO authenticated
WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users can update their own predictions"
ON public.predictions FOR UPDATE TO authenticated
USING ((select auth.uid()) = user_id)
WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users can delete their own predictions"
ON public.predictions FOR DELETE TO authenticated
USING ((select auth.uid()) = user_id);