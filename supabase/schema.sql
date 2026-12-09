-- Run this once in your Supabase Dashboard -> SQL Editor -> New Query

CREATE TABLE IF NOT EXISTS public.portal_state (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  updated_at BIGINT NOT NULL DEFAULT 0,
  updated_at_iso TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.portal_state ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.portal_state TO anon, authenticated;

DROP POLICY IF EXISTS "Allow portal read" ON public.portal_state;
CREATE POLICY "Allow portal read"
  ON public.portal_state FOR SELECT
  TO anon, authenticated
  USING (id = 'main');

DROP POLICY IF EXISTS "Allow portal insert" ON public.portal_state;
CREATE POLICY "Allow portal insert"
  ON public.portal_state FOR INSERT
  TO anon, authenticated
  WITH CHECK (id = 'main');

DROP POLICY IF EXISTS "Allow portal update" ON public.portal_state;
CREATE POLICY "Allow portal update"
  ON public.portal_state FOR UPDATE
  TO anon, authenticated
  USING (id = 'main')
  WITH CHECK (id = 'main');

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'portal_state'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.portal_state;
  END IF;
END
$$;
