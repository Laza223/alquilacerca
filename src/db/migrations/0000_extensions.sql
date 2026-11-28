-- Extensiones de la base, en el esquema `extensions` como hace Supabase.
CREATE SCHEMA IF NOT EXISTS extensions;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;--> statement-breakpoint
-- Punto geográfico en grados (WGS 84). Drizzle Kit no sabe escribir el tipo
-- `geography(Point, 4326)` en una columna, así que se usa este dominio.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'geo_point' AND typnamespace = 'public'::regnamespace) THEN
    CREATE DOMAIN public.geo_point AS extensions.geography(Point, 4326);
  END IF;
END
$$;
