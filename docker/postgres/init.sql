-- Imita lo que trae un proyecto nuevo de Supabase, para que las migraciones
-- se comporten igual en local y en producción.

-- Esquema donde Supabase instala las extensiones.
create schema if not exists extensions;

-- Roles de la API pública de Supabase. En local no inician sesión: existen
-- para poder probar que no tienen acceso a ninguna tabla.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
end
$$;

grant usage on schema public to anon, authenticated;

-- Mismo search_path que usa Supabase.
alter database alquilacerca set search_path = "$user", public, extensions;

-- Base aparte para las pruebas automáticas.
create database alquilacerca_test;
\connect alquilacerca_test
create schema if not exists extensions;
grant usage on schema public to anon, authenticated;
alter database alquilacerca_test set search_path = "$user", public, extensions;
