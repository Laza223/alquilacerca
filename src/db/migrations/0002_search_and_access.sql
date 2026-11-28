-- Búsqueda de zonas por nombre, sin importar acentos ni mayúsculas.
-- `unaccent` no es inmutable, así que se envuelve para poder indexarla.
CREATE OR REPLACE FUNCTION public.f_unaccent(value text)
RETURNS text
LANGUAGE sql
IMMUTABLE PARALLEL SAFE STRICT
SET search_path = ''
AS $$
  SELECT extensions.unaccent('extensions.unaccent'::regdictionary, value)
$$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS localities_name_trgm_idx
  ON public.localities USING gin (public.f_unaccent(lower(name)) extensions.gin_trgm_ops);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS neighborhoods_name_trgm_idx
  ON public.neighborhoods USING gin (public.f_unaccent(lower(name)) extensions.gin_trgm_ops);--> statement-breakpoint

-- La base solo se usa desde el servidor de la aplicación.
-- Además de apagar la API pública en Supabase, se les quita todo acceso a sus roles.
-- Todas las tablas ya tienen RLS activado y ninguna política: aun con permisos, no verían filas.
DO $$
DECLARE
  api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', api_role);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', api_role);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM %I', api_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', api_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', api_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', api_role);
    END IF;
  END LOOP;
END
$$;
