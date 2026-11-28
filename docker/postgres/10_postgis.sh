#!/bin/sh
# Reemplaza el script de la imagen postgis/postgis, que instala PostGIS en el
# esquema public. Acá la instalan las migraciones, en `extensions`, como en Supabase.
# No usa `exit`: si el archivo no es ejecutable, la imagen lo carga con `source`
# y un `exit` cortaría el arranque de la base.
:
