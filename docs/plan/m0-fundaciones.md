# M0 · Fundaciones

## Objetivo

Dejar el proyecto armado, desplegado y con login, para que los milestones siguientes solo agreguen funciones. Al terminar, el sitio está en internet con la marca, el login y nada más.

## Depende de

Nada. Lazar tiene que tener creadas las cuentas de Vercel, Supabase, Cloudflare (con el dominio), Resend y Google Cloud, y definir qué email será admin.

## Alcance

- Proyecto Next.js con las herramientas de calidad y el despliegue automático.
- Base de datos con las tablas de geografía, perfiles y operación.
- Login con Google y con código por email.
- Sistema de diseño, logo en vector y estructura visual del sitio.
- Utilidades compartidas: teléfono, plata, fechas y direcciones.

## Fuera de alcance

- Avisos, fotos, pagos y cualquier pantalla que no sea el login y la estructura.
- Medición de publicidad (M7).

## Pantallas

P-10 Ingresar, P-11 Código por email, barra superior, pie y pantallas de error.

## Tareas

1. **Proyecto.** Crear el proyecto con pnpm: Next.js (App Router), TypeScript en modo estricto, Tailwind y shadcn/ui. Fijar las versiones exactas de cada dependencia contra su documentación oficial y anotarlas en el README.
2. **Calidad.** Configurar lint, formato, chequeo de tipos, pruebas unitarias y pruebas de punta a punta. Armar la integración continua en GitHub: cada cambio corre build, lint, tipos y pruebas.
3. **Base.** Crear el proyecto de Supabase en São Paulo y apagar su API pública. Configurar Drizzle y las migraciones. Habilitar PostGIS, `pg_trgm` y `unaccent`.
4. **Tablas.** `provinces`, `districts`, `localities`, `neighborhoods`, `user_profiles`, `app_settings`, `rate_limits`, `action_tokens`, `email_log` y `audit_log`, según [datos](../designs/datos.md).
5. **Datos iniciales.** Provincia, partidos, las 7 localidades activas y los valores por defecto de `app_settings`. El comando se puede correr más de una vez sin duplicar.
6. **Login.** Better Auth con Google y con código por email. Perfil creado al primer ingreso. Rol admin asignado por una lista de emails en las variables de entorno.
7. **Navegador interno.** Detectar el navegador de Facebook e Instagram y, en ese caso, mostrar primero el código por email.
8. **Protección del login.** Turnstile en el pedido de código y límites por email y por dispositivo sobre `rate_limits`. Después se sumó un tope por IP a los intentos de ingreso (D-148).
9. **Emails.** Dominio verificado en Resend, plantilla base con el logo y plantilla `login_code`.
10. **Diseño.** Tokens de [DESIGN.md](../../DESIGN.md) en Tailwind, tipografías servidas desde el sitio y los componentes base: botones, campo, chip, etiqueta, hoja inferior, aviso, silueta de carga y estado vacío.
11. **Logo.** Redibujar el logo como vector en sus variantes, y generar el ícono de pestaña, los íconos de aplicación y la imagen genérica para compartir.
12. **Estructura.** Barra superior, pie con todos sus enlaces y pantallas de "no encontrada" y de error.
13. **Utilidades.** Normalización de teléfonos argentinos, formato de plata y fechas, y armado de direcciones, cada una con sus pruebas.
14. **Límites de uso.** Función única para contar y limitar sobre `rate_limits`, que usarán los milestones siguientes.
15. **Errores y uso.** Sentry en servidor y navegador. PostHog con la vista de página.
16. **Despliegue.** Proyecto en Vercel en la región de São Paulo, dominio conectado, variables de entorno cargadas y archivo de ejemplo con los nombres de las variables.

## Archivos principales

| Ruta | Para qué |
|---|---|
| `package.json`, `pnpm-lock.yaml`, `tsconfig.json` | Proyecto y dependencias |
| `.github/workflows/ci.yml` | Integración continua |
| `.env.example` | Nombres de las variables de entorno, sin valores |
| `drizzle.config.ts`, `src/db/schema/*.ts`, `src/db/migrations/` | Esquema y migraciones |
| `src/db/seed.ts` | Datos iniciales |
| `src/modules/auth/` | Configuración de Better Auth, sesión y roles |
| `src/modules/settings/` | Lectura de `app_settings` |
| `src/lib/phone.ts`, `src/lib/money.ts`, `src/lib/dates.ts`, `src/lib/slugs.ts` | Utilidades |
| `src/lib/rate-limit.ts` | Límites de uso |
| `src/lib/in-app-browser.ts` | Detección del navegador interno |
| `src/app/layout.tsx`, `src/app/not-found.tsx`, `src/app/error.tsx` | Estructura |
| `src/app/ingresar/` | Login |
| `src/components/ui/` | Componentes base |
| `src/components/brand/logo.tsx` | Logo en sus variantes |
| `src/components/layout/` | Barra superior y pie |
| `src/emails/` | Plantilla base y `login_code` |
| `public/` | Íconos e imagen genérica para compartir |
| `README.md` | Cómo levantar el proyecto y versiones fijadas |

## Criterios de aceptación

1. Un cambio subido a GitHub corre build, lint, tipos y pruebas, y falla si alguno falla.
2. El sitio abre en el dominio propio, servido desde São Paulo.
3. Una persona entra con Google desde Chrome y desde Safari.
4. Una persona entra con código por email desde el navegador interno de Instagram en Android y en iPhone.
5. Pedir códigos por encima del límite devuelve un mensaje de espera y no manda más emails.
6. Los seis ejemplos de teléfono de [moderacion-y-privacidad](../designs/moderacion-y-privacidad.md) dan el resultado esperado, y un teléfono inválido se rechaza.
7. El email listado como admin entra con rol `admin`; cualquier otro, con rol `user`.
8. Una consulta a la API pública de Supabase no devuelve ninguna fila de ninguna tabla.
9. El logo se ve nítido en la barra superior, en el login y como ícono de pestaña a 16 píxeles.
10. Los datos iniciales se pueden cargar dos veces sin duplicar nada.
11. No hay ningún secreto en el repositorio.

## Riesgos

- **Versiones.** El stack cambia rápido. Las versiones se fijan leyendo la documentación del día, no de memoria.
- **Login en navegadores internos.** Es la razón del código por email. Se prueba en teléfonos reales, no en un simulador.
- **Extensiones de la base.** Confirmar al crear el proyecto que PostGIS está disponible en el plan elegido.
