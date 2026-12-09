-- Run this once in your Supabase Dashboard -> SQL Editor -> New Query

CREATE TABLE IF NOT EXISTS public.portal_state (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  updated_at BIGINT NOT NULL DEFAULT 0,
  updated_at_iso TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.portal_state TO anon, authenticated, service_role;

ALTER TABLE public.portal_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow portal read" ON public.portal_state;
DROP POLICY IF EXISTS "Allow portal insert" ON public.portal_state;
DROP POLICY IF EXISTS "Allow portal update" ON public.portal_state;
DROP POLICY IF EXISTS "Allow all portal access" ON public.portal_state;

CREATE POLICY "Allow all portal access"
  ON public.portal_state
  FOR ALL
  TO anon, authenticated, service_role
  USING (true)
  WITH CHECK (true);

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

NOTIFY pgrst, 'reload schema';
